import {
  encerrarSessao,
  revogarSessoesUsuario,
} from "@/src/server/auth/sessao";
import { getDb } from "@/src/server/db";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * POST /api/me/excluir-conta
 * Autoexclusão (LGPD) pelo próprio jogador:
 * - Anonimiza nome, telefone e e-mail e bloqueia a conta.
 * - Inativa vínculos de membro preservando histórico financeiro e estatísticas anônimas.
 * - Remove assinaturas push e revoga todas as sessões.
 */
export async function POST() {
  const auth = await exigirSessao();
  if (!auth.ok) return auth.resposta;

  const usuario = auth.dados;
  if (usuario.is_superadmin) {
    return jsonErro(
      "Contas de superadmin não podem ser autoexcluídas pelo aplicativo.",
      403,
      "superadmin_bloqueado",
    );
  }

  const db = getDb();
  const telefoneAnon = `anon_${usuario.id.replace(/-/g, "").slice(0, 16)}`;

  const { error: erroUpdate } = await db
    .from("usuarios")
    .update({
      nome: "Usuário removido",
      telefone: telefoneAnon,
      email: null,
      status: "bloqueado",
    })
    .eq("id", usuario.id);

  if (erroUpdate) {
    return jsonErro("Não foi possível excluir sua conta.", 500);
  }

  await db
    .from("membros")
    .update({
      apelido: "Removido",
      status: "inativo",
      papel_adm: false,
      papel_fiscal: false,
      mostrar_no_ranking: false,
    })
    .eq("usuario_id", usuario.id);

  await db.from("push_subscriptions").delete().eq("usuario_id", usuario.id);
  await revogarSessoesUsuario(usuario.id);
  await encerrarSessao();

  await registrarLog({
    usuarioId: usuario.id,
    acao: "conta_auto_excluida_lgpd",
    entidade: "usuarios",
    entidadeId: usuario.id,
  });

  return jsonOk({ ok: true });
}
