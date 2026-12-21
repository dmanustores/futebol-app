import {
  TODOS_TIMES,
  sanitizarAvaliacaoPorPermissao,
} from "@/src/domain/sorteio/tipos";
import { definirGoleirosSchema } from "@/src/schemas/sorteio";
import { getDb } from "@/src/server/db";
import {
  exigirPermissaoAcao,
  jsonErro,
  jsonOk,
  verificarPermissaoAcaoMembro,
} from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import {
  avaliarSorteioCompleto,
  exigirNenhumaPartidaIniciada,
  montarResumoTimesParaLog,
} from "@/src/server/sorteio";

/**
 * POST /api/sorteios/[sorteioId]/goleiros
 * PRD 9.5: Define quais jogadores serão os goleiros (nos times A, B e C) quando
 * não há exatamente 3 goleiros titulares. Fica registrado no log.
 */
export async function POST(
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

  const parsed = definirGoleirosSchema.safeParse(body);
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
    .select("id, jogo_id, goleiros_fixos, jogos!inner(grupo_id)")
    .eq("id", sorteioId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!sorteio) return jsonErro("sorteio_nao_encontrado", 404);

  const jogo = Array.isArray(sorteio.jogos) ? sorteio.jogos[0] : sorteio.jogos;
  const [auth, travaPartida] = await Promise.all([
    exigirPermissaoAcao(jogo.grupo_id, "sorteio.gerenciar"),
    exigirNenhumaPartidaIniciada(sorteio.jogo_id),
  ]);
  if (!auth.ok) return auth.resposta;
  if (!travaPartida.ok) return travaPartida.resposta;

  const ids = Array.from(new Set(parsed.data.goleirosInscricaoIds));

  if (ids.length > 0) {
    const { data: inscricoesValidas, error: erroInsc } = await db
      .from("inscricoes")
      .select("id")
      .in("id", ids)
      .eq("jogo_id", sorteio.jogo_id)
      .eq("situacao", "ativa")
      .eq("tipo", "titular");

    if (erroInsc) return jsonErro("falha_banco", 500);
    if ((inscricoesValidas?.length ?? 0) !== ids.length) {
      return jsonErro(
        "Uma ou mais inscrições informadas não pertencem aos titulares ativos deste jogo.",
        400,
        "inscricao_invalida",
      );
    }
  }

  // Rebaixa eventuais goleiros anteriores deste sorteio para linha
  await db
    .from("sorteio_alocacoes")
    .update({ papel: "linha" })
    .eq("sorteio_id", sorteioId)
    .eq("papel", "goleiro");

  // Aloca os goleiros escolhidos em FIXO (quando modo fixos com 2 goleiros) ou A, B, C, D
  const usarFixo = Boolean(sorteio.goleiros_fixos) && ids.length <= 2;
  for (let i = 0; i < ids.length; i++) {
    await db.from("sorteio_alocacoes").upsert(
      {
        sorteio_id: sorteioId,
        inscricao_id: ids[i],
        time: usarFixo ? "FIXO" : TODOS_TIMES[i],
        papel: "goleiro",
      },
      { onConflict: "sorteio_id,inscricao_id" },
    );
  }

  const avaliacao = await avaliarSorteioCompleto(sorteioId);

  await registrarLog({
    grupoId: jogo.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: "sorteio_goleiros_definidos",
    entidade: "sorteios",
    entidadeId: sorteioId,
    depois: {
      goleiros_inscricao_ids: ids,
      ...(avaliacao ? { times: montarResumoTimesParaLog(avaliacao.alocacoes) } : {}),
    },
  });

  const podeVerEstrelas = verificarPermissaoAcaoMembro(
    auth.dados.usuario,
    auth.dados.membro,
    auth.dados.permissoes,
    "sort.ver_estrelas",
  ).ok;

  return jsonOk({
    ok: true,
    ...(avaliacao
      ? sanitizarAvaliacaoPorPermissao(avaliacao, podeVerEstrelas)
      : {}),
  });
}
