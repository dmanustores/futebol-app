const DOMINIOS_GOOGLE_MAPS_PERMITIDOS = new Set([
  "maps.app.goo.gl",
  "goo.gl",
  "maps.google.com",
  "www.google.com",
  "google.com",
  "www.google.com.br",
  "google.com.br",
]);

const MAX_REDIRECTS_MAPA = 5;
const MAX_BYTES_MAPA_HTML = 512 * 1024;

export function isDominioGoogleMapsPermitido(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    return DOMINIOS_GOOGLE_MAPS_PERMITIDOS.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

async function lerCorpoLimitado(
  res: Response,
  limiteBytes: number,
): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (total < limiteBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const restante = limiteBytes - total;
      const fatia = value.byteLength > restante ? value.subarray(0, restante) : value;
      chunks.push(fatia);
      total += fatia.byteLength;
      if (total >= limiteBytes) break;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }

  return new TextDecoder("utf-8", { fatal: false }).decode(
    Buffer.concat(chunks.map((c) => Buffer.from(c))),
  );
}

/**
 * Resolve links curtos do Google Maps com `redirect: "manual"`, validando
 * cada salto contra a whitelist de domínios e limitando o tamanho do corpo lido.
 */
export async function fetchLinkMapaSeguro(
  rawUrl: string,
  headers: Record<string, string>,
  options?: { lerHtml?: boolean; timeoutMs?: number },
): Promise<{ finalUrl: string; html: string | null } | null> {
  if (!isDominioGoogleMapsPermitido(rawUrl)) return null;

  let atual = rawUrl;
  const timeoutMs = options?.timeoutMs ?? 5000;

  for (let salto = 0; salto <= MAX_REDIRECTS_MAPA; salto++) {
    const res = await fetch(atual, {
      method: "GET",
      redirect: "manual",
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      await res.body?.cancel().catch(() => {});
      if (!location) return null;

      let proximo: string;
      try {
        proximo = new URL(location, atual).toString();
      } catch {
        return null;
      }

      if (!isDominioGoogleMapsPermitido(proximo)) return null;
      atual = proximo;
      continue;
    }

    const html = options?.lerHtml
      ? await lerCorpoLimitado(res, MAX_BYTES_MAPA_HTML)
      : null;
    if (!options?.lerHtml) {
      await res.body?.cancel().catch(() => {});
    }
    return { finalUrl: res.url || atual, html };
  }

  return null;
}
