import { z } from "zod";
import { atualizarFeedbackSchema } from "@/src/schemas/feedback";
import { getDb } from "@/src/server/db";
import { exigirSuperadmin, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

const uuidSchema = z.string().uuid();

/**
 * PATCH /api/superadmin/feedbacks/[feedbackId]
 * Atualiza status e/ou nota interna de um relato e registra log de auditoria.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ feedbackId: string }> },
) {
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  const { feedbackId } = await context.params;
  if (!uuidSchema.safeParse(feedbackId).success) {
    return jsonErro("Relato não encontrado.", 404, "feedback_nao_encontrado");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("Corpo da requisição inválido.", 400, "json_invalido");
  }

  const parsed = atualizarFeedbackSchema.safeParse(body);
  if (!parsed.success) {
    const msg =
      parsed.error.issues[0]?.message ?? "Dados de atualização inválidos.";
    return jsonErro(msg, 400, "dados_invalidos");
  }

  const db = getDb();
  const { data: atual, error: fetchError } = await db
    .from("feedbacks")
    .select("id, grupo_id, status, nota_interna")
    .eq("id", feedbackId)
    .maybeSingle();

  if (fetchError) {
    return jsonErro("Falha ao buscar relato.", 500, "falha_banco");
  }
  if (!atual) {
    return jsonErro("Relato não encontrado.", 404, "feedback_nao_encontrado");
  }

  if (
    atual.status === "resolvido" &&
    parsed.data.status !== undefined &&
    parsed.data.status !== "resolvido"
  ) {
    return jsonErro(
      "Relato já concluído não pode ser reaberto.",
      409,
      "feedback_ja_resolvido",
    );
  }

  const patch: Record<string, unknown> = {
    atualizado_em: new Date().toISOString(),
  };
  if (parsed.data.status !== undefined) {
    patch.status = parsed.data.status;
  }
  if (parsed.data.nota_interna !== undefined) {
    patch.nota_interna =
      parsed.data.nota_interna && parsed.data.nota_interna.length > 0
        ? parsed.data.nota_interna
        : null;
  }

  const { data: atualizado, error: updateError } = await db
    .from("feedbacks")
    .update(patch)
    .eq("id", feedbackId)
    .select("id, status, nota_interna, atualizado_em")
    .single();

  if (updateError || !atualizado) {
    return jsonErro("Falha ao atualizar relato.", 500, "falha_banco");
  }

  await registrarLog({
    grupoId: (atual.grupo_id as string | null) ?? null,
    usuarioId: auth.dados.id,
    acao: "feedback_atualizado",
    entidade: "feedbacks",
    entidadeId: feedbackId,
    antes: {
      status: atual.status,
      nota_interna: atual.nota_interna,
    },
    depois: {
      status: atualizado.status,
      nota_interna: atualizado.nota_interna,
    },
  });

  return jsonOk({ ok: true, feedback: atualizado });
}
