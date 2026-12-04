/**
 * Regras puras para decidir quando o bot deve enviar o lembrete automático
 * de vagas abertas no grupo do WhatsApp.
 *
 * Regras:
 * 1. Lista aberta, antes da hora marcada do jogo, e ainda faltando titulares.
 * 2. Passaram-se pelo menos 2 horas desde a abertura da lista.
 * 3. Está há pelo menos 3 horas sem nenhuma nova inscrição.
 * 4. Dispara no máximo 2x por dia (1x de manhã 08:00–12:59, 1x à tarde 13:00–18:59),
 *    sempre antes da hora marcada do jogo.
 */

export type PeriodoDiaLembrete = "manha" | "tarde";

export const MIN_APOS_ABERTURA_MS = 2 * 60 * 60 * 1000; // 2h
export const MIN_SEM_MOVIMENTACAO_MS = 3 * 60 * 60 * 1000; // 3h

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
}

export interface ResultadoAvaliacaoLembreteVagas {
  deveEnviar: boolean;
  periodo: PeriodoDiaLembrete | null;
  vagasRestantes: number;
  motivo?: string;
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
  } = entrada;

  const vagasRestantes = Math.max(0, maxTitulares - titularesAtivos);

  if (statusJogo !== "aberto") {
    return { deveEnviar: false, periodo: null, vagasRestantes, motivo: "jogo_nao_aberto" };
  }

  if (vagasRestantes <= 0) {
    return { deveEnviar: false, periodo: null, vagasRestantes: 0, motivo: "lista_completa" };
  }

  // Nunca envia depois ou na hora marcada do jogo
  if (agora.getTime() >= dataHoraJogo.getTime()) {
    return { deveEnviar: false, periodo: null, vagasRestantes, motivo: "apos_hora_jogo" };
  }

  // Verifica janela permitida (manhã 08h-12h59 ou tarde 13h-18h59)
  const infoAgora = obterChavePeriodoLocal(agora, fuso);
  if (!infoAgora.periodo) {
    return { deveEnviar: false, periodo: null, vagasRestantes, motivo: "fora_horario_permitido" };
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

  // 2. Pelo menos 3 horas sem nenhuma nova inscrição (ou desde a abertura, se 0 inscritos)
  const referenciaMovimentacao = ultimaInscricaoEm ?? abertoEm;
  if (agora.getTime() - referenciaMovimentacao.getTime() < MIN_SEM_MOVIMENTACAO_MS) {
    return {
      deveEnviar: false,
      periodo: infoAgora.periodo,
      vagasRestantes,
      motivo: "movimentacao_recente",
    };
  }

  // 3. No máximo 1 envio por período (manhã / tarde) no mesmo dia local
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
