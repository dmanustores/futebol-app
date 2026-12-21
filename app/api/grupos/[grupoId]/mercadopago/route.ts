import { connection } from "next/server";
import { extrairConfigGrupo } from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import { mercadopagoEstaConfigurado } from "@/src/server/mercadopago";

/**
 * GET /api/grupos/[grupoId]/mercadopago
 * Retorna se o servidor tem credenciais do app MP e se o grupo já conectou sua conta MP.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;

  const auth = await exigirPermissaoAcao(grupoId, "cfg.grupo");
  if (!auth.ok) return auth.resposta;

  const { data: conta, error } = await getDb()
    .from("grupos_mercadopago")
    .select("mp_user_id, mp_email, mp_nickname, conectado_em")
    .eq("grupo_id", grupoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);

  return jsonOk({
    servidorConfigurado: mercadopagoEstaConfigurado(),
    conectado: Boolean(conta),
    conta: conta ?? null,
  });
}

/**
 * DELETE /api/grupos/[grupoId]/mercadopago
 * Desconecta a conta Mercado Pago do grupo e desativa Pix/Cartão MP na config.
 */
export async function DELETE(
  _request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  const { grupoId } = await context.params;

  const auth = await exigirPermissaoAcao(grupoId, "cfg.grupo");
  if (!auth.ok) return auth.resposta;

  const db = getDb();
  const [{ error: erroDel }, { data: grupo }] = await Promise.all([
    db.from("grupos_mercadopago").delete().eq("grupo_id", grupoId),
    db.from("grupos").select("config").eq("id", grupoId).maybeSingle(),
  ]);

  if (erroDel) return jsonErro("falha_banco", 500);

  if (grupo) {
    const cfgAtual = extrairConfigGrupo(grupo.config);
    await db
      .from("grupos")
      .update({
        config: {
          ...cfgAtual,
          mp_pix_ativo: false,
          mp_cartao_ativo: false,
        },
      })
      .eq("id", grupoId);
  }

  await registrarLog({
    grupoId,
    usuarioId: auth.dados.usuario.id,
    acao: "mercadopago.desconectado",
    entidade: "grupos_mercadopago",
    entidadeId: grupoId,
  });

  return jsonOk({ ok: true });
}
