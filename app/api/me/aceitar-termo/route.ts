import { NextRequest } from "next/server";
import { VERSAO_TERMO_LGPD } from "@/src/domain/lgpd";
import { getDb } from "@/src/server/db";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * POST /api/me/aceitar-termo
 * Registra o consentimento do usuário ao termo de privacidade (LGPD) com a versão vigente
 * e metadados de prova de aceite (IP, User-Agent e origem) no log de auditoria.
 */
export async function POST(req: NextRequest) {
  const auth = await exigirSessao({ permitirSenhaTemporaria: true });
  if (!auth.ok) return auth.resposta;

  const db = getDb();
  const agora = new Date().toISOString();
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    null;
  const userAgent = req.headers.get("user-agent")?.slice(0, 300) ?? null;

  let { error } = await db
    .from("usuarios")
    .update({ aceitou_termo_em: agora, termo_versao: VERSAO_TERMO_LGPD })
    .eq("id", auth.dados.id);

  // Fallback seguro caso a migration 0034_lgpd_termo_versao ainda não tenha sido aplicada
  if (
    error &&
    (error.code === "42703" ||
      error.code === "PGRST204" ||
      error.message?.includes("termo_versao"))
  ) {
    const fallback = await db
      .from("usuarios")
      .update({ aceitou_termo_em: agora })
      .eq("id", auth.dados.id);
    error = fallback.error;
  }

  if (error) return jsonErro("falha_banco", 500);

  await registrarLog({
    usuarioId: auth.dados.id,
    acao: "termo_lgpd_aceito",
    entidade: "usuarios",
    entidadeId: auth.dados.id,
    depois: {
      aceitou_termo_em: agora,
      termo_versao: VERSAO_TERMO_LGPD,
      forma_aceite: "botao_perfil",
      ip,
      user_agent: userAgent,
    },
  });

  return jsonOk({
    ok: true,
    aceitou_termo_em: agora,
    termo_versao: VERSAO_TERMO_LGPD,
  });
}
