import { z } from "zod";
import {
  calcularNovaValidadeAssinatura,
  PRECOS_PLANOS,
  TRIAL_DIAS_PADRAO,
} from "@/src/domain/planos";
import { getDb } from "@/src/server/db";
import { exigirSuperadmin, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

const acaoAssinaturaSchema = z.object({
  acao: z.enum(["cortesia", "trial_15", "renovar_30", "alterar_plano", "bloquear"]),
  plano: z.enum(["basic", "pro"]).optional(),
  registrarPagamento: z.boolean().optional().default(false),
  valorPago: z.number().min(0).max(9999).optional(),
  observacao: z.string().trim().max(300).optional(),
});

/**
 * PATCH /api/superadmin/assinaturas/[grupoId]:
 * Ações administrativas de assinatura (cortesia, trial 15d, renovar +30d, trocar plano, bloquear).
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  const { grupoId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("JSON inválido.", 400, "json_invalido");
  }

  const parsed = acaoAssinaturaSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "Dados inválidos.",
      400,
      "validacao",
    );
  }

  const db = getDb();
  const { data: grupo, error: erroBusca } = await db
    .from("grupos")
    .select("id, nome, plano, plano_status, trial_ate, plano_valido_ate, config")
    .eq("id", grupoId)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!grupo) return jsonErro("Grupo não encontrado.", 404, "nao_encontrado");

  const agora = new Date();
  const { acao, registrarPagamento, valorPago, observacao } = parsed.data;
  const planoAlvo =
    parsed.data.plano ?? (grupo.plano === "basic" ? "basic" : "pro");

  let patchGrupo: Record<string, unknown> = {};
  let novoPlano = planoAlvo;

  if (acao === "cortesia") {
    patchGrupo = {
      plano: planoAlvo,
      plano_status: "cortesia",
      trial_ate: null,
      plano_valido_ate: null,
    };
  } else if (acao === "trial_15") {
    novoPlano = "pro";
    patchGrupo = {
      plano: "pro",
      plano_status: "trial",
      trial_ate: new Date(
        agora.getTime() + TRIAL_DIAS_PADRAO * 24 * 60 * 60 * 1000,
      ).toISOString(),
      plano_valido_ate: null,
    };
  } else if (acao === "renovar_30") {
    const novaValidade = calcularNovaValidadeAssinatura(
      grupo.plano_valido_ate,
      30,
      agora,
    );
    patchGrupo = {
      plano: planoAlvo,
      plano_status: "ativo",
      plano_valido_ate: novaValidade,
    };
  } else if (acao === "alterar_plano") {
    patchGrupo = {
      plano: planoAlvo,
    };
  } else if (acao === "bloquear") {
    const ontem = new Date(
      agora.getTime() - 5 * 24 * 60 * 60 * 1000,
    ).toISOString();
    patchGrupo = {
      plano: planoAlvo,
      plano_status: "bloqueado",
      plano_valido_ate: ontem,
    };
  }

  const configAtual =
    grupo.config &&
    typeof grupo.config === "object" &&
    !Array.isArray(grupo.config)
      ? (grupo.config as Record<string, unknown>)
      : {};

  const { error: erroUpdate } = await db
    .from("grupos")
    .update({
      ...patchGrupo,
      config: {
        ...configAtual,
        plano: novoPlano,
      },
    })
    .eq("id", grupoId);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  if (acao === "renovar_30" && registrarPagamento) {
    await db.from("assinaturas_pagamentos").insert({
      grupo_id: grupoId,
      usuario_id: auth.dados.id,
      plano: novoPlano,
      origem: "manual_superadmin",
      status: "approved",
      valor: valorPago ?? PRECOS_PLANOS[novoPlano],
      dias_concedidos: 30,
      aprovado_em: agora.toISOString(),
      observacao: observacao || "Liberação manual pelo Superadmin",
    });
  }

  await registrarLog({
    grupoId,
    usuarioId: auth.dados.id,
    acao: `assinatura_${acao}`,
    entidade: "grupos",
    entidadeId: grupoId,
    antes: {
      plano: grupo.plano,
      plano_status: grupo.plano_status,
      trial_ate: grupo.trial_ate,
      plano_valido_ate: grupo.plano_valido_ate,
    },
    depois: patchGrupo,
  });

  return jsonOk({ ok: true, acao, plano: novoPlano });
}

/**
 * DELETE /api/superadmin/assinaturas/[grupoId]?pagamentoId=...
 * Remove um registro de pagamento manual/pendente (ex.: lançamento de teste) do histórico.
 */
export async function DELETE(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  const { grupoId } = await context.params;
  const url = new URL(request.url);
  const pagamentoId = url.searchParams.get("pagamentoId")?.trim();

  if (!pagamentoId) {
    return jsonErro("Informe pagamentoId.", 400, "validacao");
  }

  const db = getDb();
  const { data: pag, error: errBusca } = await db
    .from("assinaturas_pagamentos")
    .select("id, grupo_id, origem, status, valor, plano")
    .eq("id", pagamentoId)
    .eq("grupo_id", grupoId)
    .maybeSingle();

  if (errBusca) return jsonErro("falha_banco", 500);
  if (!pag) return jsonErro("Registro não encontrado.", 404, "nao_encontrado");

  if (pag.origem !== "manual_superadmin" && pag.status !== "pending") {
    return jsonErro(
      "Apenas lançamentos manuais ou pendentes podem ser removidos.",
      409,
      "nao_permitido",
    );
  }

  const { error: errDel } = await db
    .from("assinaturas_pagamentos")
    .delete()
    .eq("id", pagamentoId);

  if (errDel) return jsonErro("falha_banco", 500);

  await registrarLog({
    grupoId,
    usuarioId: auth.dados.id,
    acao: "assinatura_pagamento_removido",
    entidade: "assinaturas_pagamentos",
    entidadeId: pagamentoId,
    antes: pag,
  });

  return jsonOk({ ok: true });
}
