/**
 * Formata um valor numérico em reais (BRL) no padrão brasileiro, ex.: "R$ 13,00" ou "-R$ 5,00".
 */
export function formatarMoedaReal(valor: number): string {
  const sinal = valor < 0 ? "-" : "";
  return `${sinal}R$ ${Math.abs(valor).toFixed(2).replace(".", ",")}`;
}
