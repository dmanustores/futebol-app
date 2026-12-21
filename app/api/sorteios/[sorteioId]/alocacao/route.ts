import { sanitizarAvaliacaoPorPermissao } from "@/src/domain/sorteio/tipos";
import { alocacaoPatchSchema } from "@/src/schemas/sorteio";
import { executarEmBackground } from "@/src/server/background";
import { getDb } from "@/src/server/db";
import {
  exigirSessao,
  jsonErro,
  jsonOk,
  obterMembroDoGrupo,
  obterPermissoesDoGrupo,
  verificarPermissaoAcaoMembro,
} from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import {
  avaliarSorteioCompleto,
  exigirNenhumaPartidaIniciada,
  montarResumoTimesParaLog,
} from "@/src/server/sorteio";

/**
 * PATCH /api/sorteios/[sorteioId]/alocacao
 * Move um jogador entre times (A, B, C), remove do time (time: null)
 * ou realiza troca 1x1 direta entre dois jogadores de times diferentes.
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

  const parsed = alocacaoPatchSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const db = getDb();
  const [sorteioRes, sessaoRes] = await Promise.all([
    db
      .from("sorteios")
      .select("id, jogo_id, status, jogos!inner(grupo_id)")
      .eq("id", sorteioId)
      .maybeSingle(),
    exigirSessao(),
  ]);

  if (!sessaoRes.ok) return sessaoRes.resposta;
  if (sorteioRes.error) return jsonErro("falha_banco", 500);
  const sorteio = sorteioRes.data;
  if (!sorteio) return jsonErro("sorteio_nao_encontrado", 404);

  const jogo = Array.isArray(sorteio.jogos) ? sorteio.jogos[0] : sorteio.jogos;
  const [membro, permissoesGrupo, travaPartida] = await Promise.all([
    obterMembroDoGrupo(jogo.grupo_id, sessaoRes.dados.id),
    obterPermissoesDoGrupo(jogo.grupo_id),
    exigirNenhumaPartidaIniciada(sorteio.jogo_id),
  ]);
  const auth = verificarPermissaoAcaoMembro(
    sessaoRes.dados,
    membro,
    permissoesGrupo,
    "sorteio.gerenciar",
  );
  if (!auth.ok) return auth.resposta;
  if (!travaPartida.ok) return travaPartida.resposta;
  const podeVerEstrelas = verificarPermissaoAcaoMembro(
    sessaoRes.dados,
    membro,
    permissoesGrupo,
    "sort.ver_estrelas",
  ).ok;

  if ("acao" in parsed.data) {
    const { inscricaoIdA, inscricaoIdB } = parsed.data;
    const { data: alocacoesPar } = await db
      .from("sorteio_alocacoes")
      .select("inscricao_id, time, papel")
      .eq("sorteio_id", sorteioId)
      .in("inscricao_id", [inscricaoIdA, inscricaoIdB]);

    const alocA = alocacoesPar?.find((a) => a.inscricao_id === inscricaoIdA);
    const alocB = alocacoesPar?.find((a) => a.inscricao_id === inscricaoIdB);

    if (!alocA || !alocB) {
      return jsonErro(
        "Os dois jogadores precisam estar alocados nos times para trocar.",
        409,
        "alocacao_incompleta",
      );
    }
    if (alocA.time === alocB.time) {
      return jsonErro(
        "Escolha jogadores de times diferentes para trocar.",
        409,
        "mesmo_time",
      );
    }

    const [resUpA, resUpB] = await Promise.all([
      db
        .from("sorteio_alocacoes")
        .update({ time: alocB.time })
        .eq("sorteio_id", sorteioId)
        .eq("inscricao_id", inscricaoIdA),
      db
        .from("sorteio_alocacoes")
        .update({ time: alocA.time })
        .eq("sorteio_id", sorteioId)
        .eq("inscricao_id", inscricaoIdB),
    ]);

    if (resUpA.error || resUpB.error) {
      return jsonErro("falha_banco", 500);
    }

    const avaliacaoTroca = await avaliarSorteioCompleto(sorteioId);
    const nomeA =
      avaliacaoTroca?.alocacoes.find((a) => a.inscricaoId === inscricaoIdA)
        ?.apelido ?? inscricaoIdA;
    const nomeB =
      avaliacaoTroca?.alocacoes.find((a) => a.inscricaoId === inscricaoIdB)
        ?.apelido ?? inscricaoIdB;

    await executarEmBackground("SORTEIO_ALOCACAO_TROCADA", async () => {
      await registrarLog({
        grupoId: jogo.grupo_id,
        usuarioId: auth.dados.usuario.id,
        acao: "sorteio_alocacao_trocada",
        entidade: "sorteios",
        entidadeId: sorteioId,
        antes: {
          [nomeA]: alocA.time,
          [nomeB]: alocB.time,
        },
        depois: {
          [nomeA]: alocB.time,
          [nomeB]: alocA.time,
          ...(avaliacaoTroca
            ? { times: montarResumoTimesParaLog(avaliacaoTroca.alocacoes) }
            : {}),
        },
      });
    });

    return jsonOk({
      ok: true,
      ...(avaliacaoTroca
        ? sanitizarAvaliacaoPorPermissao(avaliacaoTroca, podeVerEstrelas)
        : {}),
    });
  }

  const { inscricaoId, time, papel } = parsed.data;

  // Confirma que a inscrição é titular ativa deste jogo e busca alocação anterior em paralelo
  const [inscRes, anteriorRes] = await Promise.all([
    db
      .from("inscricoes")
      .select("id, posicao, eh_convidado, convidado_nome, convidado_estrelas, membro:membros!inscricoes_membro_id_fkey(apelido, estrelas)")
      .eq("id", inscricaoId)
      .eq("jogo_id", sorteio.jogo_id)
      .eq("situacao", "ativa")
      .eq("tipo", "titular")
      .maybeSingle(),
    db
      .from("sorteio_alocacoes")
      .select("time, papel")
      .eq("sorteio_id", sorteioId)
      .eq("inscricao_id", inscricaoId)
      .maybeSingle(),
  ]);

  const insc = inscRes.data;
  const anterior = anteriorRes.data;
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

  if (time === null) {
    await db
      .from("sorteio_alocacoes")
      .delete()
      .eq("sorteio_id", sorteioId)
      .eq("inscricao_id", inscricaoId);
  } else {
    const papelFinal =
      time === "FIXO" ? "goleiro" : (papel ?? anterior?.papel ?? insc.posicao);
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

  await executarEmBackground("SORTEIO_ALOCACAO_ALTERADA", async () => {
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
  });

  return jsonOk({
    ok: true,
    ...(avaliacao
      ? sanitizarAvaliacaoPorPermissao(avaliacao, podeVerEstrelas)
      : {}),
  });
}
