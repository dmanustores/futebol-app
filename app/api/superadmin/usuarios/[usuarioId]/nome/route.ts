import { atualizarNomeUsuarioSchema } from "@/src/schemas/membros";
import { getDb } from "@/src/server/db";
import { exigirSuperadmin, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * PATCH /api/superadmin/usuarios/[usuarioId]/nome
 * Permite ao superadmin editar o nome de cadastro (usuarios.nome) de qualquer usuário.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ usuarioId: string }> },
) {
  const { usuarioId } = await context.params;
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = atualizarNomeUsuarioSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const db = getDb();
  const { data: usuario, error: erroBusca } = await db
    .from("usuarios")
    .select("id, nome, status")
    .eq("id", usuarioId)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!usuario) return jsonErro("usuario_nao_encontrado", 404);

  if (usuario.status === "bloqueado") {
    return jsonErro(
      "Não é possível editar o nome de uma conta bloqueada ou anonimizada.",
      409,
      "usuario_bloqueado",
    );
  }

  const { nome } = parsed.data;
  if (usuario.nome === nome) {
    return jsonOk({ ok: true, nome });
  }

  const { error: erroUpdate } = await db
    .from("usuarios")
    .update({ nome })
    .eq("id", usuarioId);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await registrarLog({
    usuarioId: auth.dados.id,
    acao: "nome_usuario_atualizado_superadmin",
    entidade: "usuarios",
    entidadeId: usuarioId,
    antes: { nome: usuario.nome },
    depois: { nome },
  });

  return jsonOk({ ok: true, nome });
}
