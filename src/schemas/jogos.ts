import { z } from "zod";

export const criarInscricaoSchema = z.object({
  forma_pagamento: z.enum(["pix", "dinheiro", "cartao"], {
    message: "Escolha Pix, Dinheiro ou Cartão.",
  }),
  membroId: z.string().uuid("Membro inválido.").optional(),
  optar_avulso: z.boolean().optional().default(false),
});
