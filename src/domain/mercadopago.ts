export const TAXA_PIX_MP_PADRAO = 0.0099;

function arredondarMoeda(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

export function calcularValorComTaxaMp(
  valorBase: number,
  taxaModo: "absorver" | "repassar",
  percentual = TAXA_PIX_MP_PADRAO,
): {
  valorBase: number;
  valorCobrado: number;
  taxaEstimada: number;
  valorLiquidoEstimado: number;
} {
  const base = arredondarMoeda(Math.max(0, valorBase));
  if (base <= 0) {
    return {
      valorBase: 0,
      valorCobrado: 0,
      taxaEstimada: 0,
      valorLiquidoEstimado: 0,
    };
  }

  if (taxaModo === "repassar" && percentual > 0 && percentual < 0.5) {
    const valorCobrado = arredondarMoeda(base / (1 - percentual));
    const taxaEstimada = arredondarMoeda(valorCobrado - base);
    return {
      valorBase: base,
      valorCobrado,
      taxaEstimada,
      valorLiquidoEstimado: base,
    };
  }

  const taxaEstimada = arredondarMoeda(base * percentual);
  const valorLiquidoEstimado = arredondarMoeda(Math.max(0, base - taxaEstimada));
  return {
    valorBase: base,
    valorCobrado: base,
    taxaEstimada,
    valorLiquidoEstimado,
  };
}

export function extrairValoresReaisPagamentoMp(mpPayment: {
  transaction_amount?: number;
  fee_details?: Array<{ amount?: number }>;
  transaction_details?: { net_received_amount?: number };
}): {
  valorBruto: number;
  taxaMp: number;
  valorLiquido: number;
} {
  const valorBruto = arredondarMoeda(Number(mpPayment.transaction_amount) || 0);
  const taxaMp = arredondarMoeda(
    (mpPayment.fee_details ?? []).reduce(
      (acc, item) => acc + (Number(item?.amount) || 0),
      0,
    ),
  );
  const liquidoInformado = Number(
    mpPayment.transaction_details?.net_received_amount,
  );
  const valorLiquido =
    Number.isFinite(liquidoInformado) && liquidoInformado > 0
      ? arredondarMoeda(liquidoInformado)
      : arredondarMoeda(Math.max(0, valorBruto - taxaMp));

  return {
    valorBruto,
    taxaMp,
    valorLiquido,
  };
}

export function ratearValorEmPartes(total: number, quantidade: number): number[] {
  if (quantidade <= 1) return [arredondarMoeda(total)];
  const totalCentavos = Math.round(total * 100);
  const baseCentavos = Math.floor(totalCentavos / quantidade);
  const resto = totalCentavos - baseCentavos * quantidade;
  const partes: number[] = [];
  for (let i = 0; i < quantidade; i++) {
    const centavos = i === quantidade - 1 ? baseCentavos + resto : baseCentavos;
    partes.push(centavos / 100);
  }
  return partes;
}

/**
 * Valida se o pagamento retornado pela API do Mercado Pago corresponde
 * ao valor cobrado e à referência externa esperada antes de efetivar a baixa.
 */
export function pagamentoMpCorrespondeACobranca(params: {
  valorBruto: number;
  valorCobradoEsperado: number;
  externalReferenceMp?: string | null;
  externalReferenceEsperada?: string | null;
}): boolean {
  const esperado = arredondarMoeda(Number(params.valorCobradoEsperado) || 0);
  if (esperado <= 0 || params.valorBruto + 0.01 < esperado) {
    return false;
  }
  if (
    params.externalReferenceEsperada &&
    params.externalReferenceMp &&
    params.externalReferenceMp !== params.externalReferenceEsperada
  ) {
    return false;
  }
  return true;
}
