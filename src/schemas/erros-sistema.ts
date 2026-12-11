import { z } from "zod";
import { sanitizarRotaFeedback } from "./feedback.ts";

export const ORIGENS_ERRO_SISTEMA = [
  "api_500",
  "react_render",
  "client_js",
  "client_fetch",
  "feedback_usuario",
  "pagamento_pix",
] as const;
export type OrigemErroSistema = (typeof ORIGENS_ERRO_SISTEMA)[number];

export const NIVEIS_ERRO_SISTEMA = ["erro", "fatal"] as const;
export type NivelErroSistema = (typeof NIVEIS_ERRO_SISTEMA)[number];

export const STATUS_ERRO_SISTEMA = [
  "novo",
  "em_analise",
  "resolvido",
  "ignorado",
] as const;
export type StatusErroSistema = (typeof STATUS_ERRO_SISTEMA)[number];

const REGEX_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REGEX_UUID_GLOBAL =
  /[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi;
const REGEX_VIEWPORT = /^\d{2,5}x\d{2,5}$/;
const REGEX_METODO_HTTP = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/i;

function sanitizarUuidOpcional(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const limpo = valor.trim();
  return REGEX_UUID.test(limpo) ? limpo : null;
}

function sanitizarViewport(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const limpo = valor.trim();
  return REGEX_VIEWPORT.test(limpo) ? limpo : null;
}

function sanitizarRotasRecentes(valor: unknown): string[] {
  if (!Array.isArray(valor)) return [];
  const resultado: string[] = [];
  for (const item of valor) {
    const rota = sanitizarRotaFeedback(item);
    if (rota && !resultado.includes(rota)) {
      resultado.push(rota);
      if (resultado.length >= 5) break;
    }
  }
  return resultado;
}

/**
 * Mascara tokens, chaves e parâmetros sensíveis antes de gravar mensagens ou stack traces.
 */
export function sanitizarTextoTecnico(
  valor: unknown,
  maxLen = 4000,
): string | null {
  if (typeof valor !== "string") return null;
  const limpo = valor
    .trim()
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [OCULTO]")
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[JWT_OCULTO]")
    .replace(/sb_(secret|publishable)_[A-Za-z0-9_-]+/gi, "[CHAVE_OCULTA]")
    .replace(/([?&](?:token|senha|password|secret|key|code)=)[^&\s]+/gi, "$1[OCULTO]");

  if (!limpo) return null;
  return limpo.slice(0, maxLen);
}

/**
 * Normaliza caminhos de tela/API removendo querystring e substituindo UUIDs por `:id`
 * para agrupar erros equivalentes na mesma linha do radar.
 */
export function normalizarRotaParaAssinatura(rota: string | null): string {
  if (!rota) return "";
  const semQuery = rota.split("?")[0]?.split("#")[0]?.trim() ?? "";
  return semQuery.replace(REGEX_UUID_GLOBAL, ":id").slice(0, 180);
}

export function normalizarMensagemParaAssinatura(mensagem: string): string {
  return mensagem
    .trim()
    .replace(REGEX_UUID_GLOBAL, ":id")
    .replace(/\b\d{4,}\b/g, ":n")
    .replace(/\s+/g, " ")
    .slice(0, 240);
}

export const criarErroClientSchema = z.object({
  origem: z.enum(["react_render", "client_js", "client_fetch"]),
  nivel: z.enum(NIVEIS_ERRO_SISTEMA).optional().default("erro"),
  codigo: z
    .unknown()
    .optional()
    .transform((v) => sanitizarTextoTecnico(v, 120)),
  mensagem: z
    .string({ message: "Mensagem de erro obrigatória." })
    .trim()
    .min(1, "Mensagem de erro obrigatória.")
    .max(1000, "Mensagem muito longa.")
    .transform((v) => sanitizarTextoTecnico(v, 1000) ?? "erro_cliente"),
  detalhe_tecnico: z
    .unknown()
    .optional()
    .transform((v) => sanitizarTextoTecnico(v, 4000)),
  rota: z
    .unknown()
    .optional()
    .transform((v) => sanitizarRotaFeedback(v)),
  rotas_recentes: z
    .unknown()
    .optional()
    .transform((v) => sanitizarRotasRecentes(v)),
  metodo_http: z
    .unknown()
    .optional()
    .transform((v) =>
      typeof v === "string" && REGEX_METODO_HTTP.test(v.trim())
        ? v.trim().toUpperCase()
        : null,
    ),
  grupo_id: z
    .unknown()
    .optional()
    .transform((v) => sanitizarUuidOpcional(v)),
  viewport: z
    .unknown()
    .optional()
    .transform((v) => sanitizarViewport(v)),
  pwa: z
    .unknown()
    .optional()
    .transform((v) => (typeof v === "boolean" ? v : null)),
});

export const atualizarErroSistemaSchema = z
  .object({
    status: z
      .enum(STATUS_ERRO_SISTEMA, { message: "Status inválido." })
      .optional(),
    nota_interna: z
      .string()
      .trim()
      .max(1000, "A nota interna pode ter no máximo 1000 caracteres.")
      .nullable()
      .optional(),
  })
  .refine(
    (dados) => dados.status !== undefined || dados.nota_interna !== undefined,
    { message: "Informe o status ou a nota interna para atualizar." },
  );

export const listarErrosSistemaQuerySchema = z.object({
  status: z.enum(STATUS_ERRO_SISTEMA).optional(),
  origem: z.enum(ORIGENS_ERRO_SISTEMA).optional(),
});
