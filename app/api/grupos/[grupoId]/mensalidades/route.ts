import { connection } from "next/server";
import { z } from "zod";
import { obterPartesNoFuso } from "@/src/domain/tempo";
import { extrairConfigGrupo } from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import {
  exigirPermissaoAcao,
  exigirPermissaoAlgumaAcao,
  jsonErro,
  jsonOk,
} from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import {
  obterContextoPlanoGrupo,
  respostaPlanoRestrito,
} from "@/src/server/planos";

const registrarMensalidadeSchema = z.object({
  membro_id: z.string().uuid("Membro inválido."),
  ano: z.number().int().min(2020).max(2100),
  mes: z.number().int().min(1).max(12),
  status: z.enum(["pendente", "pago", "isento"]),
  forma_pagamento: z.enum(["pix", "dinheiro", "cartao"]).nullable().optional(),
  valor: z.number().min(0).max(2000).optional(),
  observacao: z.string().trim().max(200).nullable().optional(),
});

/**
 * GET /api/grupos/[grupoId]/mensalidades?ano=2026&mes=12
 * Lista todos os mensalistas ativos do grupo e o status da mensalidade na competência.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;

  const auth = await exigirPermissaoAcao(grupoId, "tela.financeiro");
  if (!auth.ok) return auth.resposta;

  const ctxPlano = await obterContextoPlanoGrupo(grupoId);
  if (ctxPlano && !ctxPlano.permissoes.permiteMensalistas) {
    return respostaPlanoRestrito(
      "Mensalistas estão disponíveis no plano PRO.",
    );
  }

  const db = getDb();
  const { data: grupo, error: erroGrupo } = await db
    .from("grupos")
    .select("id, fuso, config")
    .eq("id", grupoId)
    .maybeSingle();

  if (erroGrupo) return jsonErro("falha_banco", 500);
  if (!grupo) return jsonErro("grupo_nao_encontrado", 404);

  const fuso = grupo.fuso || "America/Sao_Paulo";
  const agoraPartes = obterPartesNoFuso(new Date(), fuso);
  const url = new URL(request.url);
  const anoParam = Number(url.searchParams.get("ano"));
  const mesParam = Number(url.searchParams.get("mes"));

  const ano =
    Number.isInteger(anoParam) && anoParam >= 2020 && anoParam <= 2100
      ? anoParam
      : agoraPartes.ano;
  const mes =
    Number.isInteger(mesParam) && mesParam >= 1 && mesParam <= 12
      ? mesParam
      : agoraPartes.mes;

  const cfg = extrairConfigGrupo(grupo.config);

  const [{ data: mensalistas, error: erroMembros }, { data: registros, error: erroReg }] =
    await Promise.all([
      db
        .from("membros")
        .select("id, apelido, posicao, tipo_cobranca, usuarios!inner(nome)")
        .eq("grupo_id", grupoId)
        .eq("status", "ativo")
        .eq("tipo_cobranca", "mensalista")
        .order("apelido", { ascending: true }),
      db
        .from("mensalidades_membros")
        .select(
          "id, membro_id, valor, status, forma_pagamento, codigo_transacao, observacao, pago_em",
        )
        .eq("grupo_id", grupoId)
        .eq("ano", ano)
        .eq("mes", mes),
    ]);

  if (erroMembros || erroReg) return jsonErro("falha_banco", 500);

  const mapaReg = new Map((registros ?? []).map((r) => [r.membro_id, r]));
  const valorPadrao = cfg.valor_mensalidade ?? 0;

  const itens = (mensalistas ?? []).map((m) => {
    const reg = mapaReg.get(m.id);
    const u = Array.isArray(m.usuarios) ? m.usuarios[0] : m.usuarios;
    return {
      membro_id: m.id,
      apelido: m.apelido,
      nome: u?.nome ?? m.apelido,
      posicao: m.posicao,
      mensalidade_id: reg?.id ?? null,
      valor: reg ? Number(reg.valor) : valorPadrao,
      status: (reg?.status ?? "pendente") as "pendente" | "pago" | "isento",
      forma_pagamento: reg?.forma_pagamento ?? null,
      observacao: reg?.observacao ?? null,
      pago_em: reg?.pago_em ?? null,
    };
  });

  const pagos = itens.filter((i) => i.status === "pago");
  const isentos = itens.filter((i) => i.status === "isento");
  const pendentes = itens.filter((i) => i.status === "pendente");

  return jsonOk({
    ano,
    mes,
    mensalidade_ativa: Boolean(cfg.mensalidade_ativa),
    valor_mensalidade: valorPadrao,
    dia_vencimento_mensalidade: cfg.dia_vencimento_mensalidade ?? 10,
    resumo: {
      totalMensalistas: itens.length,
      pagos: pagos.length,
      isentos: isentos.length,
      pendentes: pendentes.length,
      totalArrecadado: Number(
        pagos.reduce((acc, i) => acc + Number(i.valor || 0), 0).toFixed(2),
      ),
    },
    itens,
  });
}

/**
 * POST /api/grupos/[grupoId]/mensalidades
 * Registra quitação, isenção ou estorno (volta para pendente) da mensalidade de um membro no mês.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  const { grupoId } = await context.params;

  const auth = await exigirPermissaoAlgumaAcao(grupoId, [
    "fin.aprovar_pix",
    "fin.caixa",
  ]);
  if (!auth.ok) return auth.resposta;

  const ctxPlano = await obterContextoPlanoGrupo(grupoId);
  if (ctxPlano && !ctxPlano.permissoes.permiteMensalistas) {
    return respostaPlanoRestrito(
      "Mensalistas estão disponíveis no plano PRO.",
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = registrarMensalidadeSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const { membro_id, ano, mes, status, forma_pagamento, valor, observacao } =
    parsed.data;

  const db = getDb();
  const [{ data: grupo }, { data: membro }] = await Promise.all([
    db.from("grupos").select("id, config").eq("id", grupoId).maybeSingle(),
    db
      .from("membros")
      .select("id, apelido, tipo_cobranca, status")
      .eq("id", membro_id)
      .eq("grupo_id", grupoId)
      .maybeSingle(),
  ]);

  if (!grupo) return jsonErro("grupo_nao_encontrado", 404);
  if (!membro) return jsonErro("membro_nao_encontrado", 404);

  const cfg = extrairConfigGrupo(grupo.config);
  const valorFinal =
    typeof valor === "number" ? valor : (cfg.valor_mensalidade ?? 0);

  if (status === "pago" && valorFinal <= 0) {
    return jsonErro(
      "Defina um valor maior que zero para registrar o pagamento da mensalidade.",
      400,
      "valor_invalido",
    );
  }

  const agoraIso = new Date().toISOString();
  const payload = {
    grupo_id: grupoId,
    membro_id,
    ano,
    mes,
    valor: status === "isento" ? 0 : valorFinal,
    status,
    forma_pagamento: status === "pago" ? (forma_pagamento ?? "pix") : null,
    observacao: observacao ?? null,
    pago_em: status === "pago" ? agoraIso : null,
    registrado_por: auth.dados.usuario.id,
    atualizado_em: agoraIso,
  };

  const { data: salvo, error: erroUpsert } = await db
    .from("mensalidades_membros")
    .upsert(payload, { onConflict: "grupo_id,membro_id,ano,mes" })
    .select("id, status, valor, forma_pagamento, pago_em")
    .single();

  if (erroUpsert || !salvo) {
    return jsonErro("falha_banco", 500);
  }

  await registrarLog({
    grupoId,
    usuarioId: auth.dados.usuario.id,
    acao: `mensalidade.${status}`,
    entidade: "mensalidade",
    entidadeId: salvo.id,
    depois: {
      membro_id,
      apelido: membro.apelido,
      ano,
      mes,
      valor: Number(salvo.valor),
      forma_pagamento: salvo.forma_pagamento,
    },
  });

  return jsonOk({ mensalidade: salvo });
}
