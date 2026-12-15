import { revogarSessoesUsuario } from "@/src/server/auth/sessao";
import { getDb } from "@/src/server/db";
import { exigirSuperadmin, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import { BUCKET_COMPROVANTES } from "@/src/server/storage";

/**
 * POST /api/superadmin/usuarios/[usuarioId]/anonimizar
 * PRD 12.4 — Direito de exclusão (LGPD):
 * - Anonimiza nome, telefone, e-mail e vínculo Google e bloqueia a conta.
 * - Revoga sessões, assinaturas push e limpa rastros auxiliares.
 * - Inativa vínculos em grupos e oculta do ranking público.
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
    .select("id, is_superadmin, telefone")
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
      google_id: null,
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
      mostrar_no_ranking: false,
    })
    .eq("usuario_id", usuarioId);

  const { data: feedbacksComPrint } = await db
    .from("feedbacks")
    .select("print_path")
    .eq("usuario_id", usuarioId)
    .not("print_path", "is", null);

  const printsPaths = (feedbacksComPrint ?? [])
    .map((f) => f.print_path as string | null)
    .filter((p): p is string => Boolean(p));

  if (printsPaths.length > 0) {
    await db.storage.from(BUCKET_COMPROVANTES).remove(printsPaths);
  }

  await Promise.all([
    alvo.telefone
      ? db.from("login_tentativas").delete().eq("telefone", alvo.telefone)
      : Promise.resolve(),
    db
      .from("pagamentos")
      .update({ pagador_comprovante: null })
      .eq("enviado_por", usuarioId),
    db.from("feedbacks").delete().eq("usuario_id", usuarioId),
    db.from("push_subscriptions").delete().eq("usuario_id", usuarioId),
  ]);

  await revogarSessoesUsuario(usuarioId);

  await registrarLog({
    usuarioId: auth.dados.id,
    acao: "conta_anonimizada_lgpd",
    entidade: "usuarios",
    entidadeId: usuarioId,
  });

  return jsonOk({ ok: true });
}
