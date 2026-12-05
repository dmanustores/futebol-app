import { moverAlocacaoSchema } from "@/src/schemas/sorteio";
import { getDb } from "@/src/server/db";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import {
  avaliarSorteioCompleto,
  montarResumoTimesParaLog,
} from "@/src/server/sorteio";

/**
 * PATCH /api/sorteios/[sorteioId]/alocacao
 * Move um jogador entre times (A, B, C) ou remove do time (time: null).
 * Nunca duplica: sai de um time e entra no outro, com registro no log.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ sorteioId: string }> },
) {
  const { sorteioId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = moverAlocacaoSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const db = getDb();
  const { data: sorteio, error } = await db
    .from("sorteios")
    .select("id, jogo_id, status, jogos!inner(grupo_id)")
    .eq("id", sorteioId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!sorteio) return jsonErro("sorteio_nao_encontrado", 404);

  const jogo = Array.isArray(sorteio.jogos) ? sorteio.jogos[0] : sorteio.jogos;
  const auth = await exigirPermissaoGrupo(jogo.grupo_id, "fiscal");
  if (!auth.ok) return auth.resposta;

  const { inscricaoId, time, papel } = parsed.data;

  // Confirma que a inscrição é titular ativa deste jogo
  const { data: insc } = await db
    .from("inscricoes")
    .select("id, posicao, eh_convidado, convidado_nome, convidado_estrelas, membro:membros!inscricoes_membro_id_fkey(apelido, estrelas)")
    .eq("id", inscricaoId)
    .eq("jogo_id", sorteio.jogo_id)
    .eq("situacao", "ativa")
    .eq("tipo", "titular")
    .maybeSingle();

  if (!insc) {
    return jsonErro("Titular não encontrado neste jogo.", 404, "titular_nao_encontrado");
  }

  const membroInsc = Array.isArray(insc.membro) ? insc.membro[0] : insc.membro;
  const apelidoJogador = insc.eh_convidado
    ? (insc.convidado_nome ?? "Convidado")
    : (membroInsc?.apelido ?? "Jogador");
  const estrelasJogador =
    insc.posicao === "goleiro"
      ? null
      : insc.eh_convidado
        ? (insc.convidado_estrelas ?? null)
        : (membroInsc?.estrelas ?? null);

  const { data: anterior } = await db
    .from("sorteio_alocacoes")
    .select("time, papel")
    .eq("sorteio_id", sorteioId)
    .eq("inscricao_id", inscricaoId)
    .maybeSingle();

  if (time === null) {
    await db
      .from("sorteio_alocacoes")
      .delete()
      .eq("sorteio_id", sorteioId)
      .eq("inscricao_id", inscricaoId);
  } else {
    const papelFinal = papel ?? anterior?.papel ?? insc.posicao;
    await db.from("sorteio_alocacoes").upsert(
      {
        sorteio_id: sorteioId,
        inscricao_id: inscricaoId,
        time,
        papel: papelFinal,
      },
      { onConflict: "sorteio_id,inscricao_id" },
    );
  }

  const avaliacao = await avaliarSorteioCompleto(sorteioId);

  await registrarLog({
    grupoId: jogo.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: "sorteio_alocacao_alterada",
    entidade: "sorteios",
    entidadeId: sorteioId,
    antes: anterior ?? { time: null, papel: null },
    depois: {
      inscricao_id: inscricaoId,
      apelido: apelidoJogador,
      estrelas: estrelasJogador,
      time,
      papel: papel ?? anterior?.papel ?? insc.posicao,
      ...(avaliacao ? { times: montarResumoTimesParaLog(avaliacao.alocacoes) } : {}),
    },
  });

  return jsonOk({ ok: true, ...avaliacao });
}
