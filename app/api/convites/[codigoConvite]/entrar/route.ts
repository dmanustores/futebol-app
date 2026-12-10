import { z } from "zod";
import { getDb } from "@/src/server/db";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import {
  criarAvisoENotificar,
  obterFiscaisEAdmsDoGrupo,
} from "@/src/server/notificacoes";

const entrarConviteSchema = z.object({
  apelido: z.string().trim().min(2).max(40).optional(),
  posicao: z.enum(["linha", "goleiro"]).optional(),
});

/**
 * POST /api/convites/[codigoConvite]/entrar
 * Permite que um usuário já autenticado solicite entrada em outro grupo via convite
 * sem redigitar nome, telefone ou senha (e ativa imediatamente para Superadmin).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ codigoConvite: string }> },
) {
  const auth = await exigirSessao();
  if (!auth.ok) return auth.resposta;

  const { codigoConvite } = await context.params;

  let body: unknown = {};
  try {
    const texto = await request.text();
    if (texto.trim()) {
      body = JSON.parse(texto);
    }
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = entrarConviteSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const db = getDb();
  const { data: grupo, error: erroGrupo } = await db
    .from("grupos")
    .select("id, nome")
    .eq("codigo_convite", codigoConvite)
    .maybeSingle();

  if (erroGrupo) return jsonErro("falha_banco", 500, undefined, erroGrupo);
  if (!grupo) {
    return jsonErro("Código de convite inválido ou expirado.", 404, "convite_invalido");
  }

  const usuario = auth.dados;
  const apelidoPadrao =
    usuario.nome.trim().split(/\s+/)[0]?.slice(0, 40) ||
    usuario.nome.trim().slice(0, 40);
  const apelidoFinal =
    parsed.data.apelido ??
    (apelidoPadrao.length >= 2 ? apelidoPadrao : "Jogador");
  const posicaoFinal = parsed.data.posicao ?? "linha";

  const { data: membroExistente, error: erroBusca } = await db
    .from("membros")
    .select("id, status")
    .eq("usuario_id", usuario.id)
    .eq("grupo_id", grupo.id)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500, undefined, erroBusca);

  if (usuario.is_superadmin) {
    if (membroExistente?.status === "ativo") {
      return jsonOk({
        ok: true,
        status: "ativo",
        grupoId: grupo.id,
        grupo: grupo.nome,
      });
    }

    if (membroExistente) {
      const { error: erroAtivar } = await db
        .from("membros")
        .update({ status: "ativo", papel_adm: true })
        .eq("id", membroExistente.id);

      if (erroAtivar) return jsonErro("falha_banco", 500, undefined, erroAtivar);
    } else {
      const { error: erroCriar } = await db.from("membros").insert({
        usuario_id: usuario.id,
        grupo_id: grupo.id,
        apelido: apelidoFinal,
        posicao: posicaoFinal,
        status: "ativo",
        papel_adm: true,
        papel_fiscal: false,
      });

      if (erroCriar) return jsonErro("falha_banco", 500, undefined, erroCriar);
    }

    return jsonOk({
      ok: true,
      status: "ativo",
      grupoId: grupo.id,
      grupo: grupo.nome,
    });
  }

  if (membroExistente) {
    if (membroExistente.status === "ativo") {
      return jsonOk({
        ok: true,
        status: "ativo",
        grupoId: grupo.id,
        grupo: grupo.nome,
      });
    }
    if (membroExistente.status === "pendente") {
      return jsonErro(
        "Seu cadastro neste grupo já está aguardando aprovação do ADM.",
        409,
        "cadastro_ja_pendente",
      );
    }

    const { error: erroReabrir } = await db
      .from("membros")
      .update({
        apelido: apelidoFinal,
        posicao: posicaoFinal,
        status: "pendente",
      })
      .eq("id", membroExistente.id);

    if (erroReabrir) return jsonErro("falha_banco", 500, undefined, erroReabrir);

    await registrarLog({
      grupoId: grupo.id,
      usuarioId: usuario.id,
      acao: "cadastro_solicitado",
      entidade: "membros",
      entidadeId: membroExistente.id,
      depois: { status: "pendente", apelido: apelidoFinal, posicao: posicaoFinal },
    });
  } else {
    const { data: novoMembro, error: erroInsert } = await db
      .from("membros")
      .insert({
        usuario_id: usuario.id,
        grupo_id: grupo.id,
        apelido: apelidoFinal,
        posicao: posicaoFinal,
        status: "pendente",
        papel_adm: false,
        papel_fiscal: false,
      })
      .select("id")
      .single();

    if (erroInsert || !novoMembro) {
      return jsonErro("falha_banco", 500, undefined, erroInsert);
    }

    await registrarLog({
      grupoId: grupo.id,
      usuarioId: usuario.id,
      acao: "cadastro_solicitado",
      entidade: "membros",
      entidadeId: novoMembro.id,
      depois: {
        nome: usuario.nome,
        apelido: apelidoFinal,
        posicao: posicaoFinal,
        status: "pendente",
      },
    });
  }

  const destinatarios = await obterFiscaisEAdmsDoGrupo(grupo.id);
  await criarAvisoENotificar({
    grupoId: grupo.id,
    tipo: "cadastro_pendente",
    tituloPush: `Aprovação pendente — ${grupo.nome}`,
    texto: `${usuario.nome} (${apelidoFinal}) solicitou entrada no grupo.`,
    urlPush: `/gestao/pendentes?grupoId=${grupo.id}`,
    destinatariosUsuarioIds: destinatarios,
    gravarMural: false,
    variaveisTemplate: {
      nome: usuario.nome,
      apelido: apelidoFinal,
    },
  });

  return jsonOk(
    {
      ok: true,
      status: "pendente",
      grupoId: grupo.id,
      grupo: grupo.nome,
      mensagem: "Solicitação enviada! Aguarde a aprovação do ADM do grupo.",
    },
    201,
  );
}
