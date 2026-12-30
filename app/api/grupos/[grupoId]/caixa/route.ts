import { connection } from "next/server";
import { obterPartesNoFuso } from "@/src/domain/tempo";
import { abrirCaixaMesSchema } from "@/src/schemas/caixa";
import {
  buscarHistoricoCaixaGrupo,
  buscarPagamentosPixDoMes,
  calcularResumoVivoCaixaMes,
  type CaixaMesRow,
} from "@/src/server/caixa";
import { getDb } from "@/src/server/db";
import {
  exigirPermissaoAcao,
  exigirPermissaoAlgumaAcao,
  jsonErro,
  jsonOk,
} from "@/src/server/guards";
import { ehModoJogadorSimulado } from "@/src/server/auth/sessao";
import { temPermissaoGestao } from "@/src/domain/permissoes";
import { registrarLog } from "@/src/server/logs";
import {
  obterContextoPlanoGrupo,
  respostaPlanoRestrito,
} from "@/src/server/planos";

/**
 * GET /api/grupos/[grupoId]/caixa?ano=2026&mes=12
 * Somente Fiscal, ADM ou superadmin.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;

  const auth = await exigirPermissaoAlgumaAcao(grupoId, [
    "tela.financeiro",
    "fin.caixa",
    "fin.caixa_excluir",
  ]);
  if (!auth.ok) return auth.resposta;

  const ctxPlano = await obterContextoPlanoGrupo(grupoId);
  if (ctxPlano && !ctxPlano.permissoes.permiteCaixaMensal) {
    return respostaPlanoRestrito(
      "O Caixa Mensal está disponível no plano PRO.",
    );
  }

  const db = getDb();
  const { data: grupo } = await db
    .from("grupos")
    .select("id, nome, fuso")
    .eq("id", grupoId)
    .maybeSingle();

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

  const [{ data: caixaRow }, { data: mesesLista }] = await Promise.all([
    db
      .from("caixa_meses")
      .select(
        "id, grupo_id, ano, mes, status, saldo_inicial, saldo_final, total_pix_fechamento, total_entradas_manuais_fechamento, total_saidas_fechamento, observacao_abertura, observacao_fechamento, aberto_por, aberto_em, fechado_por, fechado_em",
      )
      .eq("grupo_id", grupoId)
      .eq("ano", ano)
      .eq("mes", mes)
      .maybeSingle(),
    db
      .from("caixa_meses")
      .select("id, ano, mes, status, saldo_inicial, saldo_final")
      .eq("grupo_id", grupoId)
      .order("ano", { ascending: false })
      .order("mes", { ascending: false })
      .limit(24),
  ]);

  const ctxPerm = {
    isSuperadmin: auth.dados.usuario.is_superadmin,
    modoJogadorSimulado: ehModoJogadorSimulado(auth.dados.usuario),
    papelAdm: Boolean(auth.dados.membro?.papel_adm),
    papelFiscal: Boolean(auth.dados.membro?.papel_fiscal),
    permissoes: auth.dados.permissoes,
  };
  const podeGerenciarAdm = temPermissaoGestao(ctxPerm, "fin.caixa");
  const podeExcluirQualquerCaixa = temPermissaoGestao(
    ctxPerm,
    "fin.caixa_excluir",
  );
  const permissoesResposta = {
    podeGerenciarAdm,
    podeExcluirQualquerCaixa,
    usuarioAtualId: auth.dados.usuario.id,
  };

  const mesesDisponiveis = (mesesLista ?? []).map((m) => ({
    id: m.id,
    ano: m.ano,
    mes: m.mes,
    status: m.status as "aberto" | "fechado",
    saldo_inicial: Number(m.saldo_inicial),
    saldo_final: m.saldo_final !== null ? Number(m.saldo_final) : null,
  }));

  if (!caixaRow) {
    // Sugere saldo final do último mês fechado anterior ao período selecionado
    const ultimoFechado = mesesDisponiveis.find(
      (m) =>
        m.status === "fechado" &&
        m.saldo_final !== null &&
        (m.ano < ano || (m.ano === ano && m.mes < mes)),
    );

    // Mostra também quantos Pix já existem no mês para o ADM ter visibilidade antes de abrir
    const [pixMes, historicoCaixa] = await Promise.all([
      buscarPagamentosPixDoMes(grupoId, ano, mes, fuso),
      buscarHistoricoCaixaGrupo(grupoId),
    ]);
    const pixValidos = pixMes.filter((p) => !p.contestado && !p.estornado);
    const totalPixPrevisto = Number(
      pixValidos.reduce((acc, p) => acc + p.valor, 0).toFixed(2),
    );

    return jsonOk({
      grupo: { id: grupo.id, nome: grupo.nome, fuso },
      periodo: { ano, mes },
      caixaMes: null,
      resumo: null,
      movimentacoes: [],
      pixDetalhes: [],
      mensalidadesDetalhes: [],
      historicoCaixa,
      sugestaoSaldoInicial: ultimoFechado?.saldo_final ?? 0,
      mesAnteriorFechado: ultimoFechado
        ? { ano: ultimoFechado.ano, mes: ultimoFechado.mes }
        : null,
      pixPrevistoNoMes: {
        total: totalPixPrevisto,
        quantidade: pixValidos.length,
      },
      mesesDisponiveis,
      permissoes: permissoesResposta,
    });
  }

  const caixaTipado: CaixaMesRow = {
    ...caixaRow,
    status: caixaRow.status as "aberto" | "fechado",
    saldo_inicial: Number(caixaRow.saldo_inicial),
    saldo_final:
      caixaRow.saldo_final !== null ? Number(caixaRow.saldo_final) : null,
    total_pix_fechamento:
      caixaRow.total_pix_fechamento !== null
        ? Number(caixaRow.total_pix_fechamento)
        : null,
    total_entradas_manuais_fechamento:
      caixaRow.total_entradas_manuais_fechamento !== null
        ? Number(caixaRow.total_entradas_manuais_fechamento)
        : null,
    total_saidas_fechamento:
      caixaRow.total_saidas_fechamento !== null
        ? Number(caixaRow.total_saidas_fechamento)
        : null,
  };

  const [
    { resumo, movimentacoes, pixDetalhes, mensalidadesDetalhes },
    historicoCaixa,
  ] = await Promise.all([
    calcularResumoVivoCaixaMes(caixaTipado, fuso),
    buscarHistoricoCaixaGrupo(grupoId),
  ]);

  const idsResponsaveis = Array.from(
    new Set(
      [caixaRow.aberto_por, caixaRow.fechado_por].filter(
        (id): id is string => Boolean(id),
      ),
    ),
  );
  let nomesPorId = new Map<string, string>();
  if (idsResponsaveis.length > 0) {
    const { data: usuariosResp } = await db
      .from("usuarios")
      .select("id, nome")
      .in("id", idsResponsaveis);
    nomesPorId = new Map(
      (usuariosResp ?? []).map((u) => [u.id, u.nome as string]),
    );
  }

  return jsonOk({
    grupo: { id: grupo.id, nome: grupo.nome, fuso },
    periodo: { ano, mes },
    caixaMes: {
      ...caixaTipado,
      aberto_por_nome: caixaRow.aberto_por
        ? (nomesPorId.get(caixaRow.aberto_por) ?? null)
        : null,
      fechado_por_nome: caixaRow.fechado_por
        ? (nomesPorId.get(caixaRow.fechado_por) ?? null)
        : null,
    },
    resumo,
    movimentacoes,
    pixDetalhes,
    mensalidadesDetalhes,
    historicoCaixa,
    sugestaoSaldoInicial: caixaTipado.saldo_inicial,
    mesAnteriorFechado: null,
    pixPrevistoNoMes: {
      total: resumo.totalPixMes,
      quantidade: resumo.quantidadePixMes,
    },
    mesesDisponiveis,
    permissoes: permissoesResposta,
  });
}

/**
 * POST /api/grupos/[grupoId]/caixa
 * Abre um mês no caixa (somente ADM ou superadmin).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;

  const auth = await exigirPermissaoAcao(grupoId, "fin.caixa");
  if (!auth.ok) return auth.resposta;

  const ctxPlano = await obterContextoPlanoGrupo(grupoId);
  if (ctxPlano && !ctxPlano.permissoes.permiteCaixaMensal) {
    return respostaPlanoRestrito(
      "O Caixa Mensal está disponível no plano PRO.",
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("corpo_invalido", 400);
  }

  const parsed = abrirCaixaMesSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "Dados inválidos para abrir o mês.",
      400,
    );
  }

  const { ano, mes, saldo_inicial, observacao_abertura } = parsed.data;
  const db = getDb();

  const { data: existente } = await db
    .from("caixa_meses")
    .select("id")
    .eq("grupo_id", grupoId)
    .eq("ano", ano)
    .eq("mes", mes)
    .maybeSingle();

  if (existente) {
    return jsonErro("Este mês já está aberto ou registrado no caixa.", 409);
  }

  const { data: criado, error } = await db
    .from("caixa_meses")
    .insert({
      grupo_id: grupoId,
      ano,
      mes,
      status: "aberto",
      saldo_inicial: Number(saldo_inicial.toFixed(2)),
      observacao_abertura: observacao_abertura?.trim() || null,
      aberto_por: auth.dados.usuario.id,
    })
    .select("id, ano, mes, status, saldo_inicial, aberto_em")
    .single();

  if (error || !criado) {
    return jsonErro("Não foi possível abrir o caixa do mês.", 500);
  }

  await registrarLog({
    grupoId,
    usuarioId: auth.dados.usuario.id,
    acao: "caixa_mes_aberto",
    entidade: "caixa_meses",
    entidadeId: criado.id,
    depois: {
      ano: criado.ano,
      mes: criado.mes,
      saldo_inicial: Number(criado.saldo_inicial),
    },
  });

  return jsonOk({ caixaMes: criado }, 201);
}
