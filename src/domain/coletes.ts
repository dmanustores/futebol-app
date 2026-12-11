import type { TimeLetra } from "@/src/domain/partidas";

export interface CorColete {
  id: string;
  nome: string;
  cor_hex: string;
  ativo: boolean;
}

export interface TimeColeteAtribuido {
  nome: string;
  cor_hex: string;
}

export type NomesTimesJogo = Partial<Record<TimeLetra, TimeColeteAtribuido>>;

export const CORES_COLETES_PADRAO: CorColete[] = [
  { id: "amarelo", nome: "Amarelo", cor_hex: "#eab308", ativo: true },
  { id: "vermelho", nome: "Vermelho", cor_hex: "#dc2626", ativo: true },
  { id: "preto", nome: "Preto", cor_hex: "#18181b", ativo: true },
  { id: "azul", nome: "Azul", cor_hex: "#2563eb", ativo: true },
  { id: "laranja", nome: "Laranja", cor_hex: "#ea580c", ativo: true },
  { id: "verde", nome: "Verde", cor_hex: "#16a34a", ativo: true },
];

export const COR_HEX_FALLBACK_TIME: Record<TimeLetra, string> = {
  A: "#94a3b8",
  B: "#94a3b8",
  C: "#94a3b8",
  D: "#94a3b8",
};

const REGEX_HEX = /^#[0-9a-fA-F]{6}$/;

export function normalizarNomeColete(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

export function extrairCoresColetes(configRaw: unknown): CorColete[] {
  const obj =
    configRaw && typeof configRaw === "object" && !Array.isArray(configRaw)
      ? (configRaw as Record<string, unknown>)
      : {};

  if (!Array.isArray(obj.coletes_cores)) {
    return CORES_COLETES_PADRAO.map((c) => ({ ...c }));
  }

  const validas: CorColete[] = [];
  const idsVistos = new Set<string>();

  for (const item of obj.coletes_cores) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const reg = item as Record<string, unknown>;
    const id = typeof reg.id === "string" ? reg.id.trim() : "";
    const nome = typeof reg.nome === "string" ? reg.nome.trim() : "";
    const corHex =
      typeof reg.cor_hex === "string" && REGEX_HEX.test(reg.cor_hex.trim())
        ? reg.cor_hex.trim().toLowerCase()
        : "#2563eb";
    const ativo = typeof reg.ativo === "boolean" ? reg.ativo : true;

    if (!id || !nome || idsVistos.has(id)) continue;
    idsVistos.add(id);
    validas.push({ id, nome, cor_hex: corHex, ativo });
  }

  return validas;
}

export function extrairNomesTimesJogo(raw: unknown): NomesTimesJogo {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }
  const obj = raw as Record<string, unknown>;
  const resultado: NomesTimesJogo = {};

  for (const letra of ["A", "B", "C", "D"] as const) {
    const item = obj[letra];
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const reg = item as Record<string, unknown>;
    const nome = typeof reg.nome === "string" ? reg.nome.trim() : "";
    const corHex =
      typeof reg.cor_hex === "string" && REGEX_HEX.test(reg.cor_hex.trim())
        ? reg.cor_hex.trim().toLowerCase()
        : COR_HEX_FALLBACK_TIME[letra];
    if (nome) {
      resultado[letra] = { nome, cor_hex: corHex };
    }
  }

  return resultado;
}

/** Retorna "Time Azul" (ou "Time A" se não houver colete selecionado). */
export function obterNomeTime(
  letra: TimeLetra,
  nomesTimes?: NomesTimesJogo | null,
): string {
  const custom = nomesTimes?.[letra]?.nome?.trim();
  if (!custom) return `Time ${letra}`;
  if (/^time\s+/i.test(custom)) return custom;
  return `Time ${custom}`;
}

/** Retorna "Azul" (ou "Time A" se não houver colete selecionado). */
export function obterNomeCurtoTime(
  letra: TimeLetra,
  nomesTimes?: NomesTimesJogo | null,
): string {
  const custom = nomesTimes?.[letra]?.nome?.trim();
  if (!custom) return `Time ${letra}`;
  return custom;
}

/** Retorna se a cor hex é clara (precisa de texto escuro para contraste). */
export function corHexEhClara(hex: string): boolean {
  const limpo = hex.replace("#", "");
  if (limpo.length !== 6) return false;
  const r = parseInt(limpo.slice(0, 2), 16);
  const g = parseInt(limpo.slice(2, 4), 16);
  const b = parseInt(limpo.slice(4, 6), 16);
  // Luminância relativa aproximada (YIQ)
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 165;
}

export function obterEstiloCorTime(
  letra: TimeLetra,
  nomesTimes?: NomesTimesJogo | null,
): {
  backgroundColor: string;
  color: string;
  borderColor: string;
} {
  const hex = nomesTimes?.[letra]?.cor_hex ?? COR_HEX_FALLBACK_TIME[letra];
  const clara = corHexEhClara(hex);
  return {
    backgroundColor: hex,
    color: clara ? "#1a1a2e" : "#ffffff",
    borderColor: clara ? "rgba(26, 26, 46, 0.18)" : "transparent",
  };
}
