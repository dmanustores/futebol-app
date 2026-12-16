import { atualizarNomeUsuarioSchema } from "@/src/schemas/membros";
import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * PATCH /api/membros/[membroId]/nome
 * Permite ao ADM do grupo ou superadmin editar o nome de cadastro (usuarios.nome) de um membro.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ membroId: string }> },
) {
  const { membroId } = await context.params;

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
  const { data: alvo, error: erroBusca } = await db
    .from("membros")
    .select(
      "id, grupo_id, usuario_id, status, usuarios!inner(id, nome, status, is_superadmin)",
    )
    .eq("id", membroId)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!alvo) return jsonErro("membro_nao_encontrado", 404);

  const auth = await exigirPermissaoAcao(alvo.grupo_id, "mem.editar");
  if (!auth.ok) return auth.resposta;

  const usuarioAlvo = Array.isArray(alvo.usuarios)
    ? alvo.usuarios[0]
    : alvo.usuarios;

  if (!usuarioAlvo) return jsonErro("usuario_nao_encontrado", 404);

  if (usuarioAlvo.status === "bloqueado") {
    return jsonErro(
      "Não é possível editar o nome de uma conta bloqueada ou anonimizada.",
      409,
      "usuario_bloqueado",
    );
  }

  if (usuarioAlvo.is_superadmin && !auth.dados.usuario.is_superadmin) {
    return jsonErro(
      "Apenas um superadmin pode editar o nome de outro superadmin.",
      403,
      "sem_permissao",
    );
  }

  const { nome } = parsed.data;
  if (usuarioAlvo.nome === nome) {
    return jsonOk({ ok: true, nome });
  }

  if (!auth.dados.usuario.is_superadmin) {
    const { data: outrosVinculos } = await db
      .from("membros")
      .select("id")
      .eq("usuario_id", alvo.usuario_id)
      .neq("grupo_id", alvo.grupo_id)
      .in("status", ["ativo", "pendente"])
      .limit(1);

    if (outrosVinculos && outrosVinculos.length > 0) {
      return jsonErro(
        "Este jogador também participa de outro grupo. Por segurança, apenas o Superadmin pode alterar o nome global desta conta.",
        403,
        "conta_multi_grupo",
      );
    }
  }

  const { error: erroUpdate } = await db
    .from("usuarios")
    .update({ nome })
    .eq("id", alvo.usuario_id);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await registrarLog({
    grupoId: alvo.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: "nome_usuario_atualizado",
    entidade: "usuarios",
    entidadeId: alvo.usuario_id,
    antes: { nome: usuarioAlvo.nome },
    depois: { nome },
  });

  return jsonOk({ ok: true, nome });
}
