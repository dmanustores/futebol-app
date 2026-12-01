import { revogarSessoesUsuario } from "@/src/server/auth/sessao";
import { getDb } from "@/src/server/db";
import { exigirSuperadmin, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * POST /api/superadmin/usuarios/[usuarioId]/anonimizar
 * PRD 12.4 — Direito de exclusão (LGPD):
 * - Anonimiza nome, telefone e e-mail e bloqueia a conta.
 * - Revoga sessões e assinaturas push.
 * - Inativa vínculos em grupos.
 * - Mantém valores e datas de pagamento como registro financeiro até a retenção de 90 dias.
 */
export async function POST(
  _request: Request,
  context: { params: Promise<{ usuarioId: string }> },
) {
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  const { usuarioId } = await context.params;
  if (usuarioId === auth.dados.id) {
    return jsonErro(
      "Você não pode anonimizar a própria conta de superadmin.",
      409,
      "auto_exclusao_bloqueada",
    );
  }

  const db = getDb();
  const { data: alvo, error } = await db
    .from("usuarios")
    .select("id, is_superadmin")
    .eq("id", usuarioId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!alvo) return jsonErro("usuario_nao_encontrado", 404);
  if (alvo.is_superadmin) {
    return jsonErro("Não é permitido anonimizar outro superadmin.", 403);
  }

  const telefoneAnon = `anon_${usuarioId.replace(/-/g, "").slice(0, 16)}`;

  const { error: erroUpdate } = await db
    .from("usuarios")
    .update({
      nome: "Usuário removido",
      telefone: telefoneAnon,
      email: null,
      status: "bloqueado",
    })
    .eq("id", usuarioId);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await db
    .from("membros")
    .update({
      apelido: "Removido",
      status: "inativo",
      papel_adm: false,
      papel_fiscal: false,
    })
    .eq("usuario_id", usuarioId);

  await db.from("push_subscriptions").delete().eq("usuario_id", usuarioId);
  await revogarSessoesUsuario(usuarioId);

  await registrarLog({
    usuarioId: auth.dados.id,
    acao: "conta_anonimizada_lgpd",
    entidade: "usuarios",
    entidadeId: usuarioId,
  });

  return jsonOk({ ok: true });
}
