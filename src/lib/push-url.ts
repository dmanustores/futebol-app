import { isIP } from "node:net";

function ehIpv4PrivadoOuReservado(ip: string): boolean {
  const partes = ip.split(".").map((n) => Number(n));
  if (partes.length !== 4 || partes.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = partes;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function ehIpv6PrivadoOuReservado(ip: string): boolean {
  const norm = ip.toLowerCase().replace(/^\[|\]$/g, "");
  if (norm === "::" || norm === "::1") return true;
  if (norm.startsWith("::ffff:")) {
    return ehIpv4PrivadoOuReservado(norm.slice(7));
  }
  const primeiroBloco = norm.split(":")[0] || "";
  const val = Number.parseInt(primeiroBloco, 16);
  if (!Number.isNaN(val)) {
    // fc00::/7 (ULA) ou fe80::/10 (link-local)
    if ((val & 0xfe00) === 0xfc00) return true;
    if ((val & 0xffc0) === 0xfe80) return true;
  }
  return false;
}

/**
 * Valida se uma URL de endpoint Web Push é segura contra SSRF:
 * exige HTTPS, sem credenciais embutidas, sem hostnames locais e sem IPs privados/loopback/metadata.
 */
export function ehEndpointWebPushSeguro(rawUrl: string): boolean {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }

  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;

  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return false;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return false;
  }

  const tipoIp = isIP(host);
  if (tipoIp === 4) return !ehIpv4PrivadoOuReservado(host);
  if (tipoIp === 6) return !ehIpv6PrivadoOuReservado(host);

  return host.includes(".");
}
