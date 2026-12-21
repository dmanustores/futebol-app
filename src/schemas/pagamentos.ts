import { z } from "zod";
import { normalizarCodigoPix, validarCodigoPixE2E } from "../domain/pix.ts";

export const TIPOS_COMPROVANTE_ACEITOS = [
  "image/jpeg",
  "image/png",
  "application/pdf",
] as const;

export const MAX_BYTES_COMPROVANTE = 2 * 1024 * 1024; // 2 MB

export const trocarFormaPagamentoSchema = z.object({
  forma_pagamento: z.enum(["pix", "dinheiro", "cartao"], {
    message: "Escolha Pix, Dinheiro ou Cartão.",
  }),
});

export const solicitarUploadComprovanteSchema = z.object({
  contentType: z.enum(TIPOS_COMPROVANTE_ACEITOS, {
    message: "Formato não aceito. Envie JPG, PNG ou PDF.",
  }),
  tamanhoBytes: z
    .number()
    .int()
    .positive("Arquivo vazio.")
    .max(MAX_BYTES_COMPROVANTE, "O arquivo deve ter no máximo 2 MB."),
});

export const registrarComprovanteSchema = z.object({
  codigo_transacao: z
    .string()
    .trim()
    .transform((v) => normalizarCodigoPix(v))
    .superRefine((v, ctx) => {
      const res = validarCodigoPixE2E(v);
      if (!res.valido) {
        ctx.addIssue({
          code: "custom",
          message: res.erro,
        });
      }
    }),
  data_hora_pix: z
    .string()
    .trim()
    .min(10, "Informe a data e hora do Pix.")
    .refine((v) => !Number.isNaN(new Date(v).getTime()), {
      message: "Data e hora do Pix inválidas.",
    }),
  comprovante_path: z
    .string()
    .trim()
    .min(5, "Caminho do comprovante inválido.")
    .max(300)
    .refine(
      (v) => !v.includes("..") && !v.includes("\\") && !v.includes("%"),
      { message: "Caminho do comprovante inválido." },
    ),
  token_validacao: z.string().trim().min(10).max(2000).optional(),
  inscricoes_adicionais_ids: z
    .array(z.string().uuid("Inscrição adicional inválida."))
    .max(20, "Limite de vagas adicionais excedido.")
    .optional(),
});

export const contestarPagamentoSchema = z.object({
  motivo: z
    .string()
    .trim()
    .min(3, "Informe o motivo da contestação.")
    .max(300),
});

export const estornarPagamentoSchema = z.object({
  motivo: z
    .string()
    .trim()
    .min(3, "Informe o motivo do estorno.")
    .max(300),
  gerar_credito: z.boolean().optional().default(false),
});

export const gerarCreditoPosEstornoSchema = z.object({
  motivo: z
    .string()
    .trim()
    .min(3, "Informe o motivo da geração do crédito.")
    .max(300)
    .optional(),
});
