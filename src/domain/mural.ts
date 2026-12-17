import {
  TOLERANCIA_ENCERRAMENTO_JOGO_MS,
  type RodadaCalculada,
} from "./cronograma.ts";
import { obterPartesNoFuso } from "./tempo.ts";

export interface AvisoMuralBase {
  id: string;
  tipo: string;
  texto: string;
  criado_em: string;
}

const TIPOS_PRE_ABERTURA = new Set(["aquecimento_vespera", "pre_abertura_hoje"]);
const TIPOS_CAPTACAO_LISTA = new Set(["lista_aberta", "lembrete_vagas"]);
const TIPOS_PRE_JOGO = new Set([
  "aquecimento_vespera",
  "pre_abertura_hoje",
  "lista_aberta",
  "lembrete_vagas",
  "lista_completa_dia_jogo",
  "lembrete_pagamento",
  "sorteio_aguardando_aprovacao",
  "sorteio_desatualizado",
  "suplente_promovido",
  "times_confirmados",
  "partida_cancelada",
  "partida_reaberta",
]);

/** Tipos cujo aviso mais recente substitui o anterior no mural (evita empilhar). */
const TIPOS_SUBSTITUIVEIS = new Set([
  "aquecimento_vespera",
  "pre_abertura_hoje",
  "lembrete_vagas",
  "lista_completa_dia_jogo",
  "lembrete_pagamento",
  "times_confirmados",
  "partidas_resumo",
]);

const MARGEM_ANTES_ABERTURA_MS = 36 * 60 * 60 * 1000; // cobre quinta (véspera da abertura)
const JANELA_POS_JOGO_RESUMO_MS = 36 * 60 * 60 * 1000; // mantém campeão na terça, limpa na quarta
const SETE_DIAS_MS = 7 * 24 * 60 * 60 * 1000;

function mesmoDiaCivilNoFuso(a: Date, b: Date, fuso: string): boolean {
  const pa = obterPartesNoFuso(a, fuso);
  const pb = obterPartesNoFuso(b, fuso);
  return pa.ano === pb.ano && pa.mes === pb.mes && pa.dia === pb.dia;
}

/**
 * Filtra e deduplica os avisos do mural conforme o Plano Semanal:
 * - Quinta / pré-abertura: exibe aquecimento/pré-abertura (e limpa ao abrir a lista).
 * - Sexta a Domingo: exibe lista aberta e apenas o lembrete de vagas mais recente.
 * - Dia do jogo: oculta captação antiga (`lista_aberta` / `lembrete_vagas`), mantendo
 *   status do dia (`lista_completa_dia_jogo`, `times_confirmados`, etc.).
 * - Pós-jogo (terça): mantém apenas `partidas_resumo` por até 36h; quarta fica clean.
 */
export function filtrarAvisosMural<T extends AvisoMuralBase>(
  avisos: T[],
  opcoes: {
    agora?: Date;
    fuso?: string;
    rodada: RodadaCalculada;
    statusJogoAtual?: string | null;
    ultimoJogoEncerradoDataHora?: string | null;
  },
): T[] {
  const agora = opcoes.agora ?? new Date();
  const fuso = opcoes.fuso ?? "America/Sao_Paulo";
  const { rodada, statusJogoAtual, ultimoJogoEncerradoDataHora } = opcoes;

  const agoraMs = agora.getTime();
  const inicioCicloMs =
    rodada.dataHoraAbertura.getTime() - MARGEM_ANTES_ABERTURA_MS;
  const fimRodadaAnteriorMs =
    rodada.dataHoraJogo.getTime() +
    TOLERANCIA_ENCERRAMENTO_JOGO_MS -
    SETE_DIAS_MS;
  const fimUltimoEncerradoMs = ultimoJogoEncerradoDataHora
    ? new Date(ultimoJogoEncerradoDataHora).getTime() +
      TOLERANCIA_ENCERRAMENTO_JOGO_MS
    : Number.NEGATIVE_INFINITY;
  const inicioMinimoPreJogoMs = Math.max(
    inicioCicloMs,
    fimRodadaAnteriorMs,
    Number.isFinite(fimUltimoEncerradoMs)
      ? fimUltimoEncerradoMs
      : Number.NEGATIVE_INFINITY,
  );

  const ehDiaDoJogo = mesmoDiaCivilNoFuso(agora, rodada.dataHoraJogo, fuso);
  const ehDiaAbertura = mesmoDiaCivilNoFuso(
    agora,
    rodada.dataHoraAbertura,
    fuso,
  );
  const listaJaAbriu =
    (statusJogoAtual != null && statusJogoAtual !== "agendado") ||
    agoraMs >= rodada.dataHoraAbertura.getTime();
  const listaNaoEstaMaisAberta =
    statusJogoAtual != null &&
    statusJogoAtual !== "aberto" &&
    statusJogoAtual !== "agendado";
  const sorteioJaConfirmado = statusJogoAtual === "sorteado";
  const jogoEncerradoOuCancelado =
    statusJogoAtual === "encerrado" ||
    statusJogoAtual === "cancelado" ||
    agoraMs > rodada.dataHoraJogo.getTime() + TOLERANCIA_ENCERRAMENTO_JOGO_MS;

  const tiposVistos = new Set<string>();

  return avisos.filter((aviso) => {
    const criadoMs = new Date(aviso.criado_em).getTime();
    if (Number.isNaN(criadoMs)) return false;

    if (aviso.tipo === "partidas_resumo") {
      if (agoraMs - criadoMs > JANELA_POS_JOGO_RESUMO_MS) {
        return false;
      }
    } else if (TIPOS_PRE_JOGO.has(aviso.tipo)) {
      if (criadoMs < inicioMinimoPreJogoMs) {
        return false;
      }
    } else if (criadoMs < inicioCicloMs) {
      return false;
    }

    if (TIPOS_PRE_ABERTURA.has(aviso.tipo)) {
      if (listaJaAbriu) return false;
      if (aviso.tipo === "aquecimento_vespera" && ehDiaAbertura) return false;
    }

    if (jogoEncerradoOuCancelado && TIPOS_PRE_JOGO.has(aviso.tipo)) {
      return false;
    }

    if (
      (ehDiaDoJogo || listaNaoEstaMaisAberta) &&
      TIPOS_CAPTACAO_LISTA.has(aviso.tipo)
    ) {
      return false;
    }

    if (
      sorteioJaConfirmado &&
      (aviso.tipo === "lista_completa_dia_jogo" ||
        aviso.tipo === "lembrete_pagamento")
    ) {
      return false;
    }

    if (TIPOS_SUBSTITUIVEIS.has(aviso.tipo)) {
      if (tiposVistos.has(aviso.tipo)) return false;
      tiposVistos.add(aviso.tipo);
    }

    return true;
  });
}
