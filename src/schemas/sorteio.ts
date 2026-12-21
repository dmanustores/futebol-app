import { z } from "zod";

export const sortearAutomaticoSchema = z.object({
  permitirIncompleto: z.boolean().optional().default(false),
  goleirosFixos: z.boolean().optional(),
  excluirInscricaoIds: z
    .array(z.string().uuid("Inscrição inválida."))
    .max(40)
    .optional(),
});

export const criarRascunhoSorteioSchema = z.object({
  permitirIncompleto: z.boolean().optional().default(false),
  goleirosFixos: z.boolean().optional(),
  copiarDeSorteioId: z.string().uuid("Sorteio de origem inválido.").optional(),
  excluirInscricaoIds: z
    .array(z.string().uuid("Inscrição inválida."))
    .max(40)
    .optional(),
});

export const moverAlocacaoSchema = z.object({
  inscricaoId: z.string().uuid("Inscrição inválida."),
  time: z.enum(["A", "B", "C", "D", "FIXO"]).nullable(),
  papel: z.enum(["goleiro", "linha"]).optional(),
});

export const trocarAlocacaoSchema = z
  .object({
    acao: z.literal("trocar"),
    inscricaoIdA: z.string().uuid("Jogador de origem inválido."),
    inscricaoIdB: z.string().uuid("Jogador de destino inválido."),
  })
  .refine((d) => d.inscricaoIdA !== d.inscricaoIdB, {
    message: "Escolha um jogador diferente para trocar.",
  });

export const alocacaoPatchSchema = z.union([
  trocarAlocacaoSchema,
  moverAlocacaoSchema,
]);

export const definirGoleirosSchema = z.object({
  goleirosInscricaoIds: z
    .array(z.string().uuid("Inscrição inválida."))
    .max(4, "No máximo 4 goleiros podem ser definidos."),
});

export const confirmarSorteioSchema = z.object({
  justificativaRepeticao: z
    .string()
    .trim()
    .max(400, "Justificativa muito longa.")
    .optional(),
});
