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
  if (limpo.startsWith("//") || limpo.startsWith("/\\")) return fallback;
  if (limpo === "/login" || limpo.startsWith("/login?")) return fallback;
  return limpo;
}
