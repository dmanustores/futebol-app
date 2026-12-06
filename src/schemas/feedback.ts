import { z } from "zod";

export const TIPOS_FEEDBACK = ["bug", "sugestao", "duvida"] as const;
export type TipoFeedback = (typeof TIPOS_FEEDBACK)[number];

export const STATUS_FEEDBACK = ["novo", "em_analise", "resolvido"] as const;
export type StatusFeedback = (typeof STATUS_FEEDBACK)[number];

export const LIMITE_ENVIOS_POR_HORA = 3;

const REGEX_ROTA_SEGURA = /^\/[a-zA-Z0-9/_-]{0,119}$/;
const REGEX_VIEWPORT = /^\d{2,5}x\d{2,5}$/;
const REGEX_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function sanitizarRotaFeedback(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const limpa = valor.trim();
  if (!REGEX_ROTA_SEGURA.test(limpa)) return null;
  return limpa;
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

export const criarFeedbackSchema = z.object({
  tipo: z.enum(TIPOS_FEEDBACK, {
    message: "Escolha o tipo do relato: Erro, Sugestão ou Dúvida.",
  }),
  mensagem: z
    .string({ message: "Escreva sua mensagem." })
    .trim()
    .min(5, "Escreva pelo menos 5 caracteres.")
    .max(1000, "A mensagem pode ter no máximo 1000 caracteres."),
  // Campos de contexto: se inválidos, são descartados para nunca perder o relato
  grupo_id: z
    .unknown()
    .optional()
    .transform((v) => sanitizarUuidOpcional(v)),
  rota: z
    .unknown()
    .optional()
    .transform((v) => sanitizarRotaFeedback(v)),
  rotas_recentes: z
    .unknown()
    .optional()
    .transform((v) => sanitizarRotasRecentes(v)),
  viewport: z
    .unknown()
    .optional()
    .transform((v) => sanitizarViewport(v)),
  pwa: z
    .unknown()
    .optional()
    .transform((v) => (typeof v === "boolean" ? v : null)),
});

export type CriarFeedbackInput = z.infer<typeof criarFeedbackSchema>;

export const atualizarFeedbackSchema = z
  .object({
    status: z
      .enum(STATUS_FEEDBACK, {
        message: "Status inválido.",
      })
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

export const listarFeedbacksQuerySchema = z.object({
  status: z.enum(STATUS_FEEDBACK).optional(),
  tipo: z.enum(TIPOS_FEEDBACK).optional(),
});
