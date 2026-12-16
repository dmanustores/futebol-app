import { criarAdvertenciaSchema } from "@/src/schemas/presenca";
import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * POST /api/membros/[membroId]/advertencias
 * Somente ADM do grupo ou superadmin aplica advertência manual.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ membroId: string }> },
) {
  const { membroId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = criarAdvertenciaSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const db = getDb();
  const { data: membro, error } = await db
    .from("membros")
    .select("id, grupo_id, status")
    .eq("id", membroId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!membro || membro.status !== "ativo") {
    return jsonErro("membro_nao_encontrado", 404);
  }

  const auth = await exigirPermissaoAcao(membro.grupo_id, "mem.advertencias");
  if (!auth.ok) return auth.resposta;

  if (parsed.data.jogoId) {
    const { data: jogoVinculo, error: erroJogo } = await db
      .from("jogos")
      .select("id")
      .eq("id", parsed.data.jogoId)
      .eq("grupo_id", membro.grupo_id)
      .maybeSingle();

    if (erroJogo) return jsonErro("falha_banco", 500);
    if (!jogoVinculo) {
      return jsonErro("Jogo não encontrado neste grupo.", 404, "jogo_nao_encontrado");
    }
  }

  const { data: adv, error: erroInsert } = await db
    .from("advertencias")
    .insert({
      membro_id: membroId,
      jogo_id: parsed.data.jogoId ?? null,
      motivo: parsed.data.motivo,
      ativa: true,
    })
    .select("id, membro_id, jogo_id, motivo, ativa, criado_em")
    .single();

  if (erroInsert || !adv) {
    return jsonErro("Não foi possível aplicar a advertência.", 500, "falha_banco");
  }

  await registrarLog({
    grupoId: membro.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: "advertencia_aplicada_manualmente",
    entidade: "advertencias",
    entidadeId: adv.id,
    depois: {
      membro_id: membroId,
      jogo_id: adv.jogo_id,
      motivo: adv.motivo,
    },
  });

  return jsonOk({ ok: true, advertencia: adv }, 201);
}
