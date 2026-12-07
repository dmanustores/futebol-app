import { z } from "zod";

export const perfilRankingSchema = z
  .object({
    grupoId: z.string().uuid("Grupo inválido."),
    mostrarNoRanking: z.boolean().optional(),
    numeroCamisa: z
      .union([
        z.number().int().min(1, "Camisa entre 1 e 99.").max(99, "Camisa entre 1 e 99."),
        z.null(),
      ])
      .optional(),
  })
  .refine(
    (d) => d.mostrarNoRanking !== undefined || d.numeroCamisa !== undefined,
    { message: "Informe ao menos uma preferência para atualizar." },
  );
