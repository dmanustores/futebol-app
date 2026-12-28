import "server-only";
import {
  calcularIntervaloMesNoFuso,
  calcularResumoCaixaMes,
  type ResumoCaixaMes,
} from "@/src/domain/caixa";
import { getDb } from "@/src/server/db";

export interface CaixaMesRow {
  id: string;
  grupo_id: string;
  ano: number;
  mes: number;
  status: "aberto" | "fechado";
  saldo_inicial: number;
  saldo_final: number | null;
  total_pix_fechamento: number | null;
  total_entradas_manuais_fechamento: number | null;
  total_saidas_fechamento: number | null;
  observacao_abertura: string | null;
  observacao_fechamento: string | null;
  aberto_por?: string | null;
  aberto_em: string;
  fechado_por?: string | null;
  fechado_em: string | null;
}

export interface EntradaPixCaixaDetalhe {
  id: string;
  jogadorNome: string;
  valor: number;
  origem: "manual" | "mercadopago";
  valorBrutoMp: number | null;
  taxaMp: number;
  dataHora: string;
  dataJogo: string | null;
}

export interface EntradaMensalidadeCaixaDetalhe {
  id: string;
  jogadorNome: string;
  valor: number;
  formaPagamento: string | null;
  origem: "manual" | "mercadopago";
  pagoEm: string | null;
}

export interface MovimentacaoCaixaItem {
  id: string;
  tipo: "entrada" | "saida";
  categoria: string;
  descricao: string;
  valor: number;
  data_movimentacao: string;
  hora_movimentacao?: string | null;
  criado_por?: string | null;
  criado_em: string;
  criado_por_nome: string | null;
}

export interface HistoricoCaixaItem {
  id: string;
  acao: string;
  entidade: string;
  usuarioNome: string | null;
  antes: Record<string, unknown> | null;
  depois: Record<string, unknown> | null;
  criado_em: string;
}

export interface SaldoPublicoGrupo {
  ano: number;
  mes: number;
  status: "aberto" | "fechado";
  saldoAtual: number;
}

function extrairNomeJogadorRelacao(relacao: unknown): string {
  const membro = Array.isArray(relacao) ? relacao[0] : relacao;
  if (!membro || typeof membro !== "object") return "Jogador";
  const m = membro as {
    apelido?: string | null;
    usuarios?: { nome?: string | null } | Array<{ nome?: string | null }> | null;
  };
  if (m.apelido?.trim()) return m.apelido.trim();
  const usuario = Array.isArray(m.usuarios) ? m.usuarios[0] : m.usuarios;
  if (usuario?.nome?.trim()) return usuario.nome.trim();
  return "Jogador";
}

export async function buscarPagamentosPixDoMes(
  grupoId: string,
  ano: number,
  mes: number,
  fuso: string,
): Promise<
  Array<{
    id: string;
    valor: number;
    contestado: boolean;
    estornado: boolean;
    origem: "manual" | "mercadopago";
    valor_bruto_mp: number | null;
    taxa_mp: number;
    dataHora: string;
    dataJogo: string | null;
    jogadorNome: string;
  }>
> {
  const db = getDb();
  const { inicioIso, fimIso } = calcularIntervaloMesNoFuso(ano, mes, fuso);

  const { data, error } = await db
    .from("pagamentos")
    .select(
      "id, valor, contestado, estornado, origem, valor_bruto_mp, taxa_mp, data_hora_pix, inscricoes!inner(membro_id, eh_convidado, convidado_nome, jogos!inner(grupo_id, data_hora))",
    )
    .eq("inscricoes.jogos.grupo_id", grupoId)
    .gte("data_hora_pix", inicioIso)
    .lt("data_hora_pix", fimIso)
    .order("data_hora_pix", { ascending: false });

  if (error) {
    console.error("[caixa] Erro ao buscar pagamentos Pix do mês:", error);
    throw new Error(`Falha ao consultar pagamentos Pix do mês: ${error.message}`);
  }

  const rows = data ?? [];
  const membroIds = Array.from(
    new Set(
      rows
        .map((p) => {
          const insc = Array.isArray(p.inscricoes)
            ? p.inscricoes[0]
            : p.inscricoes;
          return insc?.membro_id as string | null | undefined;
        })
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const nomePorMembroId = new Map<string, string>();
  if (membroIds.length > 0) {
    const { data: membrosData } = await db
      .from("membros")
      .select("id, apelido, usuarios(nome)")
      .in("id", membroIds);
    for (const m of membrosData ?? []) {
      nomePorMembroId.set(m.id as string, extrairNomeJogadorRelacao(m));
    }
  }

  return rows.map((p) => {
    const insc = Array.isArray(p.inscricoes) ? p.inscricoes[0] : p.inscricoes;
    const jogo = insc
      ? Array.isArray(insc.jogos)
        ? insc.jogos[0]
        : insc.jogos
      : null;
    const membroId = insc?.membro_id as string | null | undefined;
    const nomeJogador =
      insc?.eh_convidado && insc?.convidado_nome
        ? String(insc.convidado_nome)
        : membroId
          ? (nomePorMembroId.get(membroId) ?? "Jogador")
          : "Jogador";
    return {
      id: p.id,
      valor: Number(p.valor),
      contestado: Boolean(p.contestado),
      estornado: Boolean(p.estornado),
      origem: p.origem === "mercadopago" ? "mercadopago" : "manual",
      valor_bruto_mp:
        p.valor_bruto_mp !== null && p.valor_bruto_mp !== undefined
          ? Number(p.valor_bruto_mp)
          : null,
      taxa_mp: Number(p.taxa_mp ?? 0),
      dataHora: p.data_hora_pix,
      dataJogo: jogo?.data_hora ?? null,
      jogadorNome: nomeJogador,
    };
  });
}

export async function buscarMensalidadesPagasDoMes(
  grupoId: string,
  ano: number,
  mes: number,
): Promise<
  Array<{
    id: string;
    valor: number;
    formaPagamento: string | null;
    origem: "manual" | "mercadopago";
    pagoEm: string | null;
    jogadorNome: string;
  }>
> {
  const db = getDb();
  const { data } = await db
    .from("mensalidades_membros")
    .select(
      "id, valor, forma_pagamento, origem, pago_em, membros(apelido, usuarios(nome))",
    )
    .eq("grupo_id", grupoId)
    .eq("ano", ano)
    .eq("mes", mes)
    .eq("status", "pago")
    .order("pago_em", { ascending: false, nullsFirst: false });

  return (data ?? []).map((m) => ({
    id: m.id,
    valor: Number(m.valor) || 0,
    formaPagamento: m.forma_pagamento ?? null,
    origem: m.origem === "mercadopago" ? "mercadopago" : "manual",
    pagoEm: m.pago_em ?? null,
    jogadorNome: extrairNomeJogadorRelacao(m.membros),
  }));
}

export async function calcularResumoVivoCaixaMes(
  caixaMes: CaixaMesRow,
  fuso: string,
): Promise<{
  resumo: ResumoCaixaMes;
  movimentacoes: MovimentacaoCaixaItem[];
  pixDetalhes: EntradaPixCaixaDetalhe[];
  mensalidadesDetalhes: EntradaMensalidadeCaixaDetalhe[];
}> {
  const db = getDb();

  const [pagamentosPix, mensalidadesPagas, movsResult] = await Promise.all([
    buscarPagamentosPixDoMes(caixaMes.grupo_id, caixaMes.ano, caixaMes.mes, fuso),
    buscarMensalidadesPagasDoMes(caixaMes.grupo_id, caixaMes.ano, caixaMes.mes),
    db
      .from("caixa_movimentacoes")
      .select(
        "id, tipo, categoria, descricao, valor, data_movimentacao, hora_movimentacao, criado_por, criado_em, usuarios(nome)",
      )
      .eq("caixa_mes_id", caixaMes.id)
      .order("data_movimentacao", { ascending: false })
      .order("criado_em", { ascending: false }),
  ]);

  const movimentacoes: MovimentacaoCaixaItem[] = (movsResult.data ?? []).map(
    (m) => {
      const u = Array.isArray(m.usuarios) ? m.usuarios[0] : m.usuarios;
      return {
        id: m.id,
        tipo: m.tipo as "entrada" | "saida",
        categoria: m.categoria,
        descricao: m.descricao,
        valor: Number(m.valor),
        data_movimentacao: m.data_movimentacao,
        hora_movimentacao: m.hora_movimentacao ?? null,
        criado_por: m.criado_por ?? null,
        criado_em: m.criado_em,
        criado_por_nome: u?.nome ?? null,
      };
    },
  );

  const resumo = calcularResumoCaixaMes({
    saldoInicial: Number(caixaMes.saldo_inicial),
    abertoEmIso: caixaMes.aberto_em,
    fuso,
    pagamentosPix,
    mensalidadesPagas,
    movimentacoes,
  });

  const pixDetalhes: EntradaPixCaixaDetalhe[] = pagamentosPix
    .filter((p) => !p.contestado && !p.estornado)
    .map((p) => ({
      id: p.id,
      jogadorNome: p.jogadorNome,
      valor: p.valor,
      origem: p.origem,
      valorBrutoMp: p.valor_bruto_mp,
      taxaMp: p.taxa_mp,
      dataHora: p.dataHora,
      dataJogo: p.dataJogo,
    }));

  const mensalidadesDetalhes: EntradaMensalidadeCaixaDetalhe[] =
    mensalidadesPagas.map((m) => ({
      id: m.id,
      jogadorNome: m.jogadorNome,
      valor: m.valor,
      formaPagamento: m.formaPagamento,
      origem: m.origem,
      pagoEm: m.pagoEm,
    }));

  if (caixaMes.status === "fechado" && caixaMes.saldo_final !== null) {
    const totalPixFech = Number(caixaMes.total_pix_fechamento ?? resumo.totalPixMes);
    const totalEntManFech = Number(
      caixaMes.total_entradas_manuais_fechamento ?? resumo.totalEntradasManuais,
    );
    const totalSaidasFech = Number(
      caixaMes.total_saidas_fechamento ?? resumo.totalSaidas,
    );
    return {
      resumo: {
        saldoInicial: Number(caixaMes.saldo_inicial),
        totalPixMes: totalPixFech,
        quantidadePixMes: resumo.quantidadePixMes,
        totalPixManualMes: resumo.totalPixManualMes,
        quantidadePixManualMes: resumo.quantidadePixManualMes,
        totalMercadoPagoBrutoMes: resumo.totalMercadoPagoBrutoMes,
        totalMercadoPagoTaxaMes: resumo.totalMercadoPagoTaxaMes,
        totalMercadoPagoLiquidoMes: resumo.totalMercadoPagoLiquidoMes,
        quantidadeMercadoPagoMes: resumo.quantidadeMercadoPagoMes,
        totalMensalidadesMes: resumo.totalMensalidadesMes,
        quantidadeMensalidadesMes: resumo.quantidadeMensalidadesMes,
        totalEntradasManuais: totalEntManFech,
        totalEntradas: Number(
          (totalPixFech + resumo.totalMensalidadesMes + totalEntManFech).toFixed(2),
        ),
        totalSaidas: totalSaidasFech,
        saldoAtual: Number(caixaMes.saldo_final),
      },
      movimentacoes,
      pixDetalhes,
      mensalidadesDetalhes,
    };
  }

  return { resumo, movimentacoes, pixDetalhes, mensalidadesDetalhes };
}

/**
 * Retorna apenas o saldo atual do caixa do grupo (para exibição pública aos membros no Início).
 */
export async function obterSaldoPublicoGrupo(
  grupoId: string,
  fuso = "America/Sao_Paulo",
): Promise<SaldoPublicoGrupo | null> {
  const db = getDb();

  const { data: ultimoMes } = await db
    .from("caixa_meses")
    .select(
      "id, grupo_id, ano, mes, status, saldo_inicial, saldo_final, total_pix_fechamento, total_entradas_manuais_fechamento, total_saidas_fechamento, observacao_abertura, observacao_fechamento, aberto_em, fechado_em",
    )
    .eq("grupo_id", grupoId)
    .order("ano", { ascending: false })
    .order("mes", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!ultimoMes) return null;

  const row: CaixaMesRow = {
    ...ultimoMes,
    status: ultimoMes.status as "aberto" | "fechado",
    saldo_inicial: Number(ultimoMes.saldo_inicial),
    saldo_final:
      ultimoMes.saldo_final !== null ? Number(ultimoMes.saldo_final) : null,
    total_pix_fechamento:
      ultimoMes.total_pix_fechamento !== null
        ? Number(ultimoMes.total_pix_fechamento)
        : null,
    total_entradas_manuais_fechamento:
      ultimoMes.total_entradas_manuais_fechamento !== null
        ? Number(ultimoMes.total_entradas_manuais_fechamento)
        : null,
    total_saidas_fechamento:
      ultimoMes.total_saidas_fechamento !== null
        ? Number(ultimoMes.total_saidas_fechamento)
        : null,
  };

  if (row.status === "fechado" && row.saldo_final !== null) {
    return {
      ano: row.ano,
      mes: row.mes,
      status: "fechado",
      saldoAtual: row.saldo_final,
    };
  }

  const { resumo } = await calcularResumoVivoCaixaMes(row, fuso);
  return {
    ano: row.ano,
    mes: row.mes,
    status: "aberto",
    saldoAtual: resumo.saldoAtual,
  };
}

export async function buscarHistoricoCaixaGrupo(
  grupoId: string,
): Promise<HistoricoCaixaItem[]> {
  const db = getDb();
  const { data } = await db
    .from("logs")
    .select("id, acao, entidade, usuario_id, antes, depois, criado_em")
    .eq("grupo_id", grupoId)
    .in("entidade", ["caixa_meses", "caixa_movimentacoes"])
    .order("criado_em", { ascending: false })
    .limit(40);

  const rows = data ?? [];
  const usuarioIds = Array.from(
    new Set(
      rows.map((r) => r.usuario_id).filter((id): id is string => Boolean(id)),
    ),
  );
  const nomesPorId = new Map<string, string>();
  if (usuarioIds.length > 0) {
    const { data: usuarios } = await db
      .from("usuarios")
      .select("id, nome")
      .in("id", usuarioIds);
    for (const u of usuarios ?? []) {
      nomesPorId.set(u.id, u.nome);
    }
  }

  return rows.map((r) => ({
    id: r.id,
    acao: r.acao,
    entidade: r.entidade,
    usuarioNome: r.usuario_id ? (nomesPorId.get(r.usuario_id) ?? null) : null,
    antes:
      r.antes && typeof r.antes === "object"
        ? (r.antes as Record<string, unknown>)
        : null,
    depois:
      r.depois && typeof r.depois === "object"
        ? (r.depois as Record<string, unknown>)
        : null,
    criado_em: r.criado_em,
  }));
}
