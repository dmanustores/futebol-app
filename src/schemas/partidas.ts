import { z } from "zod";

export const iniciarPartidaSchema = z
  .object({
    time_casa: z.enum(["A", "B", "C", "D"]),
    time_visitante: z.enum(["A", "B", "C", "D"]),
    time_defensor: z.enum(["A", "B", "C", "D"]).nullable().optional(),
    goleiro_casa_inscricao_id: z.string().uuid().nullable().optional(),
    goleiro_visitante_inscricao_id: z.string().uuid().nullable().optional(),
    ranking_modo: z
      .enum(["normal", "anulado", "apenas_presenca"])
      .optional(),
  })
  .refine((v) => v.time_casa !== v.time_visitante, {
    message: "Escolha dois times diferentes.",
  });

export const atualizarPartidaSchema = z.object({
  acao: z.enum(["pausar", "retomar", "encerrar", "cancelar", "inverter_goleiros"]),
  quemSaiManual: z.enum(["A", "B", "C", "D"]).nullable().optional(),
});

export const substituirJogadorPartidaSchema = z
  .object({
    time: z.enum(["A", "B", "C", "D", "FIXO"]),
    inscricao_sair_id: z.string().uuid(),
    modo_entrada: z.enum(["membro", "convidado"]),
    membro_entrar_id: z.string().uuid().optional(),
    convidado_nome: z.string().trim().min(2, "Digite o nome do convidado.").max(40).optional(),
  })
  .refine(
    (v) =>
      (v.modo_entrada === "membro" && Boolean(v.membro_entrar_id)) ||
      (v.modo_entrada === "convidado" && Boolean(v.convidado_nome?.trim())),
    { message: "Informe o membro ou o nome do convidado." },
  );

export const criarEventoPartidaSchema = z.object({
  tipo: z.enum(["gol", "gol_contra"]).default("gol"),
  time_beneficiado: z.enum(["A", "B", "C", "D"]),
  autor_inscricao_id: z.string().uuid().nullable().optional(),
  assistencia_inscricao_id: z.string().uuid().nullable().optional(),
  segundo_partida: z.number().int().min(0).max(7200).optional(),
  idempotency_key: z.string().trim().min(1).max(120).optional(),
});

const hexSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida (use formato hexadecimal #RRGGBB).")
  .transform((v) => v.toLowerCase());

export const criarColeteSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(2, "Informe o nome da cor (mín. 2 caracteres).")
    .max(30, "Nome muito longo (máx. 30 caracteres)."),
  cor_hex: hexSchema,
  ativo: z.boolean().optional().default(true),
});

export const atualizarColeteSchema = z.object({
  id: z.string().trim().min(1, "ID da cor obrigatório."),
  nome: z
    .string()
    .trim()
    .min(2, "Informe o nome da cor (mín. 2 caracteres).")
    .max(30, "Nome muito longo (máx. 30 caracteres)."),
  cor_hex: hexSchema,
  ativo: z.boolean(),
});

export const excluirColeteSchema = z.object({
  id: z.string().trim().min(1, "ID da cor obrigatório."),
});

const timeAtribuicaoSchema = z
  .object({
    nome: z.string().trim().min(1).max(30),
    cor_hex: hexSchema,
  })
  .nullable()
  .optional();

export const atualizarNomesTimesJogoSchema = z.object({
  A: timeAtribuicaoSchema,
  B: timeAtribuicaoSchema,
  C: timeAtribuicaoSchema,
  D: timeAtribuicaoSchema,
});
