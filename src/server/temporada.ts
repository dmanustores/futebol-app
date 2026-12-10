import "server-only";
import type { TimeLetra } from "@/src/domain/partidas";
import {
  agruparEstatisticasPorMembro,
  calcularRankingAba,
  type RegistroRodadaEntrada,
} from "@/src/domain/ranking";
import {
  calcularResumoTemporada,
  type EstatisticasTemporada,
  type FormaRecenteRodada,
  type PartidaSimples,
  type PosicoesTemporada,
} from "@/src/domain/temporada";
import { getDb } from "@/src/server/db";

export interface PerfilColegaPublico {
  membroId: string;
  apelido: string;
  posicao: "linha" | "goleiro";
  numeroCamisa: number | null;
  grupoNome: string;
  ano: number;
  rodadas: number;
  partidas: number;
  vitorias: number;
  empates: number;
  derrotas: number;
  gols: number;
  assistencias: number;
  participacoesGol: number;
  aproveitamento: number;
  golsSofridos: number;
  partidasGoleiro: number;
  mediaGolsSofridos: number;
  posicoes: PosicoesTemporada;
  formaRecente: FormaRecenteRodada[];
}

async function calcularPosicoesNoGrupo(
  grupoId: string,
  membroId: string,
  inicioAnoData: string,
): Promise<PosicoesTemporada> {
  const vazio: PosicoesTemporada = {
    rodadas: null,
    gols: null,
    assistencias: null,
    vitorias: null,
  };

  const db = getDb();
  const [membrosRes, statsRes] = await Promise.all([
    db
      .from("membros")
      .select("id, apelido, posicao, mostrar_no_ranking, numero_camisa")
      .eq("grupo_id", grupoId)
      .eq("status", "ativo"),
    db
      .from("estatisticas_rodada")
      .select(
        "membro_id, data_jogo, papel, partidas, vitorias, empates, derrotas, gols, assistencias, gols_sofridos",
      )
      .eq("grupo_id", grupoId)
      .gte("data_jogo", inicioAnoData),
  ]);

  if (membrosRes.error || statsRes.error || !statsRes.data?.length) {
    return vazio;
  }

  const membrosMap = new Map<
    string,
    {
      apelido: string;
      posicao: "linha" | "goleiro";
      mostrarNoRanking: boolean;
      numeroCamisa: number | null;
    }
  >();
  for (const m of membrosRes.data ?? []) {
    membrosMap.set(m.id as string, {
      apelido: m.apelido as string,
      posicao: m.posicao === "goleiro" ? "goleiro" : "linha",
      mostrarNoRanking:
        typeof m.mostrar_no_ranking === "boolean" ? m.mostrar_no_ranking : true,
      numeroCamisa: typeof m.numero_camisa === "number" ? m.numero_camisa : null,
    });
  }

  const registros: RegistroRodadaEntrada[] = [];
  const datas = new Set<string>();
  for (const r of statsRes.data) {
    const m = membrosMap.get(r.membro_id as string);
    if (!m || !m.mostrarNoRanking) continue;
    datas.add(r.data_jogo as string);
    registros.push({
      membroId: r.membro_id as string,
      apelido: m.apelido,
      posicaoCadastro: m.posicao,
      numeroCamisa: m.numeroCamisa,
      dataJogo: r.data_jogo as string,
      papel: r.papel === "goleiro" ? "goleiro" : "linha",
      partidas: Number(r.partidas) || 0,
      vitorias: Number(r.vitorias) || 0,
      empates: Number(r.empates) || 0,
      derrotas: Number(r.derrotas) || 0,
      gols: Number(r.gols) || 0,
      assistencias: Number(r.assistencias) || 0,
      golsSofridos: Number(r.gols_sofridos) || 0,
    });
  }

  const jogadores = agruparEstatisticasPorMembro(registros);
  const totalRodadasGrupo = datas.size;

  const acharPos = (
    aba: "presenca" | "gols" | "assistencias" | "vitorias",
  ): number | null => {
    const calc = calcularRankingAba({
      jogadores,
      aba,
      totalRodadasGrupo,
    });
    return (
      calc.elegiveis.find((item) => item.membroId === membroId)
        ?.posicaoRanking ?? null
    );
  };

  return {
    rodadas: acharPos("presenca"),
    gols: acharPos("gols"),
    assistencias: acharPos("assistencias"),
    vitorias: acharPos("vitorias"),
  };
}

export async function obterEstatisticasTemporadaUsuario(
  usuarioId: string,
  nomeFallback: string,
  grupoId?: string,
): Promise<EstatisticasTemporada> {
  const ano = new Date().getFullYear();
  const inicioAnoIso = `${ano}-01-01T00:00:00.000Z`;
  const inicioAnoData = `${ano}-01-01`;
  const primeiroNome = nomeFallback.trim().split(/\s+/)[0] || nomeFallback;

  const db = getDb();

  let queryMembros = db
    .from("membros")
    .select("id, grupo_id, apelido, posicao, numero_camisa, grupos!inner(nome)")
    .eq("usuario_id", usuarioId)
    .eq("status", "ativo");

  if (grupoId) {
    queryMembros = queryMembros.eq("grupo_id", grupoId);
  }

  const membrosRes = await queryMembros;

  let membros = membrosRes.data;
  if (membrosRes.error) {
    let queryFallback = db
      .from("membros")
      .select("id, grupo_id, apelido, posicao, grupos!inner(nome)")
      .eq("usuario_id", usuarioId)
      .eq("status", "ativo");
    if (grupoId) {
      queryFallback = queryFallback.eq("grupo_id", grupoId);
    }
    const fallback = await queryFallback;
    membros = (fallback.data ?? []).map((m) => ({
      ...m,
      numero_camisa: null,
    }));
  }

  const listaMembros = membros ?? [];
  if (listaMembros.length === 0) {
    return {
      ...calcularResumoTemporada({
        ano,
        apelido: primeiroNome,
        posicao: "linha",
        grupoNome: null,
        jogosIdsParticipados: [],
        alocacoesPorJogo: new Map(),
        partidasEncerradas: [],
        gols: 0,
        assistencias: 0,
      }),
      grupoId: grupoId ?? null,
    };
  }

  const membroAlvo =
    (grupoId
      ? listaMembros.find((m) => m.grupo_id === grupoId)
      : undefined) ?? listaMembros[0];
  const grupoAlvo = Array.isArray(membroAlvo.grupos)
    ? membroAlvo.grupos[0]
    : membroAlvo.grupos;

  const membroId = membroAlvo.id as string;
  const grupoAlvoId = membroAlvo.grupo_id as string;
  const numeroCamisa =
    typeof membroAlvo.numero_camisa === "number"
      ? membroAlvo.numero_camisa
      : null;

  // Tenta ler da base permanente `estatisticas_rodada` apenas do grupo/membro selecionado
  const statsPermRes = await db
    .from("estatisticas_rodada")
    .select(
      "membro_id, data_jogo, papel, partidas, vitorias, empates, derrotas, gols, assistencias, gols_sofridos",
    )
    .eq("membro_id", membroId)
    .eq("grupo_id", grupoAlvoId)
    .gte("data_jogo", inicioAnoData)
    .order("data_jogo", { ascending: false });

  if (!statsPermRes.error && statsPermRes.data && statsPermRes.data.length > 0) {
    const rows = statsPermRes.data;
    const datas = new Set<string>();
    let partidas = 0;
    let vitorias = 0;
    let empates = 0;
    let derrotas = 0;
    let gols = 0;
    let assistencias = 0;

    for (const r of rows) {
      datas.add(r.data_jogo as string);
      partidas += Number(r.partidas) || 0;
      vitorias += Number(r.vitorias) || 0;
      empates += Number(r.empates) || 0;
      derrotas += Number(r.derrotas) || 0;
      gols += Number(r.gols) || 0;
      assistencias += Number(r.assistencias) || 0;
    }

    const aproveitamento =
      partidas > 0
        ? Math.round(((vitorias * 3 + empates) / (partidas * 3)) * 100)
        : 0;

    const formaRecente: FormaRecenteRodada[] = rows
      .slice(0, 5)
      .map((r) => ({
        dataJogo: r.data_jogo as string,
        papel: r.papel === "goleiro" ? "goleiro" : "linha",
        partidas: Number(r.partidas) || 0,
        vitorias: Number(r.vitorias) || 0,
        empates: Number(r.empates) || 0,
        derrotas: Number(r.derrotas) || 0,
        gols: Number(r.gols) || 0,
        assistencias: Number(r.assistencias) || 0,
        golsSofridos: Number(r.gols_sofridos) || 0,
      }));

    const posicoes = await calcularPosicoesNoGrupo(
      grupoAlvoId,
      membroId,
      inicioAnoData,
    );

    return {
      ano,
      apelido: (membroAlvo.apelido as string) || primeiroNome,
      posicao: membroAlvo.posicao === "goleiro" ? "goleiro" : "linha",
      grupoId: grupoAlvoId,
      grupoNome: (grupoAlvo?.nome as string | undefined) ?? null,
      rodadas: datas.size,
      partidas,
      vitorias,
      empates,
      derrotas,
      gols,
      assistencias,
      aproveitamento,
      participacoesGol: gols + assistencias,
      numeroCamisa,
      posicoes,
      formaRecente,
    };
  }

  // Fallback para leitura direta em `jogos` encerrados caso `estatisticas_rodada` ainda esteja vazia
  const { data: inscricoesRows } = await db
    .from("inscricoes")
    .select("id, jogo_id, tipo, situacao, jogos!inner(id, data_hora, status)")
    .eq("membro_id", membroId)
    .eq("situacao", "ativa")
    .eq("jogos.status", "encerrado")
    .gte("jogos.data_hora", inicioAnoIso);

  const inscricoes = inscricoesRows ?? [];
  if (inscricoes.length === 0) {
    return {
      ...calcularResumoTemporada({
        ano,
        apelido: (membroAlvo.apelido as string) || primeiroNome,
        posicao: membroAlvo.posicao === "goleiro" ? "goleiro" : "linha",
        grupoNome: (grupoAlvo?.nome as string | undefined) ?? null,
        jogosIdsParticipados: [],
        alocacoesPorJogo: new Map(),
        partidasEncerradas: [],
        gols: 0,
        assistencias: 0,
      }),
      grupoId: grupoAlvoId,
      numeroCamisa,
    };
  }

  const inscricaoIds = inscricoes.map((i) => i.id as string);
  const jogoIds = Array.from(new Set(inscricoes.map((i) => i.jogo_id as string)));

  const jogosTitularIds = inscricoes
    .filter((i) => i.tipo === "titular")
    .map((i) => i.jogo_id as string);

  const [golsRes, assistenciasRes, alocacoesRes, partidasRes] =
    await Promise.all([
      db
        .from("partida_eventos")
        .select("id")
        .in("autor_inscricao_id", inscricaoIds)
        .eq("tipo", "gol"),
      db
        .from("partida_eventos")
        .select("id")
        .in("assistencia_inscricao_id", inscricaoIds),
      db
        .from("sorteio_alocacoes")
        .select(
          "inscricao_id, time, sorteios!inner(id, jogo_id, status, versao)",
        )
        .in("inscricao_id", inscricaoIds)
        .in("sorteios.status", ["confirmado", "desatualizado"]),
      db
        .from("partidas")
        .select("jogo_id, time_casa, time_visitante, vencedor")
        .in("jogo_id", jogoIds)
        .eq("status", "encerrada"),
    ]);

  const melhorAlocacaoPorJogo = new Map<
    string,
    { versao: number; time: TimeLetra }
  >();
  for (const row of alocacoesRes.data ?? []) {
    const s = Array.isArray(row.sorteios) ? row.sorteios[0] : row.sorteios;
    if (!s?.jogo_id) continue;
    const jId = s.jogo_id as string;
    const versao = Number(s.versao) || 0;
    const atual = melhorAlocacaoPorJogo.get(jId);
    if (!atual || versao >= atual.versao) {
      melhorAlocacaoPorJogo.set(jId, {
        versao,
        time: row.time as TimeLetra,
      });
    }
  }

  const alocacoesPorJogo = new Map<string, TimeLetra>();
  for (const [jId, info] of melhorAlocacaoPorJogo.entries()) {
    alocacoesPorJogo.set(jId, info.time);
  }

  const partidasEncerradas: PartidaSimples[] = (partidasRes.data ?? []).map(
    (p) => ({
      jogoId: p.jogo_id as string,
      timeCasa: p.time_casa as TimeLetra,
      timeVisitante: p.time_visitante as TimeLetra,
      vencedor: (p.vencedor as TimeLetra | "empate" | null) ?? null,
    }),
  );

  const jogosParticipados = [
    ...jogosTitularIds,
    ...Array.from(alocacoesPorJogo.keys()),
  ];

  return {
    ...calcularResumoTemporada({
      ano,
      apelido: (membroAlvo.apelido as string) || primeiroNome,
      posicao: membroAlvo.posicao === "goleiro" ? "goleiro" : "linha",
      grupoNome: (grupoAlvo?.nome as string | undefined) ?? null,
      jogosIdsParticipados: jogosParticipados,
      alocacoesPorJogo,
      partidasEncerradas,
      gols: (golsRes.data ?? []).length,
      assistencias: (assistenciasRes.data ?? []).length,
    }),
    grupoId: grupoAlvoId,
    numeroCamisa,
  };
}

export async function obterEstatisticasTemporadaPorGrupo(
  usuarioId: string,
  nomeFallback: string,
  grupoIds: string[],
): Promise<Record<string, EstatisticasTemporada>> {
  const unicos = Array.from(new Set(grupoIds.filter(Boolean)));
  if (unicos.length === 0) return {};

  const entradas = await Promise.all(
    unicos.map(async (gId) => {
      const stats = await obterEstatisticasTemporadaUsuario(
        usuarioId,
        nomeFallback,
        gId,
      );
      return [gId, stats] as const;
    }),
  );

  return Object.fromEntries(entradas);
}

/**
 * Retorna o perfil esportivo público de um colega no grupo para o modal do Ranking.
 * Nunca consulta nem retorna telefone, estrelas, advertências, pagamento ou faltas.
 */
export async function obterPerfilColegaGrupo(
  grupoId: string,
  membroId: string,
): Promise<
  | { ok: true; dados: PerfilColegaPublico }
  | { ok: false; motivo: "nao_encontrado" | "oculto" }
> {
  const db = getDb();
  const ano = new Date().getFullYear();
  const inicioAnoData = `${ano}-01-01`;

  const { data: membro, error } = await db
    .from("membros")
    .select(
      "id, grupo_id, apelido, posicao, status, mostrar_no_ranking, numero_camisa, grupos!inner(nome)",
    )
    .eq("id", membroId)
    .eq("grupo_id", grupoId)
    .maybeSingle();

  if (error || !membro || membro.status !== "ativo") {
    return { ok: false, motivo: "nao_encontrado" };
  }

  if (membro.mostrar_no_ranking === false) {
    return { ok: false, motivo: "oculto" };
  }

  const grupo = Array.isArray(membro.grupos) ? membro.grupos[0] : membro.grupos;
  const { data: rows } = await db
    .from("estatisticas_rodada")
    .select(
      "data_jogo, papel, partidas, vitorias, empates, derrotas, gols, assistencias, gols_sofridos",
    )
    .eq("grupo_id", grupoId)
    .eq("membro_id", membroId)
    .gte("data_jogo", inicioAnoData)
    .order("data_jogo", { ascending: false });

  const lista = rows ?? [];
  let partidas = 0;
  let vitorias = 0;
  let empates = 0;
  let derrotas = 0;
  let gols = 0;
  let assistencias = 0;
  let golsSofridos = 0;
  let partidasGoleiro = 0;

  for (const r of lista) {
    const p = Number(r.partidas) || 0;
    partidas += p;
    vitorias += Number(r.vitorias) || 0;
    empates += Number(r.empates) || 0;
    derrotas += Number(r.derrotas) || 0;
    gols += Number(r.gols) || 0;
    assistencias += Number(r.assistencias) || 0;
    if (r.papel === "goleiro") {
      partidasGoleiro += p;
      golsSofridos += Number(r.gols_sofridos) || 0;
    }
  }

  const aproveitamento =
    partidas > 0
      ? Math.round(((vitorias * 3 + empates) / (partidas * 3)) * 100)
      : 0;
  const mediaGolsSofridos =
    partidasGoleiro > 0
      ? Math.round((golsSofridos / partidasGoleiro) * 100) / 100
      : 0;

  const formaRecente: FormaRecenteRodada[] = lista.slice(0, 5).map((r) => ({
    dataJogo: r.data_jogo as string,
    papel: r.papel === "goleiro" ? "goleiro" : "linha",
    partidas: Number(r.partidas) || 0,
    vitorias: Number(r.vitorias) || 0,
    empates: Number(r.empates) || 0,
    derrotas: Number(r.derrotas) || 0,
    gols: Number(r.gols) || 0,
    assistencias: Number(r.assistencias) || 0,
    golsSofridos: Number(r.gols_sofridos) || 0,
  }));

  const posicoes = await calcularPosicoesNoGrupo(
    grupoId,
    membroId,
    inicioAnoData,
  );

  return {
    ok: true,
    dados: {
      membroId: membro.id as string,
      apelido: membro.apelido as string,
      posicao: membro.posicao === "goleiro" ? "goleiro" : "linha",
      numeroCamisa:
        typeof membro.numero_camisa === "number" ? membro.numero_camisa : null,
      grupoNome: (grupo?.nome as string | undefined) ?? "Grupo",
      ano,
      rodadas: lista.length,
      partidas,
      vitorias,
      empates,
      derrotas,
      gols,
      assistencias,
      participacoesGol: gols + assistencias,
      aproveitamento,
      golsSofridos,
      partidasGoleiro,
      mediaGolsSofridos,
      posicoes,
      formaRecente,
    },
  };
}
