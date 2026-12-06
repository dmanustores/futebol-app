import { z } from "zod";
import { normalizarTelefone } from "@/src/lib/telefone";

const telefoneSchema = z
  .string()
  .trim()
  .transform(normalizarTelefone)
  .refine((v) => v.length >= 10 && v.length <= 13, {
    message: "Informe um telefone (WhatsApp) válido com DDD.",
  });

export const atualizarEstrelasSchema = z.object({
  estrelas: z
    .number()
    .int("As estrelas devem ser um número inteiro.")
    .min(1, "Mínimo de 1 estrela.")
    .max(5, "Máximo de 5 estrelas.")
    .nullable(),
});

export const atualizarPapeisSchema = z
  .object({
    papel_adm: z.boolean().optional(),
    papel_fiscal: z.boolean().optional(),
  })
  .refine(
    (v) => v.papel_adm !== undefined || v.papel_fiscal !== undefined,
    { message: "Informe ao menos um papel para atualizar." },
  )
  .refine(
    (v) => !(v.papel_adm === true && v.papel_fiscal === true),
    { message: "Um membro não pode ser ADM e Fiscal ao mesmo tempo." },
  );

export const atualizarPosicaoSchema = z.object({
  grupoId: z.string().uuid("Grupo inválido."),
  posicao: z.enum(["linha", "goleiro"], {
    message: "Escolha Linha ou Goleiro.",
  }),
});

export const atualizarApelidoSchema = z.object({
  grupoId: z.string().uuid("Grupo inválido."),
  apelido: z
    .string()
    .trim()
    .min(2, "O apelido deve ter pelo menos 2 caracteres.")
    .max(60, "O apelido pode ter no máximo 60 caracteres."),
});

export const atualizarNomeUsuarioSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(2, "O nome deve ter pelo menos 2 caracteres.")
    .max(120, "O nome pode ter no máximo 120 caracteres."),
});

export const atualizarDadosMembroSchema = z
  .object({
    nome: z
      .string()
      .trim()
      .min(2, "O nome deve ter pelo menos 2 caracteres.")
      .max(120, "O nome pode ter no máximo 120 caracteres.")
      .optional(),
    apelido: z
      .string()
      .trim()
      .min(2, "O apelido deve ter pelo menos 2 caracteres.")
      .max(60, "O apelido pode ter no máximo 60 caracteres.")
      .optional(),
    telefone: telefoneSchema.optional(),
    posicao: z
      .enum(["linha", "goleiro"], {
        message: "Escolha Linha ou Goleiro.",
      })
      .optional(),
  })
  .refine(
    (v) =>
      v.nome !== undefined ||
      v.apelido !== undefined ||
      v.telefone !== undefined ||
      v.posicao !== undefined,
    { message: "Informe ao menos um campo para atualizar." },
  );

export const atualizarDadosUsuarioSuperadminSchema = z
  .object({
    nome: z
      .string()
      .trim()
      .min(2, "O nome deve ter pelo menos 2 caracteres.")
      .max(120, "O nome pode ter no máximo 120 caracteres.")
      .optional(),
    telefone: telefoneSchema.optional(),
  })
  .refine((v) => v.nome !== undefined || v.telefone !== undefined, {
    message: "Informe ao menos um campo para atualizar.",
  });
