import { getDb } from "@/src/server/db";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * POST /api/me/aceitar-termo
 * Registra o consentimento do usuário ao termo de privacidade (LGPD).
 */
export async function POST() {
  const auth = await exigirSessao({ permitirSenhaTemporaria: true });
  if (!auth.ok) return auth.resposta;

  const agora = new Date().toISOString();
  const { error } = await getDb()
    .from("usuarios")
    .update({ aceitou_termo_em: agora })
    .eq("id", auth.dados.id);

  if (error) return jsonErro("falha_banco", 500);

  await registrarLog({
    usuarioId: auth.dados.id,
    acao: "termo_lgpd_aceito",
    entidade: "usuarios",
    entidadeId: auth.dados.id,
    depois: { aceitou_termo_em: agora },
  });

  return jsonOk({ ok: true, aceitou_termo_em: agora });
}
