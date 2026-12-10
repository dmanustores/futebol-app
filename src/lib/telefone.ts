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

/**
 * Aplica máscara progressiva (11) 99999-8888 durante a digitação.
 */
export function mascararTelefoneDigitacao(valor: string): string {
  let digitos = normalizarTelefone(valor);
  if (
    digitos.startsWith("55") &&
    (digitos.length === 12 || digitos.length === 13)
  ) {
    digitos = digitos.slice(2);
  }
  digitos = digitos.slice(0, 11);
  if (digitos.length === 0) return "";
  if (digitos.length <= 2) return `(${digitos}`;
  if (digitos.length <= 6) return `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`;
  if (digitos.length <= 10) {
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
  }
  return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
}
