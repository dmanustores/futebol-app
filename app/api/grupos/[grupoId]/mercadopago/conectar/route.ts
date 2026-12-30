import { connection } from "next/server";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import {
  gerarUrlAutorizacaoMp,
  mercadopagoEstaConfigurado,
} from "@/src/server/mercadopago";
import {
  obterContextoPlanoGrupo,
  respostaPlanoRestrito,
} from "@/src/server/planos";

/**
 * GET /api/grupos/[grupoId]/mercadopago/conectar
 * Gera a URL de autorização OAuth do Mercado Pago para o ADM conectar a conta do grupo.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;

  const auth = await exigirPermissaoAcao(grupoId, "cfg.grupo");
  if (!auth.ok) return auth.resposta;

  const ctxPlano = await obterContextoPlanoGrupo(grupoId);
  if (ctxPlano && !ctxPlano.permissoes.permiteMercadoPago) {
    return respostaPlanoRestrito(
      "Pix Automático (Mercado Pago) está disponível no plano PRO.",
    );
  }

  if (!mercadopagoEstaConfigurado()) {
    return jsonErro(
      "Integração Mercado Pago ainda não configurada no servidor (MP_CLIENT_ID / MP_CLIENT_SECRET).",
      503,
      "mp_nao_configurado",
    );
  }

  const url = gerarUrlAutorizacaoMp(grupoId, auth.dados.usuario.id);
  return jsonOk({ url });
}
