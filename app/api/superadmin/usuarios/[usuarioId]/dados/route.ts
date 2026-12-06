import { atualizarDadosUsuarioSuperadminSchema } from "@/src/schemas/membros";
import { getDb } from "@/src/server/db";
import { exigirSuperadmin, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * PATCH /api/superadmin/usuarios/[usuarioId]/dados
 * Permite ao Superadmin editar nome de cadastro e telefone (WhatsApp) de qualquer usuário não bloqueado.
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

  const parsed = atualizarDadosUsuarioSuperadminSchema.safeParse(body);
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
    .select("id, nome, telefone, status")
    .eq("id", usuarioId)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!usuario) return jsonErro("usuario_nao_encontrado", 404);

  if (usuario.status === "bloqueado") {
    return jsonErro(
      "Não é possível editar dados de uma conta bloqueada ou anonimizada.",
      409,
      "usuario_bloqueado",
    );
  }

  const novoNome = parsed.data.nome ?? usuario.nome;
  const novoTelefone = parsed.data.telefone ?? usuario.telefone;
  const mudouNome = novoNome !== usuario.nome;
  const mudouTelefone = novoTelefone !== usuario.telefone;

  if (!mudouNome && !mudouTelefone) {
    return jsonOk({ ok: true, nome: novoNome, telefone: novoTelefone });
  }

  if (mudouTelefone) {
    const { data: existente } = await db
      .from("usuarios")
      .select("id")
      .eq("telefone", novoTelefone)
      .neq("id", usuarioId)
      .maybeSingle();

    if (existente) {
      return jsonErro(
        "Já existe outra conta cadastrada com este telefone.",
        409,
        "telefone_em_uso",
      );
    }
  }

  const updateData: Record<string, unknown> = {};
  if (mudouNome) updateData.nome = novoNome;
  if (mudouTelefone) updateData.telefone = novoTelefone;

  const { error: erroUpdate } = await db
    .from("usuarios")
    .update(updateData)
    .eq("id", usuarioId);

  if (erroUpdate) {
    if (erroUpdate.code === "23505") {
      return jsonErro(
        "Já existe outra conta cadastrada com este telefone.",
        409,
        "telefone_em_uso",
      );
    }
    return jsonErro("falha_banco", 500);
  }

  await registrarLog({
    usuarioId: auth.dados.id,
    acao: "dados_usuario_atualizados_superadmin",
    entidade: "usuarios",
    entidadeId: usuarioId,
    antes: { nome: usuario.nome, telefone: usuario.telefone },
    depois: { nome: novoNome, telefone: novoTelefone },
  });

  return jsonOk({ ok: true, nome: novoNome, telefone: novoTelefone });
}
