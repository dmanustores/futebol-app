import { connection } from "next/server";
import { getDb } from "@/src/server/db";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";
import {
  confirmarPagamentoMpNoBanco,
  consultarPagamentoMp,
  obterAccessTokenValidoGrupo,
} from "@/src/server/mercadopago";

/**
 * GET /api/pagamentos/mp/status?pagamentoMpId=...
 * Consulta o status da cobrança Pix MP e efetiva a baixa caso já esteja aprovada no Mercado Pago.
 */
export async function GET(request: Request) {
  try {
    await connection();
  const sessaoRes = await exigirSessao();
  if (!sessaoRes.ok) return sessaoRes.resposta;

  const pagamentoMpId = new URL(request.url).searchParams.get("pagamentoMpId");
  if (!pagamentoMpId) {
    return jsonErro("pagamentoMpId obrigatório.", 400, "validacao");
  }

  const db = getDb();
  const { data: reg, error } = await db
    .from("pagamentos_mp")
    .select(
      "id, grupo_id, usuario_id, mp_payment_id, status, valor_base, valor_cobrado, taxa_mp, valor_liquido, aprovado_em",
    )
    .eq("id", pagamentoMpId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!reg) return jsonErro("Cobrança não encontrada.", 404, "nao_encontrado");

  if (reg.usuario_id !== sessaoRes.dados.id && !sessaoRes.dados.is_superadmin) {
    return jsonErro("sem_permissao", 403);
  }

  if (reg.status === "pending" && reg.mp_payment_id) {
    const token = await obterAccessTokenValidoGrupo(reg.grupo_id);
    if (token) {
      const mpData = await consultarPagamentoMp(token, reg.mp_payment_id);
      if (mpData) {
        await confirmarPagamentoMpNoBanco(reg.id, mpData);
        const { data: atualizado } = await db
          .from("pagamentos_mp")
          .select("status, valor_base, valor_cobrado, taxa_mp, valor_liquido, aprovado_em")
          .eq("id", reg.id)
          .maybeSingle();
        if (atualizado) {
          return jsonOk(atualizado);
        }
      }
    }
  }

  return jsonOk({
    status: reg.status,
    valor_base: Number(reg.valor_base),
    valor_cobrado: Number(reg.valor_cobrado),
    taxa_mp: Number(reg.taxa_mp),
    valor_liquido: Number(reg.valor_liquido),
    aprovado_em: reg.aprovado_em,
  });
  } catch (err) {
    return jsonErro("erro_interno", 500, "erro_interno", err);
  }
}
