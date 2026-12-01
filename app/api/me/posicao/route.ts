import { atualizarPosicaoSchema } from "@/src/schemas/membros";
import { getDb } from "@/src/server/db";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * PATCH /api/me/posicao
 * Permite ao próprio jogador alterar sua posição (linha ou goleiro) em um grupo ativo.
 * Na Etapa 3 será adicionada a trava de não permitir troca se já inscrito no jogo aberto.
 */
export async function PATCH(request: Request) {
  const auth = await exigirSessao();
  if (!auth.ok) return auth.resposta;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = atualizarPosicaoSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const { grupoId, posicao } = parsed.data;
  const db = getDb();

  const { data: membro, error: erroBusca } = await db
    .from("membros")
    .select("id, posicao, status")
    .eq("grupo_id", grupoId)
    .eq("usuario_id", auth.dados.id)
    .eq("status", "ativo")
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!membro) return jsonErro("membro_nao_encontrado", 404);

  if (membro.posicao === posicao) {
    return jsonOk({ ok: true, posicao });
  }

  // PRD 5.1: posição fica travada enquanto o jogador tiver inscrição ativa em jogo não encerrado
  const { data: inscricaoAtiva } = await db
    .from("inscricoes")
    .select("id, jogos!inner(status)")
    .eq("membro_id", membro.id)
    .eq("situacao", "ativa")
    .in("jogos.status", ["agendado", "aberto", "fechado", "sorteado"])
    .limit(1)
    .maybeSingle();

  if (inscricaoAtiva) {
    return jsonErro(
      "Sua posição fica travada enquanto você estiver inscrito no jogo atual.",
      409,
      "posicao_travada_inscricao",
    );
  }

  const { error: erroUpdate } = await db
    .from("membros")
    .update({ posicao })
    .eq("id", membro.id);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await registrarLog({
    grupoId,
    usuarioId: auth.dados.id,
    acao: "posicao_atualizada",
    entidade: "membros",
    entidadeId: membro.id,
    antes: { posicao: membro.posicao },
    depois: { posicao },
  });

  return jsonOk({ ok: true, posicao });
}
