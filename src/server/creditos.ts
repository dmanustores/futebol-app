import { getDb } from "@/src/server/db";

export interface ConcederCreditoEstornoParams {
  grupoId: string;
  membroId: string;
  jogoId: string;
  inscricaoId: string;
  valor: number;
  motivo: string;
  criadoPorUsuarioId: string;
}

export type ResultadoCreditoEstorno =
  | { ok: true; creditoId: string }
  | { ok: false; motivo: "ja_existente" | "valor_invalido" | "erro_banco" };

/**
 * Cria um crédito disponível para o próximo jogo referente a um estorno,
 * garantindo idempotência por inscrição de origem (`status != 'estornado'`).
 */
export async function concederCreditoEstornoInscricao(
  params: ConcederCreditoEstornoParams,
): Promise<ResultadoCreditoEstorno> {
  const valor = Number(params.valor);
  if (!Number.isFinite(valor) || valor <= 0) {
    return { ok: false, motivo: "valor_invalido" };
  }

  const db = getDb();
  const { data: existente, error: erroBusca } = await db
    .from("creditos_membros")
    .select("id")
    .eq("origem_inscricao_id", params.inscricaoId)
    .neq("status", "estornado")
    .limit(1)
    .maybeSingle();

  if (erroBusca) {
    return { ok: false, motivo: "erro_banco" };
  }
  if (existente) {
    return { ok: false, motivo: "ja_existente" };
  }

  const { data: criado, error: erroInsert } = await db
    .from("creditos_membros")
    .insert({
      grupo_id: params.grupoId,
      membro_id: params.membroId,
      valor,
      status: "disponivel",
      origem_jogo_id: params.jogoId,
      origem_inscricao_id: params.inscricaoId,
      motivo: `Estorno com crédito: ${params.motivo}`,
      criado_por: params.criadoPorUsuarioId,
    })
    .select("id")
    .single();

  if (erroInsert || !criado?.id) {
    return { ok: false, motivo: "erro_banco" };
  }

  return { ok: true, creditoId: criado.id };
}
