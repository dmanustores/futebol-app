const MAX_RESUMO_CHARS = 90;

/**
 * Gera um resumo local imediato (1 frase curta) sem depender de rede.
 * Usado como valor inicial e fallback caso a IA esteja indisponível.
 */
export function resumirRelatoLocalmente(texto: string): string {
  const limpo = texto.replace(/\s+/g, " ").trim();
  if (!limpo) return "";
  if (limpo.length <= MAX_RESUMO_CHARS) return limpo;

  const primeiraFrase = limpo.split(/[.!?\n]/)[0]?.trim() ?? limpo;
  if (primeiraFrase.length >= 20 && primeiraFrase.length <= MAX_RESUMO_CHARS) {
    return primeiraFrase;
  }

  const cortado = limpo.slice(0, MAX_RESUMO_CHARS - 1);
  const ultimoEspaco = cortado.lastIndexOf(" ");
  const base = ultimoEspaco > 35 ? cortado.slice(0, ultimoEspaco) : cortado;
  return `${base.trimEnd()}…`;
}
