/**
 * Regras puras para decidir quando o bot deve enviar o lembrete automático
 * de vagas abertas no grupo do WhatsApp.
 *
 * Regras padrão:
 * 1. Lista aberta, antes da hora marcada do jogo, e ainda faltando titulares.
 * 2. Passaram-se pelo menos 2 horas desde a abertura da lista.
 * 3. Está há pelo menos `horas_sem_inscricao` (padrão 3h) sem nenhuma nova inscrição.
 * 4. Dispara até `max_por_dia` vezes (2x, 3x padrão ou 4x) no mesmo dia local,
 *    espaçados pelo intervalo `horas_sem_inscricao`, dentro das janelas habilitadas
 *    (manhã 08:00–12:59, tarde 13:00–18:59, início da noite 19:00–20:59),
 *    sempre antes da hora marcada do jogo.
 */

export type PeriodoDiaLembrete = "manha" | "tarde" | "noite";

export const HORAS_SEM_INSCRICAO_LEMBRETE_OPCOES = [2, 3, 4, 6] as const;
export type HorasSemInscricaoLembrete =
  (typeof HORAS_SEM_INSCRICAO_LEMBRETE_OPCOES)[number];

export const MAX_LEMBRETES_POR_DIA_OPCOES = [2, 3, 4] as const;
export type MaxLembretesPorDia = (typeof MAX_LEMBRETES_POR_DIA_OPCOES)[number];

export interface LembreteVagasConfig {
  horas_sem_inscricao: HorasSemInscricaoLembrete;
  max_por_dia: MaxLembretesPorDia;
  enviar_manha: boolean;
  enviar_tarde: boolean;
  enviar_noite: boolean;
}

export const LEMBRETE_VAGAS_CONFIG_PADRAO: LembreteVagasConfig = {
  horas_sem_inscricao: 3,
  max_por_dia: 3,
  enviar_manha: true,
  enviar_tarde: true,
  enviar_noite: false,
};

export const MIN_APOS_ABERTURA_MS = 2 * 60 * 60 * 1000; // 2h
export const MIN_SEM_MOVIMENTACAO_MS = 3 * 60 * 60 * 1000; // 3h (padrão)

export function extrairConfigLembreteVagas(raw: unknown): LembreteVagasConfig {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  const horasBruta = obj.horas_sem_inscricao;
  const horas: HorasSemInscricaoLembrete =
    horasBruta === 2 || horasBruta === 3 || horasBruta === 4 || horasBruta === 6
      ? horasBruta
      : LEMBRETE_VAGAS_CONFIG_PADRAO.horas_sem_inscricao;

  const maxPorDiaBruta = obj.max_por_dia;
  const maxPorDia: MaxLembretesPorDia =
    maxPorDiaBruta === 2 || maxPorDiaBruta === 3 || maxPorDiaBruta === 4
      ? maxPorDiaBruta
      : LEMBRETE_VAGAS_CONFIG_PADRAO.max_por_dia;

  return {
    horas_sem_inscricao: horas,
    max_por_dia: maxPorDia,
    enviar_manha:
      typeof obj.enviar_manha === "boolean"
        ? obj.enviar_manha
        : LEMBRETE_VAGAS_CONFIG_PADRAO.enviar_manha,
    enviar_tarde:
      typeof obj.enviar_tarde === "boolean"
        ? obj.enviar_tarde
        : LEMBRETE_VAGAS_CONFIG_PADRAO.enviar_tarde,
    enviar_noite:
      typeof obj.enviar_noite === "boolean"
        ? obj.enviar_noite
        : LEMBRETE_VAGAS_CONFIG_PADRAO.enviar_noite,
  };
}

export function obterChavePeriodoLocal(
  data: Date,
  fuso = "America/Sao_Paulo",
): { dataLocal: string; horaLocal: number; periodo: PeriodoDiaLembrete | null } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: fuso,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(data);

  const get = (tipo: string) => parts.find((p) => p.type === tipo)?.value ?? "00";
  const dataLocal = `${get("year")}-${get("month")}-${get("day")}`;
  const horaRaw = Number(get("hour"));
  const horaLocal = horaRaw === 24 ? 0 : horaRaw;

  let periodo: PeriodoDiaLembrete | null = null;
  if (horaLocal >= 8 && horaLocal < 13) {
    periodo = "manha";
  } else if (horaLocal >= 13 && horaLocal < 19) {
    periodo = "tarde";
  } else if (horaLocal >= 19 && horaLocal < 21) {
    periodo = "noite";
  }

  return { dataLocal, horaLocal, periodo };
}

export interface EntradaAvaliacaoLembreteVagas {
  agora: Date;
  fuso: string;
  statusJogo: string;
  dataHoraJogo: Date;
  abertoEm: Date | null;
  ultimaInscricaoEm: Date | null;
  titularesAtivos: number;
  maxTitulares: number;
  ultimoLembreteEnviadoEm: Date | null;
  enviosHoje?: number;
  config?: Partial<LembreteVagasConfig> | null;
}

export interface ResultadoAvaliacaoLembreteVagas {
  deveEnviar: boolean;
  periodo: PeriodoDiaLembrete | null;
  vagasRestantes: number;
  motivo?: string;
}

function periodoHabilitado(
  periodo: PeriodoDiaLembrete | null,
  cfg: LembreteVagasConfig,
): boolean {
  if (periodo === "manha") return cfg.enviar_manha;
  if (periodo === "tarde") return cfg.enviar_tarde;
  if (periodo === "noite") return cfg.enviar_noite;
  return false;
}

export function avaliarLembreteVagasAbertas(
  entrada: EntradaAvaliacaoLembreteVagas,
): ResultadoAvaliacaoLembreteVagas {
  const {
    agora,
    fuso,
    statusJogo,
    dataHoraJogo,
    abertoEm,
    ultimaInscricaoEm,
    titularesAtivos,
    maxTitulares,
    ultimoLembreteEnviadoEm,
    enviosHoje,
    config,
  } = entrada;

  const cfg = extrairConfigLembreteVagas(config);
  const vagasRestantes = Math.max(0, maxTitulares - titularesAtivos);

  if (statusJogo !== "aberto") {
    return {
      deveEnviar: false,
      periodo: null,
      vagasRestantes,
      motivo: "jogo_nao_aberto",
    };
  }

  if (vagasRestantes <= 0) {
    return {
      deveEnviar: false,
      periodo: null,
      vagasRestantes: 0,
      motivo: "lista_completa",
    };
  }

  // Nunca envia depois ou na hora marcada do jogo
  if (agora.getTime() >= dataHoraJogo.getTime()) {
    return {
      deveEnviar: false,
      periodo: null,
      vagasRestantes,
      motivo: "apos_hora_jogo",
    };
  }

  // Verifica janela permitida e habilitada no grupo
  const infoAgora = obterChavePeriodoLocal(agora, fuso);
  if (!infoAgora.periodo || !periodoHabilitado(infoAgora.periodo, cfg)) {
    return {
      deveEnviar: false,
      periodo: null,
      vagasRestantes,
      motivo: "fora_horario_permitido",
    };
  }

  // 1. Pelo menos 2 horas após a abertura da lista
  if (!abertoEm || agora.getTime() - abertoEm.getTime() < MIN_APOS_ABERTURA_MS) {
    return {
      deveEnviar: false,
      periodo: infoAgora.periodo,
      vagasRestantes,
      motivo: "menos_de_2h_abertura",
    };
  }

  // 2. Pelo menos X horas sem nenhuma nova inscrição (ou desde a abertura, se 0 inscritos)
  const minSemMovimentacaoMs = cfg.horas_sem_inscricao * 60 * 60 * 1000;
  const referenciaMovimentacao = ultimaInscricaoEm ?? abertoEm;
  if (agora.getTime() - referenciaMovimentacao.getTime() < minSemMovimentacaoMs) {
    return {
      deveEnviar: false,
      periodo: infoAgora.periodo,
      vagasRestantes,
      motivo: "movimentacao_recente",
    };
  }

  // 3. Espaçamento mínimo entre envios consecutivos e limite máximo diário
  if (
    ultimoLembreteEnviadoEm &&
    agora.getTime() - ultimoLembreteEnviadoEm.getTime() < minSemMovimentacaoMs
  ) {
    return {
      deveEnviar: false,
      periodo: infoAgora.periodo,
      vagasRestantes,
      motivo: "intervalo_entre_lembretes",
    };
  }

  const totalEnviosHoje =
    typeof enviosHoje === "number"
      ? enviosHoje
      : ultimoLembreteEnviadoEm &&
          obterChavePeriodoLocal(ultimoLembreteEnviadoEm, fuso).dataLocal ===
            infoAgora.dataLocal
        ? 1
        : 0;

  if (totalEnviosHoje >= cfg.max_por_dia) {
    return {
      deveEnviar: false,
      periodo: infoAgora.periodo,
      vagasRestantes,
      motivo: "limite_diario_atingido",
    };
  }

  return {
    deveEnviar: true,
    periodo: infoAgora.periodo,
    vagasRestantes,
  };
}

export interface EntradaAvaliacaoListaCompletaDiaJogo {
  agora: Date;
  fuso: string;
  statusJogo: string;
  dataHoraJogo: Date;
  dataHoraPrazoPagamento: Date;
  titularesAtivos: number;
  maxTitulares: number;
  ultimoAvisoListaCompletaEm: Date | null;
  abertoEm?: Date | null;
}

export interface ResultadoAvaliacaoListaCompletaDiaJogo {
  deveEnviar: boolean;
  motivo?: string;
}

/**
 * Avalia se deve enviar o aviso matinal no dia do jogo informando que a lista
 * está completa, mas que podem abrir vagas caso haja inadimplentes até o prazo (ex.: 16:00).
 */
export function avaliarAvisoListaCompletaDiaJogo(
  entrada: EntradaAvaliacaoListaCompletaDiaJogo,
): ResultadoAvaliacaoListaCompletaDiaJogo {
  const {
    agora,
    fuso,
    statusJogo,
    dataHoraJogo,
    dataHoraPrazoPagamento,
    titularesAtivos,
    maxTitulares,
    ultimoAvisoListaCompletaEm,
    abertoEm,
  } = entrada;

  if (statusJogo !== "aberto") {
    return { deveEnviar: false, motivo: "jogo_nao_aberto" };
  }

  if (titularesAtivos < maxTitulares) {
    return { deveEnviar: false, motivo: "lista_incompleta" };
  }

  if (agora.getTime() >= dataHoraPrazoPagamento.getTime()) {
    return { deveEnviar: false, motivo: "apos_prazo_pagamento" };
  }

  const infoAgora = obterChavePeriodoLocal(agora, fuso);
  const infoJogo = obterChavePeriodoLocal(dataHoraJogo, fuso);

  // 1. Primeiro aviso imediato (em horário diurno) quando a lista acaba de encher nesta abertura
  const primeiroAvisoAoCompletar =
    Boolean(abertoEm) &&
    infoAgora.periodo !== null &&
    (!ultimoAvisoListaCompletaEm ||
      ultimoAvisoListaCompletaEm.getTime() < (abertoEm as Date).getTime());

  if (primeiroAvisoAoCompletar) {
    return { deveEnviar: true };
  }

  if (infoAgora.dataLocal !== infoJogo.dataLocal) {
    return { deveEnviar: false, motivo: "nao_eh_dia_do_jogo" };
  }

  if (infoAgora.periodo !== "manha") {
    return { deveEnviar: false, motivo: "fora_janela_manha" };
  }

  if (ultimoAvisoListaCompletaEm) {
    const infoUltimo = obterChavePeriodoLocal(ultimoAvisoListaCompletaEm, fuso);
    if (infoUltimo.dataLocal === infoAgora.dataLocal) {
      return { deveEnviar: false, motivo: "ja_enviado_hoje" };
    }
  }

  return { deveEnviar: true };
}

export type TipoAvisoPreAbertura =
  | "aquecimento_vespera"
  | "pre_abertura_hoje";

export type MarcoPreAbertura = "2h" | "1h";

export interface EntradaAvaliacaoPreAbertura {
  agora: Date;
  fuso: string;
  statusJogo: string;
  dataHoraAbertura: Date;
  ultimoAquecimentoEm: Date | null;
  ultimoPreAberturaEm: Date | null;
}

export interface ResultadoAvaliacaoPreAbertura {
  tipo: TipoAvisoPreAbertura | null;
  marcoPreAbertura?: MarcoPreAbertura;
  motivo?: string;
}

/**
 * Avalia se deve enviar o aquecimento na véspera da abertura (ex.: quinta)
 * ou a pré-animação no dia da abertura antes do horário configurado (ex.: sexta antes das 11h).
 */
export function avaliarAquecimentoOuPreAbertura(
  entrada: EntradaAvaliacaoPreAbertura,
): ResultadoAvaliacaoPreAbertura {
  const {
    agora,
    fuso,
    statusJogo,
    dataHoraAbertura,
    ultimoAquecimentoEm,
    ultimoPreAberturaEm,
  } = entrada;

  if (statusJogo !== "agendado") {
    return { tipo: null, motivo: "jogo_nao_agendado" };
  }

  if (agora.getTime() >= dataHoraAbertura.getTime()) {
    return { tipo: null, motivo: "apos_abertura" };
  }

  const infoAgora = obterChavePeriodoLocal(agora, fuso);
  if (infoAgora.horaLocal < 8 || infoAgora.horaLocal >= 21) {
    return { tipo: null, motivo: "fora_horario_permitido" };
  }

  const infoAbertura = obterChavePeriodoLocal(dataHoraAbertura, fuso);

  // Dia da abertura, antes da hora configurada -> marcos de 2h e 1h antes
  if (infoAgora.dataLocal === infoAbertura.dataLocal) {
    const umaHoraMs = 60 * 60 * 1000;
    const duasHorasMs = 2 * umaHoraMs;
    const msRestantes = dataHoraAbertura.getTime() - agora.getTime();

    if (msRestantes > duasHorasMs) {
      return { tipo: null, motivo: "aguardando_marco_2h" };
    }

    if (msRestantes <= umaHoraMs) {
      if (
        ultimoPreAberturaEm &&
        ultimoPreAberturaEm.getTime() < dataHoraAbertura.getTime() &&
        dataHoraAbertura.getTime() - ultimoPreAberturaEm.getTime() <= umaHoraMs
      ) {
        return { tipo: null, motivo: "pre_abertura_1h_ja_enviada" };
      }
      return { tipo: "pre_abertura_hoje", marcoPreAbertura: "1h" };
    }

    if (
      ultimoPreAberturaEm &&
      ultimoPreAberturaEm.getTime() < dataHoraAbertura.getTime() &&
      dataHoraAbertura.getTime() - ultimoPreAberturaEm.getTime() <= duasHorasMs
    ) {
      return { tipo: null, motivo: "pre_abertura_2h_ja_enviada" };
    }
    return { tipo: "pre_abertura_hoje", marcoPreAbertura: "2h" };
  }

  // Véspera da abertura (1 dia antes) -> aquecimento
  const vespera = new Date(dataHoraAbertura.getTime() - 24 * 60 * 60 * 1000);
  const infoVespera = obterChavePeriodoLocal(vespera, fuso);
  if (infoAgora.dataLocal === infoVespera.dataLocal) {
    if (ultimoAquecimentoEm) {
      const infoUltimo = obterChavePeriodoLocal(ultimoAquecimentoEm, fuso);
      if (infoUltimo.dataLocal === infoAgora.dataLocal) {
        return { tipo: null, motivo: "aquecimento_ja_enviado_hoje" };
      }
    }
    return { tipo: "aquecimento_vespera" };
  }

  return { tipo: null, motivo: "fora_janela_pre_abertura" };
}

export interface EntradaAvaliacaoLembretePagamento {
  agora: Date;
  statusJogo: string;
  dataHoraPrazoPagamento: Date;
  quantidadePendentes: number;
  ultimoLembretePagamentoEm: Date | null;
}

export interface ResultadoAvaliacaoLembretePagamento {
  deveEnviar: boolean;
  marco?: MarcoPreAbertura;
  motivo?: string;
}

/**
 * Avalia se deve disparar a cobrança de titulares pendentes ("caloteiros")
 * nos marcos de 2h e 1h antes do prazo limite de pagamento.
 */
export function avaliarLembretePagamento(
  entrada: EntradaAvaliacaoLembretePagamento,
): ResultadoAvaliacaoLembretePagamento {
  const {
    agora,
    statusJogo,
    dataHoraPrazoPagamento,
    quantidadePendentes,
    ultimoLembretePagamentoEm,
  } = entrada;

  if (statusJogo !== "aberto" && statusJogo !== "fechado") {
    return { deveEnviar: false, motivo: "jogo_inativo" };
  }

  if (quantidadePendentes <= 0) {
    return { deveEnviar: false, motivo: "sem_pendentes" };
  }

  const prazoMs = dataHoraPrazoPagamento.getTime();
  const msRestantes = prazoMs - agora.getTime();

  if (msRestantes <= 0) {
    return { deveEnviar: false, motivo: "apos_prazo_pagamento" };
  }

  const umaHoraMs = 60 * 60 * 1000;
  const duasHorasMs = 2 * umaHoraMs;

  if (msRestantes > duasHorasMs) {
    return { deveEnviar: false, motivo: "aguardando_marco_2h" };
  }

  if (msRestantes <= umaHoraMs) {
    if (
      ultimoLembretePagamentoEm &&
      ultimoLembretePagamentoEm.getTime() < prazoMs &&
      prazoMs - ultimoLembretePagamentoEm.getTime() <= umaHoraMs
    ) {
      return { deveEnviar: false, motivo: "lembrete_1h_ja_enviado" };
    }
    return { deveEnviar: true, marco: "1h" };
  }

  if (
    ultimoLembretePagamentoEm &&
    ultimoLembretePagamentoEm.getTime() < prazoMs &&
    prazoMs - ultimoLembretePagamentoEm.getTime() <= duasHorasMs
  ) {
    return { deveEnviar: false, motivo: "lembrete_2h_ja_enviado" };
  }

  return { deveEnviar: true, marco: "2h" };
}
