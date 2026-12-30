import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * POST /api/membros/[membroId]/inativar
 * Permite ao ADM do grupo ou Superadmin inativar (remover do grupo) um membro ativo.
 * Não remove a conta do usuário de outros grupos nem apaga histórico.
 */
export async function POST(
  _request: Request,
  context: { params: Promise<{ membroId: string }> },
) {
  const { membroId } = await context.params;
  const db = getDb();

  const { data: alvo, error: erroBusca } = await db
    .from("membros")
    .select(
      "id, grupo_id, usuario_id, apelido, papel_adm, papel_fiscal, status, usuarios!inner(id, is_superadmin)",
    )
    .eq("id", membroId)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!alvo) return jsonErro("membro_nao_encontrado", 404);

  const auth = await exigirPermissaoAcao(alvo.grupo_id, "mem.admin");
  if (!auth.ok) return auth.resposta;

  if (alvo.status === "inativo") {
    return jsonOk({ ok: true, status: "inativo" });
  }

  const usuarioAlvo = Array.isArray(alvo.usuarios)
    ? alvo.usuarios[0]
    : alvo.usuarios;

  if (usuarioAlvo?.is_superadmin && !auth.dados.usuario.is_superadmin) {
    return jsonErro(
      "Apenas um superadmin pode inativar outro superadmin.",
      403,
      "sem_permissao",
    );
  }

  if (
    alvo.papel_adm &&
    !auth.dados.usuario.is_superadmin &&
    !auth.dados.membro?.papel_adm
  ) {
    return jsonErro(
      "Apenas um ADM do grupo ou Superadmin pode inativar outro ADM.",
      403,
      "sem_permissao",
    );
  }

  // Evita deixar o grupo sem nenhum ADM ativo
  if (alvo.papel_adm) {
    const { count } = await db
      .from("membros")
      .select("id", { count: "exact", head: true })
      .eq("grupo_id", alvo.grupo_id)
      .eq("status", "ativo")
      .eq("papel_adm", true);

    if ((count ?? 0) <= 1 && !auth.dados.usuario.is_superadmin) {
      return jsonErro(
        "Não é possível inativar o único ADM ativo do grupo. Promova outro membro antes.",
        409,
        "ultimo_adm",
      );
    }
  }

  const { error: erroUpdate } = await db
    .from("membros")
    .update({
      status: "inativo",
      papel_adm: false,
      papel_fiscal: false,
    })
    .eq("id", membroId);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await registrarLog({
    grupoId: alvo.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: "membro_inativado",
    entidade: "membros",
    entidadeId: membroId,
    antes: {
      apelido: alvo.apelido,
      status: alvo.status,
      papel_adm: alvo.papel_adm,
      papel_fiscal: alvo.papel_fiscal,
    },
    depois: {
      status: "inativo",
      papel_adm: false,
      papel_fiscal: false,
    },
  });

  return jsonOk({ ok: true, status: "inativo" });
}
