/**
 * Valida e sanitiza caminhos de redirecionamento interno pós-login para evitar Open Redirect.
 */
export function sanitizarDestinoPosLogin(
  destino: string | null | undefined,
  fallback = "/inicio",
): string {
  if (typeof destino !== "string") return fallback;
  const limpo = destino.trim();
  if (!limpo.startsWith("/")) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(limpo)) return fallback;
  if (limpo.startsWith("//") || limpo.startsWith("/\\")) return fallback;

  try {
    const parsed = new URL(limpo, "http://localhost");
    if (parsed.origin !== "http://localhost") return fallback;
    if (parsed.pathname === "/login") return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
