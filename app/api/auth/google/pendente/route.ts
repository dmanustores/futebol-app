import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizarTelefone } from "@/src/lib/telefone";
import { sanitizarDestinoPosLogin } from "@/src/lib/redirect-seguro";
import { hashSenha, verificarSenha } from "@/src/server/auth/senha";
import { criarSessao } from "@/src/server/auth/sessao";
import {
  extrairIpRequisicao,
  registrarAtividadeSuspeita,
} from "@/src/server/auth/ip-rate-limit";
import { verificarRateLimitPersistente } from "@/src/server/auth/rate-limit-persistente";
import {
  registrarTentativaLogin,
  verificarBloqueioLogin,
} from "@/src/server/auth/rate-limit";
import {
  NOME_COOKIE_GOOGLE_PENDENTE,
  verificarPayloadOAuth,
  type GooglePendentePayload,
} from "@/src/server/auth/google-oauth";
import { getDb } from "@/src/server/db";
import { jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import {
  criarAvisoENotificar,
  obterFiscaisEAdmsDoGrupo,
} from "@/src/server/notificacoes";

const vincularGoogleSchema = z.object({
  telefone: z
    .string()
    .trim()
    .transform(normalizarTelefone)
    .refine((v) => v.length >= 10 && v.length <= 13, {
      message: "Informe um WhatsApp válido com DDD.",
    }),
  senha: z.string().max(100).optional(),
  codigoConvite: z.string().trim().optional(),
  apelido: z.string().trim().max(60).optional(),
  posicao: z.enum(["linha", "goleiro"]).optional(),
});

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get(NOME_COOKIE_GOOGLE_PENDENTE)?.value;
  const pendente = verificarPayloadOAuth<GooglePendentePayload>(token);

  if (!pendente) {
    return jsonOk({ pendente: null });
  }

  return jsonOk({
    pendente: {
      email: pendente.email,
      nome: pendente.nome,
      next: pendente.next,
      codigoConvite: pendente.codigoConvite ?? null,
    },
  });
}

export async function POST(request: Request) {
  const ip = extrairIpRequisicao(request);
  const rlIp = await verificarRateLimitPersistente({
    chave: `google-pendente:ip:${ip}`,
    maxRequisicoes: 15,
    janelaMs: 15 * 60 * 1000,
  });
  if (!rlIp.permitido) {
    registrarAtividadeSuspeita("google_pendente_rate_limit_ip", { ip });
    return jsonErro(
      `Muitas tentativas em sequência. Tente novamente em ${rlIp.tentarEmSegundos}s.`,
      429,
      "muitas_tentativas",
    );
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(NOME_COOKIE_GOOGLE_PENDENTE)?.value;
  const pendente = verificarPayloadOAuth<GooglePendentePayload>(token);

  if (!pendente) {
    return jsonErro(
      "Sua sessão com o Google expirou. Clique em Continuar com Google novamente.",
      401,
      "google_pendente_expirado",
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = vincularGoogleSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const { telefone, senha, apelido, posicao } = parsed.data;
  const codigoConvite = parsed.data.codigoConvite || pendente.codigoConvite;
  const db = getDb();

  const { data: usuarioExistente, error: erroUsuario } = await db
    .from("usuarios")
    .select(
      "id, status, senha_hash, senha_temporaria, senha_temporaria_expira_em, google_id, email",
    )
    .eq("telefone", telefone)
    .maybeSingle();

  if (erroUsuario) return jsonErro("falha_banco", 500);

  // Caso 1: Telefone já possui conta -> exige senha atual para vincular com segurança
  if (usuarioExistente) {
    if (usuarioExistente.status !== "ativo") {
      return jsonErro("Esta conta está bloqueada.", 403, "conta_bloqueada");
    }

    if (
      usuarioExistente.google_id &&
      usuarioExistente.google_id !== pendente.googleId
    ) {
      return jsonErro(
        "Este WhatsApp já está vinculado a outra conta Google.",
        409,
        "google_ja_vinculado",
      );
    }

    if (!senha) {
      return NextResponse.json(
        {
          erro: "Este WhatsApp já tem cadastro. Informe sua senha atual para vincular sua conta Google.",
          codigo: "precisa_senha",
          precisa_senha: true,
        },
        { status: 409 },
      );
    }

    const bloqueio = await verificarBloqueioLogin(telefone);
    if (bloqueio.bloqueado) {
      registrarAtividadeSuspeita("google_pendente_bloqueio", { ip, telefone });
      return jsonErro(
        `Muitas tentativas incorretas. Tente novamente em ${bloqueio.minutosRestantes} minuto(s).`,
        429,
        "muitas_tentativas",
      );
    }

    const senhaConfere = await verificarSenha(senha, usuarioExistente.senha_hash);
    if (!senhaConfere) {
      await registrarTentativaLogin(telefone, false);
      return jsonErro("Senha atual incorreta.", 401, "credenciais_invalidas");
    }

    if (
      usuarioExistente.senha_temporaria &&
      usuarioExistente.senha_temporaria_expira_em &&
      new Date(usuarioExistente.senha_temporaria_expira_em).getTime() <
        Date.now()
    ) {
      await registrarTentativaLogin(telefone, false);
      return jsonErro(
        "Esta senha temporária expirou (validade de 24 horas). Peça ao ADM ou superadmin para gerar uma nova.",
        401,
        "senha_temporaria_expirada",
      );
    }

    await registrarTentativaLogin(telefone, true);

    const { error: erroAtualizar } = await db
      .from("usuarios")
      .update({
        google_id: pendente.googleId,
        ...(usuarioExistente.email ? {} : { email: pendente.email }),
      })
      .eq("id", usuarioExistente.id);

    if (erroAtualizar) return jsonErro("falha_banco", 500);

    await criarSessao(usuarioExistente.id);
    cookieStore.delete(NOME_COOKIE_GOOGLE_PENDENTE);

    return jsonOk({
      ok: true,
      destino: usuarioExistente.senha_temporaria
        ? "/trocar-senha"
        : sanitizarDestinoPosLogin(pendente.next),
    });
  }

  // Caso 2: Telefone ainda não existe -> exige código de convite + apelido + posição
  if (!codigoConvite || !apelido || apelido.length < 2 || !posicao) {
    return NextResponse.json(
      {
        erro: "Para criar seu cadastro novo, informe o código de convite do grupo, seu apelido e posição.",
        codigo: "precisa_convite",
        precisa_convite: true,
      },
      { status: 400 },
    );
  }

  const { data: grupo, error: erroGrupo } = await db
    .from("grupos")
    .select("id, nome")
    .eq("codigo_convite", codigoConvite)
    .maybeSingle();

  if (erroGrupo) return jsonErro("falha_banco", 500);
  if (!grupo) {
    return jsonErro("Código de convite inválido ou expirado.", 404, "convite_invalido");
  }

  const senhaAleatoria = await hashSenha(randomBytes(24).toString("hex"));
  const { data: novoUsuario, error: erroCriarUsuario } = await db
    .from("usuarios")
    .insert({
      telefone,
      nome: pendente.nome,
      email: pendente.email,
      google_id: pendente.googleId,
      senha_hash: senhaAleatoria,
      senha_temporaria: false,
      status: "ativo",
    })
    .select("id")
    .single();

  if (erroCriarUsuario || !novoUsuario) {
    return jsonErro("Não foi possível concluir o cadastro.", 500, "falha_banco");
  }

  const { data: membroCriado, error: erroMembro } = await db
    .from("membros")
    .insert({
      usuario_id: novoUsuario.id,
      grupo_id: grupo.id,
      apelido,
      posicao,
      status: "pendente",
      papel_adm: false,
      papel_fiscal: false,
    })
    .select("id")
    .single();

  if (erroMembro) {
    await db.from("usuarios").delete().eq("id", novoUsuario.id);
    return jsonErro("Não foi possível concluir o cadastro no grupo.", 500, "falha_banco");
  }

  await registrarLog({
    grupoId: grupo.id,
    usuarioId: novoUsuario.id,
    acao: "cadastro_solicitado",
    entidade: "membros",
    entidadeId: membroCriado.id,
    depois: { status: "pendente", apelido, posicao, via: "google" },
  });

  const destinatarios = await obterFiscaisEAdmsDoGrupo(grupo.id);
  await criarAvisoENotificar({
    grupoId: grupo.id,
    tipo: "cadastro_pendente",
    tituloPush: `Aprovação pendente — ${grupo.nome}`,
    texto: `${pendente.nome} (${apelido}) solicitou entrada no grupo.`,
    urlPush: `/gestao/pendentes?grupoId=${grupo.id}`,
    destinatariosUsuarioIds: destinatarios,
    gravarMural: false,
    variaveisTemplate: {
      nome: pendente.nome,
      apelido,
    },
  });

  await criarSessao(novoUsuario.id);
  cookieStore.delete(NOME_COOKIE_GOOGLE_PENDENTE);

  return jsonOk({
    ok: true,
    status: "pendente",
    grupo: grupo.nome,
    destino: sanitizarDestinoPosLogin(pendente.next),
  });
}
