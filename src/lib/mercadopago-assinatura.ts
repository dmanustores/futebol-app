import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Deriva uma chave HMAC dedicada para o fluxo OAuth do Mercado Pago,
 * evitando reutilizar o segredo base bruto entre diferentes domínios.
 */
export function derivarChaveHmacMp(segredoBase: string): Buffer {
  return createHmac("sha256", segredoBase)
    .update("peneira-fc-mercadopago-oauth-v1")
    .digest();
}

/**
 * Valida a assinatura HMAC-SHA256 (`x-signature`) do webhook do Mercado Pago
 * em modo fail-closed: sem segredo configurado ou com cabeçalhos ausentes, rejeita.
 */
export function verificarAssinaturaWebhookMp(params: {
  secret: string | undefined;
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string;
}): boolean {
  const segredo = params.secret?.trim();
  if (!segredo) return false;
  if (!params.xSignature || !params.xRequestId || !params.dataId) return false;

  const partes: Record<string, string> = {};
  for (const par of params.xSignature.split(",")) {
    const idx = par.indexOf("=");
    if (idx === -1) continue;
    const k = par.slice(0, idx).trim();
    const v = par.slice(idx + 1).trim();
    if (k) partes[k] = v;
  }

  const ts = partes.ts;
  const v1 = partes.v1;
  if (!ts || !v1) return false;

  const manifest = `id:${params.dataId};request-id:${params.xRequestId};ts:${ts};`;
  const esperado = createHmac("sha256", segredo).update(manifest).digest("hex");
  const a = Buffer.from(v1, "utf8");
  const b = Buffer.from(esperado, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}
