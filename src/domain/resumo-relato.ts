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

/**
 * Resume o User-Agent bruto + viewport + modo em um rótulo curto para leitura humana.
 */
export function resumirDispositivo(
  userAgent: string | null,
  viewport: string | null,
  pwa: boolean | null,
): string {
  const ua = userAgent ?? "";
  let aparelho = "Aparelho não informado";

  if (/iPhone/i.test(ua)) {
    const matchIos = ua.match(/iPhone OS (\d+)[_.](\d+)/i);
    aparelho = matchIos
      ? `iPhone (iOS ${matchIos[1]}.${matchIos[2]})`
      : "iPhone";
  } else if (/iPad/i.test(ua)) {
    aparelho = "iPad";
  } else if (/Android/i.test(ua)) {
    const matchAnd = ua.match(/Android (\d+(?:\.\d+)?)/i);
    aparelho = matchAnd ? `Android ${matchAnd[1]}` : "Android";
  } else if (/Windows|Macintosh|Linux/i.test(ua)) {
    aparelho = "Computador";
  }

  const modo =
    pwa === null ? null : pwa ? "PWA instalado" : "Navegador";

  return [aparelho, modo, viewport || null].filter(Boolean).join(" · ");
}
