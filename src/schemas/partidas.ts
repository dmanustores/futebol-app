import { z } from "zod";

export const iniciarPartidaSchema = z
  .object({
    time_casa: z.enum(["A", "B", "C"]),
    time_visitante: z.enum(["A", "B", "C"]),
    time_defensor: z.enum(["A", "B", "C"]).nullable().optional(),
  })
  .refine((v) => v.time_casa !== v.time_visitante, {
    message: "Escolha dois times diferentes.",
  });

export const atualizarPartidaSchema = z.object({
  acao: z.enum(["pausar", "retomar", "encerrar"]),
  quemSaiManual: z.enum(["A", "B", "C"]).nullable().optional(),
});

export const criarEventoPartidaSchema = z.object({
  tipo: z.enum(["gol", "gol_contra"]).default("gol"),
  time_beneficiado: z.enum(["A", "B", "C"]),
  autor_inscricao_id: z.string().uuid().nullable().optional(),
  assistencia_inscricao_id: z.string().uuid().nullable().optional(),
  segundo_partida: z.number().int().min(0).max(7200).optional(),
});
