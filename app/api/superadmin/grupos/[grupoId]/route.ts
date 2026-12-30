import { z } from "zod";
import { getDb } from "@/src/server/db";
import { exigirSuperadmin, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

const patchSchema = z.discriminatedUnion("acao", [
  z.object({
    acao: z.literal("bloquear"),
    motivo: z.string().trim().max(240).optional(),
  }),
  z.object({
    acao: z.literal("desbloquear"),
  }),
  z.object({
    acao: z.literal("atualizar_responsavel"),
    responsavel_nome: z
      .string()
      .trim()
      .min(2, "Informe o nome do responsável (mínimo 2 caracteres).")
      .max(100, "Nome do responsável muito longo."),
    responsavel_telefone: z
      .string()
      .trim()
      .transform((v) => v.replace(/\D/g, ""))
      .refine((v) => v.length === 10 || v.length === 11, {
        message: "Informe um telefone válido com DDD (10 ou 11 dígitos).",
      }),
  }),
]);

const deleteSchema = z.object({
  confirmarNome: z.string().trim().min(1, "Informe o nome do grupo para confirmar."),
});

/**
 * PATCH /api/superadmin/grupos/[grupoId]
 * Bloqueia ou desbloqueia um grupo (somente Superadmin).
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  const { grupoId } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("JSON inválido.", 400, "json_invalido");
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "Dados inválidos.",
      400,
      "validacao",
    );
  }

  const db = getDb();

  if (parsed.data.acao === "atualizar_responsavel") {
    const { data: atual, error: erroBusca } = await db
      .from("grupos")
      .select("id, nome, config")
      .eq("id", grupoId)
      .maybeSingle();

    if (erroBusca) return jsonErro("falha_banco", 500);
    if (!atual) return jsonErro("Grupo não encontrado.", 404, "nao_encontrado");

    const configAtual =
      atual.config &&
      typeof atual.config === "object" &&
      !Array.isArray(atual.config)
        ? (atual.config as Record<string, unknown>)
        : {};

    const novaConfig = {
      ...configAtual,
      responsavel_nome: parsed.data.responsavel_nome,
      responsavel_telefone: parsed.data.responsavel_telefone,
    };

    const { data: atualizado, error: erroUpdate } = await db
      .from("grupos")
      .update({ config: novaConfig })
      .eq("id", grupoId)
      .select("id, nome, config")
      .single();

    if (erroUpdate || !atualizado) {
      return jsonErro(
        "Não foi possível atualizar o responsável do grupo.",
        500,
        "falha_banco",
      );
    }

    await registrarLog({
      grupoId,
      usuarioId: auth.dados.id,
      acao: "grupo_responsavel_atualizado",
      entidade: "grupos",
      entidadeId: grupoId,
      antes: {
        responsavel_nome: configAtual.responsavel_nome ?? null,
        responsavel_telefone: configAtual.responsavel_telefone ?? null,
      },
      depois: {
        responsavel_nome: parsed.data.responsavel_nome,
        responsavel_telefone: parsed.data.responsavel_telefone,
      },
    });

    return jsonOk({ ok: true, grupo: atualizado });
  }

  const { data: atual, error: erroBusca } = await db
    .from("grupos")
    .select("id, nome, bloqueado, bloqueado_motivo")
    .eq("id", grupoId)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!atual) return jsonErro("Grupo não encontrado.", 404, "nao_encontrado");

  const bloquear = parsed.data.acao === "bloquear";
  const motivo =
    parsed.data.acao === "bloquear" && parsed.data.motivo
      ? parsed.data.motivo
      : null;

  const { data: atualizado, error: erroUpdate } = await db
    .from("grupos")
    .update({
      bloqueado: bloquear,
      bloqueado_motivo: bloquear ? motivo : null,
    })
    .eq("id", grupoId)
    .select("id, nome, bloqueado, bloqueado_motivo")
    .single();

  if (erroUpdate || !atualizado) {
    return jsonErro("Não foi possível atualizar o status do grupo.", 500, "falha_banco");
  }

  await registrarLog({
    grupoId,
    usuarioId: auth.dados.id,
    acao: bloquear ? "grupo_bloqueado" : "grupo_desbloqueado",
    entidade: "grupos",
    entidadeId: grupoId,
    antes: {
      bloqueado: atual.bloqueado,
      bloqueado_motivo: atual.bloqueado_motivo,
    },
    depois: {
      bloqueado: atualizado.bloqueado,
      bloqueado_motivo: atualizado.bloqueado_motivo,
    },
  });

  return jsonOk({ ok: true, grupo: atualizado });
}

/**
 * DELETE /api/superadmin/grupos/[grupoId]
 * Exclui definitivamente um grupo e seus dados vinculados em cascata (somente Superadmin).
 * Exige confirmação do nome exato do grupo no corpo da requisição.
 */
export async function DELETE(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  const { grupoId } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("JSON inválido.", 400, "json_invalido");
  }

  const parsed = deleteSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "Confirmação inválida.",
      400,
      "validacao",
    );
  }

  const db = getDb();
  const { data: atual, error: erroBusca } = await db
    .from("grupos")
    .select("id, nome")
    .eq("id", grupoId)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!atual) return jsonErro("Grupo não encontrado.", 404, "nao_encontrado");

  if (
    parsed.data.confirmarNome.trim().toLowerCase() !==
    String(atual.nome ?? "").trim().toLowerCase()
  ) {
    return jsonErro(
      "O nome digitado não confere com o nome do grupo.",
      400,
      "confirmacao_invalida",
    );
  }

  const { error: erroDelete } = await db
    .from("grupos")
    .delete()
    .eq("id", grupoId);

  if (erroDelete) {
    return jsonErro(
      "Não foi possível excluir o grupo.",
      500,
      "falha_banco",
      erroDelete,
    );
  }

  await registrarLog({
    grupoId: null,
    usuarioId: auth.dados.id,
    acao: "grupo_excluido",
    entidade: "grupos",
    entidadeId: grupoId,
    antes: { id: atual.id, nome: atual.nome },
  });

  return jsonOk({ ok: true, id: grupoId, nome: atual.nome });
}
