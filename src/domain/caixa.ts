import { criarDataNoFuso } from "./tempo.ts";

export const CATEGORIAS_SAIDA = [
  { valor: "aluguel_campo", label: "Aluguel do campo / quadra" },
  { valor: "material", label: "Bola / colete / material" },
  { valor: "arbitragem", label: "Arbitragem" },
  { valor: "confraternizacao", label: "Bebida / confraternização" },
  { valor: "estorno", label: "Estorno / devolução" },
  { valor: "outros", label: "Outras saídas" },
] as const;

export const CATEGORIAS_ENTRADA = [
  { valor: "pagamento_local", label: "Pagamento no local (dinheiro/cartão)" },
  { valor: "mensalidade", label: "Mensalidade / avulso" },
  { valor: "sobra_caixa", label: "Sobra / reforço de caixa" },
  { valor: "patrocinio", label: "Patrocínio / apoio" },
  { valor: "outros", label: "Outras entradas" },
] as const;

export const TODAS_CATEGORIAS_CAIXA = [
  ...CATEGORIAS_SAIDA,
  ...CATEGORIAS_ENTRADA,
] as const;

const MAPA_LABELS_CATEGORIA: Record<string, string> = Object.fromEntries(
  TODAS_CATEGORIAS_CAIXA.map((c) => [c.valor, c.label]),
);

export function obterLabelCategoriaCaixa(categoria: string): string {
  return MAPA_LABELS_CATEGORIA[categoria] ?? categoria;
}

const NOMES_MESES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

export function formatarMesReferencia(ano: number, mes: number): string {
  const nome = NOMES_MESES[mes - 1] ?? String(mes).padStart(2, "0");
  return `${nome}/${ano}`;
}

export function navegarMes(
  ano: number,
  mes: number,
  delta: number,
): { ano: number; mes: number } {
  const totalMeses = ano * 12 + (mes - 1) + delta;
  const novoAno = Math.floor(totalMeses / 12);
  const novoMes = (totalMeses % 12) + 1;
  return { ano: novoAno, mes: novoMes };
}

/**
 * Retorna os limites UTC [inicioIso, fimIso) correspondentes ao mês civil (ano, mes)
 * no fuso horário do grupo.
 */
export function calcularIntervaloMesNoFuso(
  ano: number,
  mes: number,
  fuso = "America/Sao_Paulo",
): { inicioIso: string; fimIso: string } {
  const inicio = criarDataNoFuso(ano, mes, 1, 0, 0, fuso);
  const prox = navegarMes(ano, mes, 1);
  const fim = criarDataNoFuso(prox.ano, prox.mes, 1, 0, 0, fuso);
  return {
    inicioIso: inicio.toISOString(),
    fimIso: fim.toISOString(),
  };
}

export interface ResumoCaixaMes {
  saldoInicial: number;
  totalPixMes: number;
  quantidadePixMes: number;
  totalPixManualMes: number;
  quantidadePixManualMes: number;
  totalMercadoPagoBrutoMes: number;
  totalMercadoPagoTaxaMes: number;
  totalMercadoPagoLiquidoMes: number;
  quantidadeMercadoPagoMes: number;
  totalMensalidadesMes: number;
  quantidadeMensalidadesMes: number;
  totalEntradasManuais: number;
  totalEntradas: number;
  totalSaidas: number;
  saldoAtual: number;
}

function arredondarMoeda(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

export function calcularTimestampMovimentacaoManual(params: {
  data_movimentacao: string;
  hora_movimentacao?: string | null;
  criado_em: string;
  fuso?: string;
}): number {
  const fuso = params.fuso || "America/Sao_Paulo";
  const partesData = params.data_movimentacao.split("-").map(Number);
  const horaTrim = params.hora_movimentacao?.trim();

  if (
    partesData.length === 3 &&
    partesData.every((n) => Number.isFinite(n)) &&
    horaTrim &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(horaTrim)
  ) {
    const [hh, mm] = horaTrim.split(":").map(Number);
    return criarDataNoFuso(
      partesData[0],
      partesData[1],
      partesData[2],
      hh,
      mm,
      fuso,
    ).getTime();
  }

  const criadoMs = Date.parse(params.criado_em);
  if (!Number.isNaN(criadoMs)) {
    try {
      const dataCriacaoNoFuso = new Intl.DateTimeFormat("en-CA", {
        timeZone: fuso,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date(criadoMs));
      if (dataCriacaoNoFuso === params.data_movimentacao) {
        return criadoMs;
      }
    } catch {
      // fallback abaixo
    }
  }

  if (partesData.length === 3 && partesData.every((n) => Number.isFinite(n))) {
    return criarDataNoFuso(
      partesData[0],
      partesData[1],
      partesData[2],
      12,
      0,
      fuso,
    ).getTime();
  }

  return Number.isNaN(criadoMs) ? 0 : criadoMs;
}

export function calcularResumoCaixaMes(params: {
  saldoInicial: number;
  abertoEmIso?: string | null;
  fuso?: string;
  pagamentosPix: Array<{
    valor: number;
    contestado: boolean;
    estornado: boolean;
    origem?: "manual" | "mercadopago";
    valor_bruto_mp?: number | null;
    taxa_mp?: number;
    dataHora?: string;
    data_hora_pix?: string;
  }>;
  mensalidadesPagas?: Array<{
    valor: number;
    pagoEm?: string | null;
    pago_em?: string | null;
  }>;
  movimentacoes: Array<{
    tipo: "entrada" | "saida";
    valor: number;
    data_movimentacao?: string;
    hora_movimentacao?: string | null;
    criado_em?: string;
  }>;
}): ResumoCaixaMes {
  const saldoInicial = arredondarMoeda(Number(params.saldoInicial) || 0);
  const abertoEmMs = params.abertoEmIso ? Date.parse(params.abertoEmIso) : NaN;
  const filtrarPorAbertura = Number.isFinite(abertoEmMs);

  let totalPixMes = 0;
  let quantidadePixMes = 0;
  let totalPixManualMes = 0;
  let quantidadePixManualMes = 0;
  let totalMercadoPagoBrutoMes = 0;
  let totalMercadoPagoTaxaMes = 0;
  let totalMercadoPagoLiquidoMes = 0;
  let quantidadeMercadoPagoMes = 0;

  for (const p of params.pagamentosPix) {
    if (p.contestado || p.estornado) continue;
    if (filtrarPorAbertura) {
      const dh = p.dataHora ?? p.data_hora_pix;
      const ms = dh ? Date.parse(dh) : NaN;
      if (Number.isFinite(ms) && ms < abertoEmMs) continue;
    }
    const v = Number(p.valor) || 0;
    totalPixMes += v;
    quantidadePixMes += 1;

    if (p.origem === "mercadopago") {
      totalMercadoPagoLiquidoMes += v;
      totalMercadoPagoBrutoMes += Number(p.valor_bruto_mp ?? v) || 0;
      totalMercadoPagoTaxaMes += Number(p.taxa_mp ?? 0) || 0;
      quantidadeMercadoPagoMes += 1;
    } else {
      totalPixManualMes += v;
      quantidadePixManualMes += 1;
    }
  }

  let totalMensalidadesMes = 0;
  let quantidadeMensalidadesMes = 0;
  for (const m of params.mensalidadesPagas ?? []) {
    if (filtrarPorAbertura) {
      const dh = m.pagoEm ?? m.pago_em;
      const ms = dh ? Date.parse(dh) : NaN;
      if (Number.isFinite(ms) && ms < abertoEmMs) continue;
    }
    totalMensalidadesMes += Number(m.valor) || 0;
    quantidadeMensalidadesMes += 1;
  }

  let totalEntradasManuais = 0;
  let totalSaidas = 0;
  for (const m of params.movimentacoes) {
    if (filtrarPorAbertura && m.data_movimentacao && m.criado_em) {
      const ms = calcularTimestampMovimentacaoManual({
        data_movimentacao: m.data_movimentacao,
        hora_movimentacao: m.hora_movimentacao,
        criado_em: m.criado_em,
        fuso: params.fuso,
      });
      if (ms > 0 && ms < abertoEmMs) continue;
    }
    const v = Number(m.valor) || 0;
    if (m.tipo === "entrada") {
      totalEntradasManuais += v;
    } else if (m.tipo === "saida") {
      totalSaidas += v;
    }
  }

  totalPixMes = arredondarMoeda(totalPixMes);
  totalPixManualMes = arredondarMoeda(totalPixManualMes);
  totalMercadoPagoBrutoMes = arredondarMoeda(totalMercadoPagoBrutoMes);
  totalMercadoPagoTaxaMes = arredondarMoeda(totalMercadoPagoTaxaMes);
  totalMercadoPagoLiquidoMes = arredondarMoeda(totalMercadoPagoLiquidoMes);
  totalMensalidadesMes = arredondarMoeda(totalMensalidadesMes);
  totalEntradasManuais = arredondarMoeda(totalEntradasManuais);
  totalSaidas = arredondarMoeda(totalSaidas);

  const totalEntradas = arredondarMoeda(
    totalPixMes + totalMensalidadesMes + totalEntradasManuais,
  );
  const saldoAtual = arredondarMoeda(saldoInicial + totalEntradas - totalSaidas);

  return {
    saldoInicial,
    totalPixMes,
    quantidadePixMes,
    totalPixManualMes,
    quantidadePixManualMes,
    totalMercadoPagoBrutoMes,
    totalMercadoPagoTaxaMes,
    totalMercadoPagoLiquidoMes,
    quantidadeMercadoPagoMes,
    totalMensalidadesMes,
    quantidadeMensalidadesMes,
    totalEntradasManuais,
    totalEntradas,
    totalSaidas,
    saldoAtual,
  };
}

export interface PendenciasMesesCaixa {
  mesAnteriorAberto: { ano: number; mes: number } | null;
  mesAtualNaoAberto: { ano: number; mes: number } | null;
}

/**
 * Avalia, usando apenas a lista de meses disponíveis no caixa, se o mês anterior
 * ainda está aberto ou se o mês corrente ainda não foi aberto pelo ADM.
 */
export function avaliarPendenciasMesesCaixa(params: {
  mesesDisponiveis: Array<{
    ano: number;
    mes: number;
    status: "aberto" | "fechado";
  }>;
  anoAtual: number;
  mesAtual: number;
}): PendenciasMesesCaixa {
  const { mesesDisponiveis, anoAtual, mesAtual } = params;
  const anterior = navegarMes(anoAtual, mesAtual, -1);

  const registroAnterior = mesesDisponiveis.find(
    (m) => m.ano === anterior.ano && m.mes === anterior.mes,
  );
  const registroAtual = mesesDisponiveis.find(
    (m) => m.ano === anoAtual && m.mes === mesAtual,
  );

  return {
    mesAnteriorAberto:
      registroAnterior?.status === "aberto" ? anterior : null,
    mesAtualNaoAberto: !registroAtual ? { ano: anoAtual, mes: mesAtual } : null,
  };
}
