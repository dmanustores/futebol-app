import { obterMembroDestinoCredito } from "@/src/domain/pagamento";
import { gerarCreditoPosEstornoSchema } from "@/src/schemas/pagamentos";
import { concederCreditoEstornoInscricao } from "@/src/server/creditos";
import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * POST /api/pagamentos/[pagamentoId]/gerar-credito
 * Converte um pagamento já estornado (sem crédito) em crédito disponível para o próximo jogo.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ pagamentoId: string }> },
) {
  try {
    const { pagamentoId } = await context.params;

    let body: unknown = {};
    try {
      const texto = await request.text();
      if (texto.trim()) {
        body = JSON.parse(texto);
      }
    } catch {
      return jsonErro("json_invalido", 400);
    }

    const parsed = gerarCreditoPosEstornoSchema.safeParse(body);
    if (!parsed.success) {
      return jsonErro(
        parsed.error.issues[0]?.message ?? "dados_invalidos",
        400,
        "validacao",
      );
    }

    const db = getDb();
    const { data: pag, error } = await db
      .from("pagamentos")
      .select(
        "id, inscricao_id, valor, estornado, motivo_estorno, inscricoes!inner(id, jogo_id, membro_id, eh_convidado, convidado_por_membro_id, credito_utilizado_id, jogos!inner(id, grupo_id))",
      )
      .eq("id", pagamentoId)
      .maybeSingle();

    if (error) return jsonErro("falha_banco", 500, undefined, error);
    if (!pag) return jsonErro("pagamento_nao_encontrado", 404);

    const insc = Array.isArray(pag.inscricoes)
      ? pag.inscricoes[0]
      : pag.inscricoes;
    const jogo = Array.isArray(insc.jogos) ? insc.jogos[0] : insc.jogos;

    const auth = await exigirPermissaoAcao(
      jogo.grupo_id,
      "fin.contestar_estornar",
    );
    if (!auth.ok) return auth.resposta;

    if (!pag.estornado) {
      return jsonErro(
        "Este pagamento ainda não foi estornado. Use a opção Estornar.",
        409,
        "nao_estornado",
      );
    }

    if (insc.credito_utilizado_id) {
      return jsonErro(
        "Esta inscrição foi paga com crédito anterior e não gera novo crédito por este pagamento.",
        409,
        "pago_com_credito",
      );
    }

    const membroDestinoCreditoId = obterMembroDestinoCredito(insc);
    if (!membroDestinoCreditoId) {
      return jsonErro(
        "Não há membro vinculado a esta inscrição para receber o crédito.",
        400,
        "membro_sem_vinculo_credito",
      );
    }

    const motivoFinal =
      parsed.data.motivo ??
      (typeof pag.motivo_estorno === "string" && pag.motivo_estorno.trim()
        ? pag.motivo_estorno.trim()
        : "Estorno convertido em crédito pelo ADM");

    const resCredito = await concederCreditoEstornoInscricao({
      grupoId: jogo.grupo_id,
      membroId: membroDestinoCreditoId,
      jogoId: jogo.id,
      inscricaoId: insc.id,
      valor: Number(pag.valor),
      motivo: motivoFinal,
      criadoPorUsuarioId: auth.dados.usuario.id,
    });

    if (!resCredito.ok) {
      if (resCredito.motivo === "ja_existente") {
        return jsonErro(
          "Já existe crédito gerado para esta inscrição.",
          409,
          "credito_ja_existente",
        );
      }
      return jsonErro(
        "Não foi possível gerar o crédito do jogador.",
        500,
        "falha_credito",
      );
    }

    if (parsed.data.motivo) {
      await db
        .from("pagamentos")
        .update({ motivo_estorno: motivoFinal })
        .eq("id", pagamentoId)
        .eq("estornado", true);
    }

    await registrarLog({
      grupoId: jogo.grupo_id,
      usuarioId: auth.dados.usuario.id,
      acao: "credito_estorno_gerado",
      entidade: "creditos_membros",
      entidadeId: resCredito.creditoId,
      antes: { estornado: true, credito_gerado: false },
      depois: {
        pagamento_id: pagamentoId,
        inscricao_id: insc.id,
        credito_id: resCredito.creditoId,
        credito_membro_id: membroDestinoCreditoId,
        valor: Number(pag.valor),
        motivo: motivoFinal,
      },
    });

    return jsonOk({
      ok: true,
      credito_gerado: true,
      credito_id: resCredito.creditoId,
    });
  } catch (err) {
    return jsonErro("erro_interno", 500, "erro_interno", err);
  }
}
