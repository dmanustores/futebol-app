export interface PartesDataFuso {
  ano: number;
  mes: number; // 1..12
  dia: number; // 1..31
  diaSemana: number; // 0 (Dom) .. 6 (Sab)
  hora: number; // 0..23
  minuto: number; // 0..59
}

const MAPA_DIA_SEMANA: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

/** Extrai ano, mês, dia, dia da semana, hora e minuto no fuso informado. */
export function obterPartesNoFuso(
  data: Date,
  fuso = "America/Sao_Paulo",
): PartesDataFuso {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: fuso,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const partes = fmt.formatToParts(data);
  const map: Record<string, string> = {};
  for (const p of partes) {
    map[p.type] = p.value;
  }

  const horaBruta = Number(map.hour);
  return {
    ano: Number(map.year),
    mes: Number(map.month),
    dia: Number(map.day),
    diaSemana: MAPA_DIA_SEMANA[map.weekday] ?? 0,
    hora: horaBruta === 24 ? 0 : horaBruta,
    minuto: Number(map.minute),
  };
}

/**
 * Converte uma data/hora local em um fuso IANA (ex.: America/Sao_Paulo)
 * para um objeto Date em UTC exato.
 */
export function criarDataNoFuso(
  ano: number,
  mes: number,
  dia: number,
  hora: number,
  minuto: number,
  fuso = "America/Sao_Paulo",
): Date {
  // Começa com o chute UTC e ajusta pela diferença do fuso (2 iterações cobrem horário de verão).
  let chute = Date.UTC(ano, mes - 1, dia, hora, minuto, 0, 0);
  const alvo = chute;

  for (let i = 0; i < 2; i++) {
    const p = obterPartesNoFuso(new Date(chute), fuso);
    const interpretado = Date.UTC(p.ano, p.mes - 1, p.dia, p.hora, p.minuto, 0, 0);
    const diff = alvo - interpretado;
    if (diff === 0) break;
    chute += diff;
  }

  return new Date(chute);
}

/** Soma `dias` a uma data civil (ano/mes/dia) sem problemas de fuso. */
export function somarDiasCivis(
  ano: number,
  mes: number,
  dia: number,
  dias: number,
): { ano: number; mes: number; dia: number } {
  const d = new Date(Date.UTC(ano, mes - 1, dia + dias));
  return {
    ano: d.getUTCFullYear(),
    mes: d.getUTCMonth() + 1,
    dia: d.getUTCDate(),
  };
}

export function parseHoraMinuto(
  valor: string | undefined | null,
  padraoHora: number,
  padraoMinuto: number,
): { hora: number; minuto: number } {
  if (!valor || !/^([01]\d|2[0-3]):[0-5]\d$/.test(valor.trim())) {
    return { hora: padraoHora, minuto: padraoMinuto };
  }
  const [h, m] = valor.trim().split(":").map(Number);
  return { hora: h, minuto: m };
}

export function formatarDataHoraFuso(
  iso: string,
  fuso = "America/Sao_Paulo",
): string {
  const data = new Date(iso);
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: fuso,
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(data);
}

export function formatarDataHoraCurtaFuso(
  iso: string,
  fuso = "America/Sao_Paulo",
): string {
  const data = new Date(iso);
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: fuso,
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(data);
}

export function formatarHoraFuso(
  iso: string,
  fuso = "America/Sao_Paulo",
): string {
  const data = new Date(iso);
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: fuso,
    hour: "2-digit",
    minute: "2-digit",
  }).format(data);
}

/** Verifica se duas datas caem no mesmo dia civil no fuso informado. */
export function ehMesmoDiaNoFuso(
  dataA: Date,
  dataB: Date,
  fuso = "America/Sao_Paulo",
): boolean {
  const a = obterPartesNoFuso(dataA, fuso);
  const b = obterPartesNoFuso(dataB, fuso);
  return a.ano === b.ano && a.mes === b.mes && a.dia === b.dia;
}
