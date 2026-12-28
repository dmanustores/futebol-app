import { connection } from "next/server";
import { criarMovimentacaoCaixaSchema } from "@/src/schemas/caixa";
import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * POST /api/grupos/[grupoId]/caixa/[caixaMesId]/movimentacoes
 * Registra uma entrada ou saída manual em um mês aberto (somente ADM ou superadmin).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ grupoId: string; caixaMesId: string }> },
) {
  await connection();
  const { grupoId, caixaMesId } = await context.params;

  const auth = await exigirPermissaoAcao(grupoId, "fin.caixa");
  if (!auth.ok) return auth.resposta;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("corpo_invalido", 400);
  }

  const parsed = criarMovimentacaoCaixaSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "Dados inválidos para movimentação.",
      400,
    );
  }

  const db = getDb();
  const { data: caixaMes } = await db
    .from("caixa_meses")
    .select("id, status")
    .eq("id", caixaMesId)
    .eq("grupo_id", grupoId)
    .maybeSingle();

  if (!caixaMes) return jsonErro("Mês do caixa não encontrado.", 404);
  if (caixaMes.status !== "aberto") {
    return jsonErro(
      "Este mês está fechado. Reabra o mês antes de lançar movimentações.",
      409,
    );
  }

  const {
    tipo,
    categoria,
    descricao,
    valor,
    data_movimentacao,
    hora_movimentacao,
    idempotency_key,
  } = parsed.data;

  const horaNormalizada = hora_movimentacao?.trim() || null;

  const chaveIdempotencia =
    idempotency_key ??
    request.headers.get("x-idempotency-key")?.trim() ??
    null;

  const { data: criada, error } = await db
    .from("caixa_movimentacoes")
    .insert({
      caixa_mes_id: caixaMesId,
      grupo_id: grupoId,
      tipo,
      categoria,
      descricao,
      valor: Number(valor.toFixed(2)),
      data_movimentacao,
      hora_movimentacao: horaNormalizada,
      criado_por: auth.dados.usuario.id,
      ...(chaveIdempotencia ? { idempotency_key: chaveIdempotencia } : {}),
    })
    .select("id, tipo, categoria, descricao, valor, data_movimentacao, hora_movimentacao, criado_em")
    .single();

  if (error?.code === "23505" && chaveIdempotencia) {
    const { data: existente } = await db
      .from("caixa_movimentacoes")
      .select("id, tipo, categoria, descricao, valor, data_movimentacao, hora_movimentacao, criado_em")
      .eq("caixa_mes_id", caixaMesId)
      .eq("idempotency_key", chaveIdempotencia)
      .maybeSingle();

    if (existente) {
      return jsonOk({ movimentacao: existente, duplicado: true }, 200);
    }
  }

  if (error || !criada) {
    return jsonErro("Não foi possível registrar a movimentação.", 500);
  }

  await registrarLog({
    grupoId,
    usuarioId: auth.dados.usuario.id,
    acao: "caixa_movimentacao_criada",
    entidade: "caixa_movimentacoes",
    entidadeId: criada.id,
    depois: {
      caixa_mes_id: caixaMesId,
      tipo: criada.tipo,
      categoria: criada.categoria,
      descricao: criada.descricao,
      valor: Number(criada.valor),
      data_movimentacao: criada.data_movimentacao,
      hora_movimentacao: criada.hora_movimentacao ?? null,
    },
  });

  return jsonOk({ movimentacao: criada }, 201);
}
