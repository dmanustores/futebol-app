import { z } from "zod";

export const DIAS_SEMANA = [
  { valor: 0, label: "Domingo" },
  { valor: 1, label: "Segunda-feira" },
  { valor: 2, label: "Terça-feira" },
  { valor: 3, label: "Quarta-feira" },
  { valor: 4, label: "Quinta-feira" },
  { valor: 5, label: "Sexta-feira" },
  { valor: 6, label: "Sábado" },
] as const;

export interface GrupoConfigDados {
  chave_pix: string;
  dia_jogo: number | null;
  hora_jogo: string;
  local_nome: string;
  local_url: string;
  local_lat: number | null;
  local_lng: number | null;
}

export function gerarUrlGoogleMaps(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

const stringOpcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo de ${max} caracteres.`)
    .optional()
    .transform((v) => v ?? "");

const horaJogoSchema = z
  .string()
  .trim()
  .optional()
  .transform((v) => v ?? "")
  .refine((v) => v === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(v), {
    message: "Informe a hora do jogo no formato HH:MM (ex.: 19:00).",
  });

const localUrlSchema = z
  .string()
  .trim()
  .max(500, "Link de localização muito longo.")
  .optional()
  .transform((v) => v ?? "")
  .refine(
    (v) => {
      if (!v) return true;
      try {
        const parsed = new URL(v);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
      } catch {
        return false;
      }
    },
    {
      message:
        "Informe uma URL válida começando com http:// ou https:// (ex.: link do Google Maps).",
    },
  );

const diaJogoSchema = z
  .union([z.number().int().min(0).max(6), z.null(), z.literal("")])
  .optional()
  .transform((v) => (typeof v === "number" ? v : null));

const coordenadaSchema = (min: number, max: number) =>
  z
    .union([z.number().min(min).max(max), z.null()])
    .optional()
    .transform((v) => (typeof v === "number" && Number.isFinite(v) ? v : null));

export const camposConfigGrupoSchema = z.object({
  chave_pix: stringOpcional(140),
  dia_jogo: diaJogoSchema,
  hora_jogo: horaJogoSchema,
  local_nome: stringOpcional(160),
  local_url: localUrlSchema,
  local_lat: coordenadaSchema(-90, 90),
  local_lng: coordenadaSchema(-180, 180),
});

export const criarGrupoComConfigSchema = camposConfigGrupoSchema.extend({
  nome: z.string().trim().min(2, "Informe o nome do grupo.").max(100),
  fuso: z.string().trim().min(1).default("America/Sao_Paulo"),
});

export const atualizarGrupoConfigSchema = camposConfigGrupoSchema.extend({
  nome: z
    .string()
    .trim()
    .min(2, "O nome do grupo deve ter pelo menos 2 caracteres.")
    .max(100, "O nome do grupo deve ter no máximo 100 caracteres."),
});

export function extrairConfigGrupo(raw: unknown): GrupoConfigDados {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  const dia =
    typeof obj.dia_jogo === "number" &&
    Number.isInteger(obj.dia_jogo) &&
    obj.dia_jogo >= 0 &&
    obj.dia_jogo <= 6
      ? obj.dia_jogo
      : null;

  const lat =
    typeof obj.local_lat === "number" &&
    Number.isFinite(obj.local_lat) &&
    obj.local_lat >= -90 &&
    obj.local_lat <= 90
      ? obj.local_lat
      : null;

  const lng =
    typeof obj.local_lng === "number" &&
    Number.isFinite(obj.local_lng) &&
    obj.local_lng >= -180 &&
    obj.local_lng <= 180
      ? obj.local_lng
      : null;

  return {
    chave_pix: typeof obj.chave_pix === "string" ? obj.chave_pix : "",
    dia_jogo: dia,
    hora_jogo: typeof obj.hora_jogo === "string" ? obj.hora_jogo : "",
    local_nome: typeof obj.local_nome === "string" ? obj.local_nome : "",
    local_url: typeof obj.local_url === "string" ? obj.local_url : "",
    local_lat: lat,
    local_lng: lng,
  };
}

export function formatarDiaSemana(dia: number | null): string | null {
  if (dia === null) return null;
  return DIAS_SEMANA.find((d) => d.valor === dia)?.label ?? null;
}
