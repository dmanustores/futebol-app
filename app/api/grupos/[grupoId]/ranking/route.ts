import { connection } from "next/server";
import { z } from "zod";
import { extrairDataJogoLocal } from "@/src/domain/estatisticas";
import type { TimeLetra } from "@/src/domain/partidas";
import {
  ABAS_RANKING,
  agruparEstatisticasPorMembro,
  calcularRankingAba,
  obterDataCortePeriodo,
  type AbaRanking,
  type PeriodoRanking,
  type RegistroRodadaEntrada,
} from "@/src/domain/ranking";
import { getDb } from "@/src/server/db";
import { exigirVisibilidadeJogador, jsonErro, jsonOk } from "@/src/server/guards";
import {
  obterContextoPlanoGrupo,
  respostaPlanoRestrito,
} from "@/src/server/planos";

const periodoSchema = z
  .enum(["temporada", "semestre", "mes", "ultima_rodada", "total"])
  .default("temporada");

interface MembroInfo {
  id: string;
  usuarioId: string;
  apelido: string;
  posicao: "linha" | "goleiro";
  mostrarNoRanking: boolean;
  numeroCamisa: number | null;
}

/**
 * Fallback legado direto das tabelas `jogos` / `partidas` / `partida_eventos`
 * caso `estatisticas_rodada` ainda não tenha sido populada ou migrada.
 */
async function carregarRegistrosLegado(
  grupoId: string,
  fuso: string,
  dataCorte: string | null,
  apenasUltimaRodada: boolean,
  membrosMap: Map<string, MembroInfo>,
): Promise<RegistroRodadaEntrada[]> {
  const db = getDb();
  let queryJogos = db
    .from("jogos")
    .select("id, data_hora")
    .eq("grupo_id", grupoId)
    .neq("status", "cancelado")
    .order("data_hora", { ascending: false });

  if (dataCorte) {
    queryJogos = queryJogos.gte("data_hora", `${dataCorte}T00:00:00.000Z`);
  }

  const { data: jogosRows, error: errJogos } = await queryJogos;
  if (errJogos || !jogosRows || jogosRows.length === 0) return [];

  const jogosFiltrados = apenasUltimaRodada ? [jogosRows[0]] : jogosRows;
  const jogoIds = jogosFiltrados.map((j) => j.id as string);
  const dataPorJogo = new Map<string, string>();
  for (const j of jogosFiltrados) {
    dataPorJogo.set(
      j.id as string,
      extrairDataJogoLocal(j.data_hora as string, fuso),
    );
  }

  const [inscRes, sortRes, partRes] = await Promise.all([
    db
      .from("inscricoes")
      .select("id, membro_id, jogo_id, tipo, posicao")
      .in("jogo_id", jogoIds)
      .eq("situacao", "ativa"),
    db
      .from("sorteios")
      .select("id, jogo_id, versao")
      .in("jogo_id", jogoIds)
      .in("status", ["confirmado", "desatualizado"]),
    db
      .from("partidas")
      .select(
        "id, jogo_id, time_casa, time_visitante, gols_casa, gols_visitante, vencedor",
      )
      .in("jogo_id", jogoIds)
      .eq("status", "encerrada"),
  ]);

  if (inscRes.error || sortRes.error || partRes.error) return [];

  const melhorSorteioPorJogo = new Map<string, { id: string; versao: number }>();
  for (const s of sortRes.data ?? []) {
    const jId = s.jogo_id as string;
    const versao = Number(s.versao) || 0;
    const atual = melhorSorteioPorJogo.get(jId);
    if (!atual || versao >= atual.versao) {
      melhorSorteioPorJogo.set(jId, { id: s.id as string, versao });
    }
  }

  const sorteioIds = Array.from(melhorSorteioPorJogo.values()).map((s) => s.id);
  const sorteioParaJogo = new Map<string, string>();
  for (const [jId, info] of melhorSorteioPorJogo.entries()) {
    sorteioParaJogo.set(info.id, jId);
  }

  const partidas = partRes.data ?? [];
  const partidaIds = partidas.map((p) => p.id as string);

  const [alocRes, evRes] = await Promise.all([
    sorteioIds.length > 0
      ? db
          .from("sorteio_alocacoes")
          .select("sorteio_id, inscricao_id, time, papel")
          .in("sorteio_id", sorteioIds)
      : Promise.resolve({ data: [], error: null }),
    partidaIds.length > 0
      ? db
          .from("partida_eventos")
          .select(
            "partida_id, tipo, autor_inscricao_id, assistencia_inscricao_id",
          )
          .in("partida_id", partidaIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const inscricaoParaMembroJogo = new Map<
    string,
    { membroId: string; jogoId: string }
  >();
  for (const i of inscRes.data ?? []) {
    if (!i.membro_id) continue;
    inscricaoParaMembroJogo.set(i.id as string, {
      membroId: i.membro_id as string,
      jogoId: i.jogo_id as string,
    });
  }

  const partidasPorJogo = new Map<
    string,
    Array<{
      timeCasa: TimeLetra;
      timeVisitante: TimeLetra;
      golsCasa: number;
      golsVisitante: number;
      vencedor: TimeLetra | "empate" | null;
    }>
  >();
  for (const p of partidas) {
    const jId = p.jogo_id as string;
    const arr = partidasPorJogo.get(jId) ?? [];
    arr.push({
      timeCasa: p.time_casa as TimeLetra,
      timeVisitante: p.time_visitante as TimeLetra,
      golsCasa: Number(p.gols_casa) || 0,
      golsVisitante: Number(p.gols_visitante) || 0,
      vencedor: (p.vencedor as TimeLetra | "empate" | null) ?? null,
    });
    partidasPorJogo.set(jId, arr);
  }

  const golsPorInsc = new Map<string, number>();
  const assistPorInsc = new Map<string, number>();
  for (const e of evRes.data ?? []) {
    if (e.tipo === "gol" && e.autor_inscricao_id) {
      golsPorInsc.set(
        e.autor_inscricao_id as string,
        (golsPorInsc.get(e.autor_inscricao_id as string) ?? 0) + 1,
      );
    }
    if (e.assistencia_inscricao_id) {
      assistPorInsc.set(
        e.assistencia_inscricao_id as string,
        (assistPorInsc.get(e.assistencia_inscricao_id as string) ?? 0) + 1,
      );
    }
  }

  const registros: RegistroRodadaEntrada[] = [];
  const jaRegistradoMembroJogo = new Set<string>();

  for (const a of alocRes.data ?? []) {
    const jId = sorteioParaJogo.get(a.sorteio_id as string);
    const infoInsc = inscricaoParaMembroJogo.get(a.inscricao_id as string);
    if (!jId || !infoInsc) continue;
    const membro = membrosMap.get(infoInsc.membroId);
    if (!membro || !membro.mostrarNoRanking) continue;

    const papel = a.papel === "goleiro" ? "goleiro" : "linha";
    const time = a.time as TimeLetra;
    let qtdPartidas = 0;
    let vitorias = 0;
    let empates = 0;
    let derrotas = 0;
    let golsSofridos = 0;

    for (const p of partidasPorJogo.get(jId) ?? []) {
      if (p.timeCasa !== time && p.timeVisitante !== time) continue;
      qtdPartidas += 1;
      if (p.vencedor === time) vitorias += 1;
      else if (p.vencedor === "empate") empates += 1;
      else if (p.vencedor) derrotas += 1;
      if (papel === "goleiro") {
        golsSofridos += p.timeCasa === time ? p.golsVisitante : p.golsCasa;
      }
    }

    jaRegistradoMembroJogo.add(`${membro.id}:${jId}`);
    registros.push({
      membroId: membro.id,
      apelido: membro.apelido,
      posicaoCadastro: membro.posicao,
      numeroCamisa: membro.numeroCamisa,
      dataJogo: dataPorJogo.get(jId) ?? "",
      papel,
      partidas: qtdPartidas,
      vitorias,
      empates,
      derrotas,
      gols: golsPorInsc.get(a.inscricao_id as string) ?? 0,
      assistencias: assistPorInsc.get(a.inscricao_id as string) ?? 0,
      golsSofridos,
    });
  }

  for (const i of inscRes.data ?? []) {
    if (i.tipo !== "titular" || !i.membro_id) continue;
    const chave = `${i.membro_id}:${i.jogo_id}`;
    if (jaRegistradoMembroJogo.has(chave)) continue;
    const membro = membrosMap.get(i.membro_id as string);
    if (!membro || !membro.mostrarNoRanking) continue;

    registros.push({
      membroId: membro.id,
      apelido: membro.apelido,
      posicaoCadastro: membro.posicao,
      numeroCamisa: membro.numeroCamisa,
      dataJogo: dataPorJogo.get(i.jogo_id as string) ?? "",
      papel: i.posicao === "goleiro" ? "goleiro" : "linha",
      partidas: 0,
      vitorias: 0,
      empates: 0,
      derrotas: 0,
      gols: golsPorInsc.get(i.id as string) ?? 0,
      assistencias: assistPorInsc.get(i.id as string) ?? 0,
      golsSofridos: 0,
    });
  }

  return registros;
}

/**
 * GET /api/grupos/[grupoId]/ranking?periodo=temporada|semestre|mes|ultima_rodada|total
 * Retorna as estatísticas agregadas dos jogadores do grupo para o Ranking v2.
 * Nunca expõe telefone, estrelas, advertências, pagamento ou faltas.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;

  const auth = await exigirVisibilidadeJogador(grupoId, "jog.ranking");
  if (!auth.ok) return auth.resposta;

  const ctxPlano = await obterContextoPlanoGrupo(grupoId);
  if (ctxPlano && !ctxPlano.permissoes.permiteRankingECarta) {
    return respostaPlanoRestrito(
      "O Ranking completo está disponível no plano PRO.",
    );
  }

  const url = new URL(request.url);
  const periodoParsed = periodoSchema.safeParse(
    url.searchParams.get("periodo") ?? "temporada",
  );
  const periodo: PeriodoRanking = periodoParsed.success
    ? periodoParsed.data
    : "temporada";

  const db = getDb();

  const [grupoRes, membrosRes] = await Promise.all([
    db.from("grupos").select("id, nome, fuso").eq("id", grupoId).maybeSingle(),
    db
      .from("membros")
      .select(
        "id, usuario_id, apelido, posicao, mostrar_no_ranking, numero_camisa",
      )
      .eq("grupo_id", grupoId)
      .eq("status", "ativo"),
  ]);

  // Fallback se colunas mostrar_no_ranking/numero_camisa ainda não existirem no banco
  let membrosRaw = membrosRes.data as Array<Record<string, unknown>> | null;
  if (membrosRes.error) {
    const fallbackMembros = await db
      .from("membros")
      .select("id, usuario_id, apelido, posicao")
      .eq("grupo_id", grupoId)
      .eq("status", "ativo");
    if (grupoRes.error || fallbackMembros.error) {
      return jsonErro("falha_banco", 500);
    }
    membrosRaw = fallbackMembros.data as Array<Record<string, unknown>> | null;
  } else if (grupoRes.error) {
    return jsonErro("falha_banco", 500);
  }

  if (!grupoRes.data) {
    return jsonErro("grupo_nao_encontrado", 404);
  }

  const fuso = (grupoRes.data.fuso as string | null) || "America/Sao_Paulo";
  const ano = new Date().getFullYear();

  const membrosMap = new Map<string, MembroInfo>();
  let meuMembroId: string | null = null;
  let meuMostrarNoRanking = true;

  for (const m of membrosRaw ?? []) {
    const info: MembroInfo = {
      id: m.id as string,
      usuarioId: m.usuario_id as string,
      apelido: m.apelido as string,
      posicao: m.posicao === "goleiro" ? "goleiro" : "linha",
      mostrarNoRanking:
        typeof m.mostrar_no_ranking === "boolean" ? m.mostrar_no_ranking : true,
      numeroCamisa:
        typeof m.numero_camisa === "number" ? m.numero_camisa : null,
    };
    membrosMap.set(info.id, info);
    if (info.usuarioId === auth.dados.usuario.id) {
      meuMembroId = info.id;
      meuMostrarNoRanking = info.mostrarNoRanking;
    }
  }

  const dataCorte = obterDataCortePeriodo(periodo, new Date(), fuso);
  let registros: RegistroRodadaEntrada[] = [];
  let usouBasePermanente = false;

  // Tenta ler da base permanente `estatisticas_rodada`
  let queryStats = db
    .from("estatisticas_rodada")
    .select(
      "membro_id, data_jogo, papel, partidas, vitorias, empates, derrotas, gols, assistencias, gols_sofridos",
    )
    .eq("grupo_id", grupoId)
    .order("data_jogo", { ascending: false })
    .limit(5000);

  if (dataCorte) {
    queryStats = queryStats.gte("data_jogo", dataCorte);
  }

  const [statsRes, jogosPresencaRes] = await Promise.all([
    queryStats,
    db
      .from("jogos")
      .select("data_hora")
      .eq("grupo_id", grupoId)
      .eq("ranking_modo", "apenas_presenca")
      .neq("status", "cancelado"),
  ]);
  const datasApenasPresenca = new Set(
    (jogosPresencaRes.data ?? []).map((j) =>
      extrairDataJogoLocal(j.data_hora as string, fuso),
    ),
  );
  if (!statsRes.error && statsRes.data && statsRes.data.length > 0) {
    usouBasePermanente = true;
    const ultimaData = statsRes.data[0].data_jogo as string;
    const linhasFiltradas =
      periodo === "ultima_rodada"
        ? statsRes.data.filter((r) => r.data_jogo === ultimaData)
        : statsRes.data;

    for (const r of linhasFiltradas) {
      const membro = membrosMap.get(r.membro_id as string);
      if (!membro || !membro.mostrarNoRanking) continue;
      registros.push({
        membroId: membro.id,
        apelido: membro.apelido,
        posicaoCadastro: membro.posicao,
        numeroCamisa: membro.numeroCamisa,
        dataJogo: r.data_jogo as string,
        papel: r.papel === "goleiro" ? "goleiro" : "linha",
        partidas: Number(r.partidas) || 0,
        vitorias: Number(r.vitorias) || 0,
        empates: Number(r.empates) || 0,
        derrotas: Number(r.derrotas) || 0,
        gols: Number(r.gols) || 0,
        assistencias: Number(r.assistencias) || 0,
        golsSofridos: Number(r.gols_sofridos) || 0,
        apenasPresenca: datasApenasPresenca.has(r.data_jogo as string),
      });
    }
  }

  // Fallback para jogos recentes caso `estatisticas_rodada` ainda esteja vazia
  if (!usouBasePermanente) {
    registros = await carregarRegistrosLegado(
      grupoId,
      fuso,
      dataCorte,
      periodo === "ultima_rodada",
      membrosMap,
    );
  }

  // No fallback legado, descarta linhas sem partidas; em estatisticas_rodada preserva apenas_presenca (partidas === 0)
  if (!usouBasePermanente) {
    registros = registros.filter((r) => r.partidas > 0);
  }

  const datasDistintas = Array.from(
    new Set(registros.map((r) => r.dataJogo).filter(Boolean)),
  ).sort((a, b) => b.localeCompare(a));

  const ultimaDataJogo = datasDistintas[0] ?? null;
  const totalRodadasGrupo = datasDistintas.length;

  const jogadores = agruparEstatisticasPorMembro(registros);

  // Calcula posições da rodada anterior (excluindo `ultimaDataJogo`) quando houver >= 2 rodadas
  const posicoesAnterioresPorAba: Partial<
    Record<AbaRanking, Record<string, number>>
  > = {};

  if (datasDistintas.length >= 2 && ultimaDataJogo && periodo !== "ultima_rodada") {
    const registrosSemUltima = registros.filter(
      (r) => r.dataJogo !== ultimaDataJogo,
    );
    const jogadoresAnt = agruparEstatisticasPorMembro(registrosSemUltima);
    const rodadasAnt = datasDistintas.length - 1;

    for (const aba of ABAS_RANKING) {
      const calcAnt = calcularRankingAba({
        jogadores: jogadoresAnt,
        aba: aba.id,
        totalRodadasGrupo: rodadasAnt,
      });
      const mapaPos: Record<string, number> = {};
      for (const item of calcAnt.elegiveis) {
        mapaPos[item.membroId] = item.posicaoRanking;
      }
      posicoesAnterioresPorAba[aba.id] = mapaPos;
    }
  }

  return jsonOk({
    grupo: { id: grupoRes.data.id, nome: grupoRes.data.nome },
    ano,
    periodo,
    ultimaDataJogo,
    totalRodadasGrupo,
    meuMembroId,
    meuMostrarNoRanking,
    jogadores,
    posicoesAnterioresPorAba,
  });
}
