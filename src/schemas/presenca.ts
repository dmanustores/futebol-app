import { z } from "zod";

export const marcarPresencaSchema = z.object({
  presenca: z.enum(["presente", "falta"], {
    message: "Informe 'presente' ou 'falta'.",
  }),
});

export const criarAdvertenciaSchema = z.object({
  motivo: z
    .string()
    .trim()
    .min(3, "Informe o motivo da advertência.")
    .max(300, "Motivo muito longo."),
  jogoId: z.string().uuid("Jogo inválido.").optional(),
});
