/**
 * Regras puras para decidir quando o bot deve enviar o lembrete automático
 * de vagas abertas no grupo do WhatsApp.
 *
 * Regras padrão:
 * 1. Lista aberta, antes da hora marcada do jogo, e ainda faltando titulares.
 * 2. Passaram-se pelo menos 2 horas desde a abertura da lista.
 * 3. Está há pelo menos `horas_sem_inscricao` (padrão 3h) sem nenhuma nova inscrição.
 * 4. Dispara no máximo 1x por período habilitado no mesmo dia
 *    (manhã 08:00–12:59, tarde 13:00–18:59, início da noite 19:00–20:59),
 *    sempre antes da hora marcada do jogo.
 */

export type PeriodoDiaLembrete = "manha" | "tarde" | "noite";

export const HORAS_SEM_INSCRICAO_LEMBRETE_OPCOES = [2, 3, 4, 6] as const;
export type HorasSemInscricaoLembrete =
  (typeof HORAS_SEM_INSCRICAO_LEMBRETE_OPCOES)[number];

export interface LembreteVagasConfig {
  horas_sem_inscricao: HorasSemInscricaoLembrete;
  enviar_manha: boolean;
  enviar_tarde: boolean;
  enviar_noite: boolean;
}

export const LEMBRETE_VAGAS_CONFIG_PADRAO: LembreteVagasConfig = {
  horas_sem_inscricao: 3,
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

  return {
    horas_sem_inscricao: horas,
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

  // 3. No máximo 1 envio por período (manhã / tarde / início da noite) no mesmo dia local
  if (ultimoLembreteEnviadoEm) {
    const infoUltimo = obterChavePeriodoLocal(ultimoLembreteEnviadoEm, fuso);
    if (
      infoUltimo.dataLocal === infoAgora.dataLocal &&
      infoUltimo.periodo === infoAgora.periodo
    ) {
      return {
        deveEnviar: false,
        periodo: infoAgora.periodo,
        vagasRestantes,
        motivo: "ja_enviado_neste_periodo",
      };
    }
  }

  return {
    deveEnviar: true,
    periodo: infoAgora.periodo,
    vagasRestantes,
  };
}
