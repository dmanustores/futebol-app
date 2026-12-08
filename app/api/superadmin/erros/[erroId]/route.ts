import { z } from "zod";
import { atualizarErroSistemaSchema } from "@/src/schemas/erros-sistema";
import { getDb } from "@/src/server/db";
import { exigirSuperadmin, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

const uuidSchema = z.string().uuid();

/**
 * PATCH /api/superadmin/erros/[erroId]
 * Atualiza status e/ou nota interna de um erro capturado no radar.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ erroId: string }> },
) {
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  const { erroId } = await context.params;
  if (!uuidSchema.safeParse(erroId).success) {
    return jsonErro("Erro não encontrado.", 404, "erro_nao_encontrado");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("Corpo da requisição inválido.", 400, "json_invalido");
  }

  const parsed = atualizarErroSistemaSchema.safeParse(body);
  if (!parsed.success) {
    const msg =
      parsed.error.issues[0]?.message ?? "Dados de atualização inválidos.";
    return jsonErro(msg, 400, "dados_invalidos");
  }

  const db = getDb();
  const { data: atual, error: fetchError } = await db
    .from("erros_sistema")
    .select("id, ultimo_grupo_id, status, nota_interna")
    .eq("id", erroId)
    .maybeSingle();

  if (fetchError) {
    return jsonErro("Falha ao buscar erro.", 500, "falha_banco", fetchError);
  }
  if (!atual) {
    return jsonErro("Erro não encontrado.", 404, "erro_nao_encontrado");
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
    .from("erros_sistema")
    .update(patch)
    .eq("id", erroId)
    .select("id, status, nota_interna, atualizado_em")
    .single();

  if (updateError || !atualizado) {
    return jsonErro("Falha ao atualizar erro.", 500, "falha_banco", updateError);
  }

  await registrarLog({
    grupoId: (atual.ultimo_grupo_id as string | null) ?? null,
    usuarioId: auth.dados.id,
    acao: "erro_sistema_atualizado",
    entidade: "erros_sistema",
    entidadeId: erroId,
    antes: {
      status: atual.status,
      nota_interna: atual.nota_interna,
    },
    depois: {
      status: atualizado.status,
      nota_interna: atualizado.nota_interna,
    },
  });

  return jsonOk({ ok: true, erroItem: atualizado });
}
