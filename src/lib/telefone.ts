/**
 * Remove tudo que não for dígito do telefone.
 * Mantém o número padronizado no banco (ex.: 11999998888 ou 5511999998888).
 */
export function normalizarTelefone(valor: string): string {
  return valor.replace(/\D/g, "");
}

export function formatarTelefone(digitos: string): string {
  const limpo = normalizarTelefone(digitos);
  if (limpo.length === 11) {
    return `(${limpo.slice(0, 2)}) ${limpo.slice(2, 7)}-${limpo.slice(7)}`;
  }
  if (limpo.length === 10) {
    return `(${limpo.slice(0, 2)}) ${limpo.slice(2, 6)}-${limpo.slice(6)}`;
  }
  return limpo;
}
