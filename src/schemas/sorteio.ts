import { z } from "zod";

export const criarRascunhoSorteioSchema = z.object({
  permitirIncompleto: z.boolean().optional().default(false),
  copiarDeSorteioId: z.string().uuid("Sorteio de origem inválido.").optional(),
});

export const moverAlocacaoSchema = z.object({
  inscricaoId: z.string().uuid("Inscrição inválida."),
  time: z.enum(["A", "B", "C"]).nullable(),
  papel: z.enum(["goleiro", "linha"]).optional(),
});

export const definirGoleirosSchema = z.object({
  goleirosInscricaoIds: z
    .array(z.string().uuid("Inscrição inválida."))
    .max(3, "No máximo 3 goleiros podem ser definidos."),
});

export const confirmarSorteioSchema = z.object({
  justificativaRepeticao: z
    .string()
    .trim()
    .max(400, "Justificativa muito longa.")
    .optional(),
});
