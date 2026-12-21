import { cadastroSchema } from "@/src/schemas/auth";
import { getDb } from "@/src/server/db";
import { hashSenha, verificarSenha } from "@/src/server/auth/senha";
import {
  criarSessao,
  revogarSessoesUsuario,
} from "@/src/server/auth/sessao";
import {
  extrairIpRequisicao,
  registrarAtividadeSuspeita,
} from "@/src/server/auth/ip-rate-limit";
import { verificarRateLimitPersistente } from "@/src/server/auth/rate-limit-persistente";
import {
  registrarTentativaLogin,
  verificarBloqueioLogin,
} from "@/src/server/auth/rate-limit";
import { jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import {
  criarAvisoENotificar,
  obterFiscaisEAdmsDoGrupo,
} from "@/src/server/notificacoes";

export async function POST(request: Request) {
  const ip = extrairIpRequisicao(request);
  const rlIp = await verificarRateLimitPersistente({
    chave: `cadastro:ip:${ip}`,
    maxRequisicoes: 10,
    janelaMs: 15 * 60 * 1000,
  });
  if (!rlIp.permitido) {
    registrarAtividadeSuspeita("cadastro_rate_limit_ip", { ip });
    return jsonErro(
      "Muitas tentativas de cadastro. Aguarde alguns minutos.",
      429,
      "muitas_tentativas",
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = cadastroSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const { codigoConvite, nome, telefone, apelido, posicao, senha, email } =
    parsed.data;

  const rlTel = await verificarRateLimitPersistente({
    chave: `cadastro:tel:${telefone}`,
    maxRequisicoes: 5,
    janelaMs: 15 * 60 * 1000,
  });
  if (!rlTel.permitido) {
    registrarAtividadeSuspeita("cadastro_rate_limit_telefone", { ip, telefone });
    return jsonErro(
      "Muitas tentativas de cadastro para este telefone. Aguarde alguns minutos.",
      429,
      "muitas_tentativas",
    );
  }

  const db = getDb();

  // 1. Verifica o código de convite do grupo
  const { data: grupo, error: erroGrupo } = await db
    .from("grupos")
    .select("id, nome")
    .eq("codigo_convite", codigoConvite)
    .maybeSingle();

  if (erroGrupo) return jsonErro("falha_banco", 500);
  if (!grupo) return jsonErro("Código de convite inválido ou expirado.", 404, "convite_invalido");

  // 2. Verifica se já existe usuário com esse telefone
  const { data: usuarioExistente, error: erroUsuario } = await db
    .from("usuarios")
    .select(
      "id, nome, senha_hash, senha_temporaria, senha_temporaria_expira_em, status, is_superadmin",
    )
    .eq("telefone", telefone)
    .maybeSingle();

  if (erroUsuario) return jsonErro("falha_banco", 500);

  let usuarioId: string;

  if (usuarioExistente) {
    // PRD 11.1: quem já tem conta pode pedir entrada em outro grupo sem criar outra conta.
    if (usuarioExistente.status !== "ativo") {
      return jsonErro("Esta conta está bloqueada.", 403, "conta_bloqueada");
    }

    const bloqueio = await verificarBloqueioLogin(telefone);
    if (bloqueio.bloqueado) {
      registrarAtividadeSuspeita("cadastro_bloqueio_telefone", { ip, telefone });
      return jsonErro(
        `Muitas tentativas incorretas. Tente novamente em ${bloqueio.minutosRestantes} minuto(s).`,
        429,
        "muitas_tentativas",
      );
    }

    const senhaConfere = await verificarSenha(senha, usuarioExistente.senha_hash);
    if (!senhaConfere) {
      // Se a conta nunca foi aprovada em nenhum grupo (possui apenas vínculos recusados)
      // e não é superadmin, permite redefinir a senha, limpar vínculos OAuth/sessões e atualizar os dados.
      let podeReaproveitarContaRecusada = false;
      if (!usuarioExistente.is_superadmin) {
        const { data: vinculosExistentes } = await db
          .from("membros")
          .select("status")
          .eq("usuario_id", usuarioExistente.id);

        const listaVinculos = vinculosExistentes ?? [];
        podeReaproveitarContaRecusada =
          listaVinculos.length > 0 &&
          listaVinculos.every((v) => v.status === "recusado");
      }

      if (!podeReaproveitarContaRecusada) {
        await registrarTentativaLogin(telefone, false);
        return jsonErro(
          "Este telefone já possui conta. Informe sua senha atual para pedir entrada neste grupo.",
          401,
          "telefone_ja_cadastrado",
        );
      }

      const novaSenhaHash = await hashSenha(senha);
      const { error: erroAtualizarConta } = await db
        .from("usuarios")
        .update({
          nome,
          email: email ?? null,
          google_id: null,
          senha_hash: novaSenhaHash,
          senha_temporaria: false,
          senha_temporaria_expira_em: null,
        })
        .eq("id", usuarioExistente.id);

      if (erroAtualizarConta) {
        return jsonErro("Não foi possível concluir o cadastro.", 500, "falha_banco");
      }
      await revogarSessoesUsuario(usuarioExistente.id);
      usuarioExistente.nome = nome;
    } else {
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
    }

    const { data: membroExistente } = await db
      .from("membros")
      .select("id, status")
      .eq("usuario_id", usuarioExistente.id)
      .eq("grupo_id", grupo.id)
      .maybeSingle();

    if (usuarioExistente.is_superadmin) {
      if (membroExistente && membroExistente.status !== "ativo") {
        await db
          .from("membros")
          .update({ status: "ativo", papel_adm: true })
          .eq("id", membroExistente.id);
      } else if (!membroExistente) {
        await db.from("membros").insert({
          usuario_id: usuarioExistente.id,
          grupo_id: grupo.id,
          apelido,
          posicao,
          status: "ativo",
          papel_adm: true,
          papel_fiscal: false,
        });
      }
      await criarSessao(usuarioExistente.id);
      return jsonOk({
        ok: true,
        status: "ativo",
        grupoId: grupo.id,
        grupo: grupo.nome,
      });
    }

    if (membroExistente) {
      if (membroExistente.status === "pendente") {
        return jsonErro(
          "Seu cadastro neste grupo já está aguardando aprovação do ADM.",
          409,
          "cadastro_ja_pendente",
        );
      }
      if (membroExistente.status === "ativo") {
        return jsonErro(
          "Você já faz parte deste grupo. Faça login normalmente.",
          409,
          "ja_membro",
        );
      }
      // Se estava recusado ou inativo, reabre pedido como pendente
      const { error: erroReabrir } = await db
        .from("membros")
        .update({ apelido, posicao, status: "pendente", adiado_em: null })
        .eq("id", membroExistente.id);

      if (erroReabrir) return jsonErro("falha_banco", 500);

      await registrarLog({
        grupoId: grupo.id,
        usuarioId: usuarioExistente.id,
        acao: "cadastro_solicitado",
        entidade: "membros",
        entidadeId: membroExistente.id,
        depois: { status: "pendente", apelido, posicao },
      });

      const destinatariosReabertura = await obterFiscaisEAdmsDoGrupo(grupo.id);
      await criarAvisoENotificar({
        grupoId: grupo.id,
        tipo: "cadastro_pendente",
        tituloPush: `Aprovação pendente — ${grupo.nome}`,
        texto: `${usuarioExistente.nome} (${apelido}) solicitou entrada no grupo.`,
        urlPush: `/gestao/pendentes?grupoId=${grupo.id}`,
        destinatariosUsuarioIds: destinatariosReabertura,
        gravarMural: false,
        variaveisTemplate: {
          nome: usuarioExistente.nome,
          apelido,
        },
      });

      return jsonOk(
        {
          ok: true,
          status: "pendente",
          grupo: grupo.nome,
          mensagem: "Solicitação enviada! Aguarde a aprovação do ADM do grupo.",
        },
        201,
      );
    }

    usuarioId = usuarioExistente.id;
  } else {
    // Novo usuário
    const senhaHash = await hashSenha(senha);
    const { data: novoUsuario, error: erroInsertUsuario } = await db
      .from("usuarios")
      .insert({
        telefone,
        nome,
        email: email ?? null,
        senha_hash: senhaHash,
        senha_temporaria: false,
        status: "ativo",
        is_superadmin: false,
      })
      .select("id")
      .single();

    if (erroInsertUsuario || !novoUsuario) {
      if (erroInsertUsuario?.code === "23505") {
        return jsonErro(
          "Este telefone já possui conta. Informe sua senha atual para pedir entrada neste grupo.",
          409,
          "telefone_ja_cadastrado",
        );
      }
      return jsonErro("Não foi possível concluir o cadastro.", 500, "falha_banco");
    }

    usuarioId = novoUsuario.id;
  }

  // 3. Cria vínculo de membro como pendente
  const { data: novoMembro, error: erroMembro } = await db
    .from("membros")
    .insert({
      usuario_id: usuarioId,
      grupo_id: grupo.id,
      apelido,
      posicao,
      status: "pendente",
      papel_adm: false,
      papel_fiscal: false,
    })
    .select("id")
    .single();

  if (erroMembro || !novoMembro) {
    if (erroMembro?.code === "23505") {
      return jsonErro(
        "Sua solicitação para este grupo já foi registrada.",
        409,
        "cadastro_ja_pendente",
      );
    }
    return jsonErro("Não foi possível registrar a solicitação no grupo.", 500, "falha_banco");
  }

  await registrarLog({
    grupoId: grupo.id,
    usuarioId,
    acao: "cadastro_solicitado",
    entidade: "membros",
    entidadeId: novoMembro.id,
    depois: { nome, apelido, posicao, status: "pendente" },
  });

  const destinatariosNovo = await obterFiscaisEAdmsDoGrupo(grupo.id);
  await criarAvisoENotificar({
    grupoId: grupo.id,
    tipo: "cadastro_pendente",
    tituloPush: `Aprovação pendente — ${grupo.nome}`,
    texto: `${nome} (${apelido}) solicitou entrada no grupo.`,
    urlPush: `/gestao/pendentes?grupoId=${grupo.id}`,
    destinatariosUsuarioIds: destinatariosNovo,
    gravarMural: false,
    variaveisTemplate: {
      nome,
      apelido,
    },
  });

  return jsonOk(
    {
      ok: true,
      status: "pendente",
      grupo: grupo.nome,
      mensagem: "Cadastro enviado! Aguarde a aprovação do ADM do grupo.",
    },
    201,
  );
}
