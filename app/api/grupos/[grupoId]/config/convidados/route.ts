import { NextResponse } from "next/server";
import {
  atualizarRegraConvidadosSchema,
  extrairConfigGrupo,
} from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import {
  exigirPermissaoAcao,
  jsonErro,
  jsonOk,
  verificarPermissaoAcaoMembro,
} from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import {
  obterContextoPlanoGrupo,
  respostaPlanoRestrito,
} from "@/src/server/planos";
import { verificarERecalcularListaGrupo } from "@/src/server/recalcular-lista";

/**
 * PATCH /api/grupos/[grupoId]/config/convidados
 * Permite que ADM ou Fiscal ajuste rapidamente a regra de convidados
 * (ativo/desativado e limite por membro: livre, 1, 2, 3...) antes ou durante o dia do jogo.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  const { grupoId } = await context.params;
  const auth = await exigirPermissaoAcao(grupoId, "cfg.convidados");
  if (!auth.ok) return auth.resposta;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("JSON inválido.", 400, "json_invalido");
  }

  const parsed = atualizarRegraConvidadosSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "Dados inválidos.",
      400,
      "validacao",
    );
  }

  const alteraEstruturaGrupo =
    parsed.data.promover_suplente_antes_prazo !== undefined ||
    parsed.data.quantidade_times !== undefined ||
    parsed.data.vagas_suplentes !== undefined ||
    parsed.data.confirmar_zerar_sorteio !== undefined;

  if (alteraEstruturaGrupo) {
    const permGrupo = verificarPermissaoAcaoMembro(
      auth.dados.usuario,
      auth.dados.membro,
      auth.dados.permissoes,
      "cfg.grupo",
    );
    if (!permGrupo.ok) return permGrupo.resposta;
  }

  const db = getDb();
  const { data: atual, error: erroBusca } = await db
    .from("grupos")
    .select("id, config")
    .eq("id", grupoId)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!atual) return jsonErro("Grupo não encontrado.", 404, "nao_encontrado");

  const configAtualBruta =
    atual.config &&
    typeof atual.config === "object" &&
    !Array.isArray(atual.config)
      ? (atual.config as Record<string, unknown>)
      : {};

  const configAntes = extrairConfigGrupo(atual.config);
  const ctxPlano = await obterContextoPlanoGrupo(grupoId);

  if (ctxPlano) {
    const qtdTimesAlvo =
      parsed.data.quantidade_times ?? configAntes.quantidade_times ?? 3;
    if (qtdTimesAlvo > ctxPlano.permissoes.maxTimes) {
      return respostaPlanoRestrito(
        `No plano Basic o limite é de até ${ctxPlano.permissoes.maxTimes} times por rodada. Faça upgrade para o PRO para usar 4 times.`,
      );
    }

    if (!ctxPlano.permissoes.podeAlterarLimiteConvidados) {
      const limiteConvidadosAtual = configAntes.convidados_limite_total ?? 5;
      if (
        parsed.data.convidados_limite_total !== undefined &&
        parsed.data.convidados_limite_total !== limiteConvidadosAtual &&
        (parsed.data.convidados_limite_total === null ||
          parsed.data.convidados_limite_total >
            (ctxPlano.permissoes.maxConvidadosPorJogo ?? 5))
      ) {
        return respostaPlanoRestrito(
          `No plano Basic o limite de convidados é fixo em até ${ctxPlano.permissoes.maxConvidadosPorJogo ?? 5} por jogo. Faça upgrade para o PRO para alterar livremente.`,
        );
      }
    }
  }

  const novaConfigBruta: Record<string, unknown> = {
    ...configAtualBruta,
    convidados_ativo: parsed.data.convidados_ativo,
    convidados_limite_total: parsed.data.convidados_limite_total,
    convidados_limite_por_membro: parsed.data.convidados_limite_por_membro,
    ...(parsed.data.promover_suplente_antes_prazo !== undefined
      ? {
          promover_suplente_antes_prazo:
            parsed.data.promover_suplente_antes_prazo,
        }
      : {}),
    ...(parsed.data.quantidade_times !== undefined
      ? { quantidade_times: parsed.data.quantidade_times }
      : {}),
    ...(parsed.data.vagas_suplentes !== undefined
      ? { vagas_suplentes: parsed.data.vagas_suplentes }
      : {}),
  };

  const alterouEstruturaTimes =
    parsed.data.quantidade_times !== undefined &&
    (configAntes.quantidade_times ?? 3) !== parsed.data.quantidade_times;
  const alterouSuplentes =
    parsed.data.vagas_suplentes !== undefined &&
    (configAntes.vagas_suplentes ?? 5) !== parsed.data.vagas_suplentes;

  if (alterouEstruturaTimes || alterouSuplentes) {
    const recalculo = await verificarERecalcularListaGrupo({
      grupoId,
      novaConfig: novaConfigBruta,
      alterouEstruturaTimes,
      confirmarZerarSorteio: Boolean(parsed.data.confirmar_zerar_sorteio),
    });

    if (!recalculo.ok) {
      return NextResponse.json(
        {
          error: recalculo.erro,
          codigo: recalculo.codigo,
          qtdSorteios: recalculo.qtdSorteios,
        },
        { status: recalculo.status },
      );
    }
  }

  const { data: atualizado, error: erroUpdate } = await db
    .from("grupos")
    .update({ config: novaConfigBruta })
    .eq("id", grupoId)
    .select("id, config")
    .single();

  if (erroUpdate || !atualizado) {
    return jsonErro(
      "Não foi possível atualizar a regra de convidados.",
      500,
      "falha_banco",
    );
  }

  const configDepois = extrairConfigGrupo(atualizado.config);

  await registrarLog({
    grupoId,
    usuarioId: auth.dados.usuario.id,
    acao: "regra_convidados_atualizada",
    entidade: "grupos",
    entidadeId: grupoId,
    antes: {
      convidados_ativo: configAntes.convidados_ativo,
      convidados_limite_total: configAntes.convidados_limite_total,
      convidados_limite_por_membro: configAntes.convidados_limite_por_membro,
      promover_suplente_antes_prazo: configAntes.promover_suplente_antes_prazo,
    },
    depois: {
      convidados_ativo: configDepois.convidados_ativo,
      convidados_limite_total: configDepois.convidados_limite_total,
      convidados_limite_por_membro: configDepois.convidados_limite_por_membro,
      promover_suplente_antes_prazo: configDepois.promover_suplente_antes_prazo,
    },
  });

  return jsonOk({
    ok: true,
    convidados_ativo: configDepois.convidados_ativo,
    convidados_limite_total: configDepois.convidados_limite_total,
    convidados_limite_por_membro: configDepois.convidados_limite_por_membro,
    promover_suplente_antes_prazo: configDepois.promover_suplente_antes_prazo,
  });
}
