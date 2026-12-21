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
  aberto_em: string;
  fechado_em: string | null;
}

export interface MovimentacaoCaixaItem {
  id: string;
  tipo: "entrada" | "saida";
  categoria: string;
  descricao: string;
  valor: number;
  data_movimentacao: string;
  criado_em: string;
  criado_por_nome: string | null;
}

export interface SaldoPublicoGrupo {
  ano: number;
  mes: number;
  status: "aberto" | "fechado";
  saldoAtual: number;
}

export async function buscarPagamentosPixDoMes(
  grupoId: string,
  ano: number,
  mes: number,
  fuso: string,
): Promise<
  Array<{
    valor: number;
    contestado: boolean;
    estornado: boolean;
    origem: "manual" | "mercadopago";
    valor_bruto_mp: number | null;
    taxa_mp: number;
  }>
> {
  const db = getDb();
  const { inicioIso, fimIso } = calcularIntervaloMesNoFuso(ano, mes, fuso);

  const { data } = await db
    .from("pagamentos")
    .select(
      "valor, contestado, estornado, origem, valor_bruto_mp, taxa_mp, data_hora_pix, inscricoes!inner(jogos!inner(grupo_id))",
    )
    .eq("inscricoes.jogos.grupo_id", grupoId)
    .gte("data_hora_pix", inicioIso)
    .lt("data_hora_pix", fimIso);

  return (data ?? []).map((p) => ({
    valor: Number(p.valor),
    contestado: Boolean(p.contestado),
    estornado: Boolean(p.estornado),
    origem: p.origem === "mercadopago" ? "mercadopago" : "manual",
    valor_bruto_mp:
      p.valor_bruto_mp !== null && p.valor_bruto_mp !== undefined
        ? Number(p.valor_bruto_mp)
        : null,
    taxa_mp: Number(p.taxa_mp ?? 0),
  }));
}

export async function buscarMensalidadesPagasDoMes(
  grupoId: string,
  ano: number,
  mes: number,
): Promise<Array<{ valor: number }>> {
  const db = getDb();
  const { data } = await db
    .from("mensalidades_membros")
    .select("valor")
    .eq("grupo_id", grupoId)
    .eq("ano", ano)
    .eq("mes", mes)
    .eq("status", "pago");

  return (data ?? []).map((m) => ({
    valor: Number(m.valor) || 0,
  }));
}

export async function calcularResumoVivoCaixaMes(
  caixaMes: CaixaMesRow,
  fuso: string,
): Promise<{
  resumo: ResumoCaixaMes;
  movimentacoes: MovimentacaoCaixaItem[];
}> {
  const db = getDb();

  const [pagamentosPix, mensalidadesPagas, movsResult] = await Promise.all([
    buscarPagamentosPixDoMes(caixaMes.grupo_id, caixaMes.ano, caixaMes.mes, fuso),
    buscarMensalidadesPagasDoMes(caixaMes.grupo_id, caixaMes.ano, caixaMes.mes),
    db
      .from("caixa_movimentacoes")
      .select(
        "id, tipo, categoria, descricao, valor, data_movimentacao, criado_em, usuarios(nome)",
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
        criado_em: m.criado_em,
        criado_por_nome: u?.nome ?? null,
      };
    },
  );

  const resumo = calcularResumoCaixaMes({
    saldoInicial: Number(caixaMes.saldo_inicial),
    pagamentosPix,
    mensalidadesPagas,
    movimentacoes,
  });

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
    };
  }

  return { resumo, movimentacoes };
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
