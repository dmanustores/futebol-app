import { z } from "zod";
import { normalizarTelefone } from "@/src/lib/telefone";

const telefoneSchema = z
  .string()
  .trim()
  .transform(normalizarTelefone)
  .refine((v) => v.length >= 10 && v.length <= 13, {
    message: "Informe um telefone (WhatsApp) válido com DDD.",
  });

export const cadastroSchema = z.object({
  codigoConvite: z.string().trim().min(4, "Código de convite inválido."),
  nome: z.string().trim().min(2, "Informe seu nome completo.").max(120),
  telefone: telefoneSchema,
  apelido: z.string().trim().min(2, "Informe seu apelido.").max(60),
  posicao: z.enum(["linha", "goleiro"], {
    message: "Escolha Linha ou Goleiro.",
  }),
  senha: z.string().min(6, "A senha deve ter pelo menos 6 caracteres.").max(100),
  email: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v.toLowerCase() : undefined))
    .refine((v) => !v || z.email().safeParse(v).success, {
      message: "E-mail inválido.",
    }),
});

export const loginSchema = z.object({
  telefone: telefoneSchema,
  senha: z.string().min(1, "Informe sua senha.").max(100),
});

export const trocarSenhaSchema = z.object({
  senhaAtual: z.string().min(1, "Informe a senha atual.").max(100),
  novaSenha: z
    .string()
    .min(6, "A nova senha deve ter pelo menos 6 caracteres.")
    .max(100),
});

export const criarGrupoSchema = z.object({
  nome: z.string().trim().min(2, "Informe o nome do grupo.").max(100),
  fuso: z.string().trim().min(1).default("America/Sao_Paulo"),
});
