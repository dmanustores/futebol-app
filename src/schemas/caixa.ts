import { z } from "zod";
import { TODAS_CATEGORIAS_CAIXA } from "@/src/domain/caixa";

const valoresCategoria = TODAS_CATEGORIAS_CAIXA.map((c) => c.valor) as [
  string,
  ...string[],
];

export const abrirCaixaMesSchema = z.object({
  ano: z.number().int().min(2020).max(2100),
  mes: z.number().int().min(1).max(12),
  saldo_inicial: z
    .number({ message: "Informe um valor numérico válido." })
    .min(-999999, "Saldo inicial inválido.")
    .max(999999, "Saldo inicial muito alto."),
  observacao_abertura: z
    .string()
    .trim()
    .max(300, "Observação muito longa.")
    .optional()
    .or(z.literal("")),
});

export const fecharCaixaMesSchema = z.object({
  observacao_fechamento: z
    .string()
    .trim()
    .max(300, "Observação muito longa.")
    .optional()
    .or(z.literal("")),
});

export const criarMovimentacaoCaixaSchema = z.object({
  tipo: z.enum(["entrada", "saida"], {
    message: "Escolha Entrada ou Saída.",
  }),
  categoria: z.enum(valoresCategoria, {
    message: "Categoria inválida.",
  }),
  descricao: z
    .string()
    .trim()
    .min(2, "Informe uma descrição (mínimo 2 caracteres).")
    .max(200, "Descrição muito longa."),
  valor: z
    .number({ message: "Informe um valor válido." })
    .positive("O valor deve ser maior que zero.")
    .max(999999, "Valor muito alto."),
  data_movimentacao: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (use AAAA-MM-DD)."),
  hora_movimentacao: z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida (use HH:MM).")
    .optional()
    .or(z.literal("")),
  idempotency_key: z.string().trim().min(1).max(120).optional(),
});
