import "server-only";
import {
  extrairNomesTimesJogo,
  obterNomeTime,
  type NomesTimesJogo,
} from "@/src/domain/coletes";
import {
  decidirProximaPartida,
  extrairConfigPartidas,
  type TimeLetra,
} from "@/src/domain/partidas";
import { executarEmBackground } from "@/src/server/background";
import { getDb } from "@/src/server/db";
import { registrarLog } from "@/src/server/logs";
import {
  criarAvisoENotificar,
  obterFiscaisEAdmsDoGrupo,
} from "@/src/server/notificacoes";

export interface ResumoEncerramentoAutomatico {
  encerradas: number;
  pausadasNoLimite: number;
  ultimaEncerrada: {
    id: string;
    numero: number;
    vencedor: TimeLetra | "empate";
    quemSai: TimeLetra;
    quemFica: TimeLetra;
  } | null;
}

export interface PartidaExpiracaoRow {
  id: string;
  numero: number;
  status: string;
  retomada_em: string | null;
  duracao_segundos: number | string | null;
  segundos_acumulados: number | string | null;
  gols_casa: number | string;
  gols_visitante: number | string;
  time_casa: string;
  time_visitante: string;
  time_defensor: string | null;
}

/**
 * Verifica partidas com status 'em_andamento' cujo tempo limite já foi atingido.
 * - Se empatada e regra_empate === 'manual': pausa exatamente no tempo limite aguardando ADM/FISCAL escolher quem sai.
 * - Caso contrário: encerra automaticamente no instante exato do tempo limite, dispara Web Push (vibração nativa no iOS/Android) e registra no log.
 */
export async function encerrarPartidasExpiradasDoJogo(
  jogoId: string,
  grupoId: string,
  grupoConfig: unknown,
  agora = new Date(),
  opcoes?: {
    partidasPreCarregadas?: PartidaExpiracaoRow[];
    nomesTimes?: NomesTimesJogo;
    quantidadeTimes?: number;
  },
): Promise<ResumoEncerramentoAutomatico> {
  const db = getDb();
  const cfg = extrairConfigPartidas(grupoConfig);
  const agoraMs = agora.getTime();

  let ativas: PartidaExpiracaoRow[];
  if (opcoes?.partidasPreCarregadas) {
    ativas = opcoes.partidasPreCarregadas.filter(
      (p) => p.status === "em_andamento",
    );
  } else {
    const { data, error } = await db
      .from("partidas")
      .select("*")
      .eq("jogo_id", jogoId)
      .eq("status", "em_andamento");
    if (error || !data || data.length === 0) {
      return { encerradas: 0, pausadasNoLimite: 0, ultimaEncerrada: null };
    }
    ativas = data as PartidaExpiracaoRow[];
  }

  const expiradas = ativas.filter((p) => {
    if (!p.retomada_em) return false;
    const duracao = Number(p.duracao_segundos) || cfg.tempo_partida_minutos * 60;
    const base = Number(p.segundos_acumulados) || 0;
    const retomadaMs = new Date(p.retomada_em).getTime();
    const delta = Math.max(0, Math.floor((agoraMs - retomadaMs) / 1000));
    return base + delta >= duracao;
  });

  if (expiradas.length === 0) {
    return { encerradas: 0, pausadasNoLimite: 0, ultimaEncerrada: null };
  }

  let nomesTimes = opcoes?.nomesTimes;
  if (!nomesTimes) {
    const { data: jogoRow } = await db
      .from("jogos")
      .select("nomes_times")
      .eq("id", jogoId)
      .maybeSingle();
    nomesTimes = extrairNomesTimesJogo(jogoRow?.nomes_times);
  }

  let encerradas = 0;
  let pausadasNoLimite = 0;
  let ultimaEncerrada: ResumoEncerramentoAutomatico["ultimaEncerrada"] = null;
  const notificacoesPendentes: Array<{
    tituloPush: string;
    texto: string;
  }> = [];
  const logsPendentes: Array<Parameters<typeof registrarLog>[0]> = [];

  for (const p of expiradas) {
    const duracao = Number(p.duracao_segundos) || cfg.tempo_partida_minutos * 60;
    const base = Number(p.segundos_acumulados) || 0;
    const retomadaMs = p.retomada_em
      ? new Date(p.retomada_em).getTime()
      : agoraMs;

    const golsCasa = Number(p.gols_casa) || 0;
    const golsVis = Number(p.gols_visitante) || 0;
    const nomeCasa = obterNomeTime(p.time_casa as TimeLetra, nomesTimes);
    const nomeVis = obterNomeTime(p.time_visitante as TimeLetra, nomesTimes);

    if (golsCasa === golsVis && cfg.regra_empate === "manual") {
      const { data: pausada } = await db
        .from("partidas")
        .update({
          status: "pausada",
          segundos_acumulados: duracao,
          retomada_em: null,
        })
        .eq("id", p.id)
        .eq("status", "em_andamento")
        .select("id")
        .maybeSingle();

      if (pausada) {
        pausadasNoLimite += 1;
        notificacoesPendentes.push({
          tituloPush: "⏱️ Tempo esgotado!",
          texto: `Partida #${p.numero} empatada (${nomeCasa} ${golsCasa} × ${golsVis} ${nomeVis}). Escolha qual time sai.`,
        });
      }
      continue;
    }

    const cfgObj =
      grupoConfig && typeof grupoConfig === "object" && !Array.isArray(grupoConfig)
        ? (grupoConfig as Record<string, unknown>)
        : {};
    const quantidadeTimes =
      opcoes?.quantidadeTimes ??
      (typeof cfgObj.quantidade_times === "number" &&
      Number.isInteger(cfgObj.quantidade_times) &&
      cfgObj.quantidade_times >= 2 &&
      cfgObj.quantidade_times <= 4
        ? cfgObj.quantidade_times
        : 3);
    const decisao = decidirProximaPartida({
      timeCasa: p.time_casa as TimeLetra,
      timeVisitante: p.time_visitante as TimeLetra,
      golsCasa,
      golsVisitante: golsVis,
      timeDefensor: (p.time_defensor as TimeLetra | null) ?? null,
      regraEmpate: cfg.regra_empate,
      quantidadeTimes,
    });

    const segundosRestantesNaRetomada = Math.max(0, duracao - base);
    const encerradaEmIso = new Date(
      Math.min(agoraMs, retomadaMs + segundosRestantesNaRetomada * 1000),
    ).toISOString();

    const { data: atualizada } = await db
      .from("partidas")
      .update({
        status: "encerrada",
        segundos_acumulados: duracao,
        retomada_em: null,
        encerrada_em: encerradaEmIso,
        vencedor: decisao.vencedor,
        proximo_fora: decisao.quemSai,
      })
      .eq("id", p.id)
      .eq("status", "em_andamento")
      .select("id, numero")
      .maybeSingle();

    if (atualizada) {
      encerradas += 1;
      ultimaEncerrada = {
        id: atualizada.id as string,
        numero: Number(atualizada.numero),
        vencedor: decisao.vencedor,
        quemSai: decisao.quemSai,
        quemFica: decisao.quemFica,
      };

      logsPendentes.push({
        grupoId,
        acao: "partida_encerrada_tempo",
        entidade: "partidas",
        entidadeId: p.id as string,
        depois: {
          numero: Number(p.numero),
          placar: `${p.time_casa} ${golsCasa} x ${golsVis} ${p.time_visitante}`,
          vencedor: decisao.vencedor,
          quem_sai: decisao.quemSai,
          duracao_segundos: duracao,
        },
      });

      const resumoResultado =
        decisao.vencedor === "empate"
          ? decisao.saemOsDois
            ? "Empate — saem os 2 times!"
            : `Empate — ${obterNomeTime(decisao.quemSai, nomesTimes)} sai.`
          : `Vitória ${obterNomeTime(decisao.vencedor, nomesTimes)}!`;
      notificacoesPendentes.push({
        tituloPush: "⏱️ Fim de partida!",
        texto: `#${p.numero} · ${nomeCasa} ${golsCasa} × ${golsVis} ${nomeVis} — ${resumoResultado}`,
      });
    }
  }

  if (logsPendentes.length > 0 || notificacoesPendentes.length > 0) {
    await executarEmBackground("ENCERRAR_PARTIDAS_EXPIRADAS", async () => {
      const fiscaisEAdms =
        notificacoesPendentes.length > 0
          ? await obterFiscaisEAdmsDoGrupo(grupoId)
          : [];

      await Promise.all([
        ...logsPendentes.map((l) => registrarLog(l)),
        ...(fiscaisEAdms.length > 0
          ? notificacoesPendentes.map((n) =>
              criarAvisoENotificar({
                grupoId,
                tipo: "partidas_resumo",
                tituloPush: n.tituloPush,
                texto: n.texto,
                urlPush: `/partidas?grupoId=${encodeURIComponent(grupoId)}`,
                destinatariosUsuarioIds: fiscaisEAdms,
                gravarMural: false,
                enviarWhatsappGrupo: false,
              }),
            )
          : []),
      ]);
    });
  }

  return { encerradas, pausadasNoLimite, ultimaEncerrada };
}
