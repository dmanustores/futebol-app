import "server-only";
import {
  deveFazerKeepAliveBot,
  ehStatusHttpTransitorioBot,
  executarConsultaBotComRetry,
} from "@/src/domain/whatsapp-envio";
import { getEnv } from "@/src/server/env";

const TIMEOUT_MS = 20_000;

export interface GrupoWhatsappItem {
  id: string;
  subject: string;
  size?: number;
}

export interface StatusBotWhatsapp {
  status: "desconectado" | "conectando" | "aguardando_qr" | "conectado";
  conectado: boolean;
  numeroConectado: string | null;
  nomeConectado: string | null;
  qrDataUrl: string | null;
  ultimoErro: string | null;
}

function obterConfigBot(): { url: string; secret: string } | null {
  try {
    const env = getEnv();
    if (!env.WHATSAPP_BOT_URL || !env.WHATSAPP_BOT_SECRET) return null;
    return {
      url: env.WHATSAPP_BOT_URL.replace(/\/+$/, ""),
      secret: env.WHATSAPP_BOT_SECRET,
    };
  } catch {
    return null;
  }
}

export function botWhatsappEstaConfigurado(): boolean {
  return obterConfigBot() !== null;
}

async function chamarBotUmaVez<T>(
  caminho: string,
  opcoes?: { method?: "GET" | "POST"; body?: unknown },
): Promise<{ ok: true; dados: T } | { ok: false; erro: string; transitorio?: boolean }> {
  const cfg = obterConfigBot();
  if (!cfg) {
    return {
      ok: false,
      erro: "Bot de WhatsApp não configurado no servidor (WHATSAPP_BOT_URL e WHATSAPP_BOT_SECRET).",
      transitorio: false,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(`${cfg.url}${caminho}`, {
      method: opcoes?.method ?? "GET",
      headers: {
        Authorization: `Bearer ${cfg.secret}`,
        ...(opcoes?.body !== undefined
          ? { "Content-Type": "application/json" }
          : {}),
      },
      body: opcoes?.body !== undefined ? JSON.stringify(opcoes.body) : undefined,
      signal: controller.signal,
      cache: "no-store",
    });

    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const msg =
        typeof json.erro === "string"
          ? json.erro
          : `Servidor do bot retornou HTTP ${res.status}.`;
      return {
        ok: false,
        erro: msg,
        transitorio: ehStatusHttpTransitorioBot(res.status),
      };
    }

    return { ok: true, dados: json as T };
  } catch (err) {
    return {
      ok: false,
      erro:
        err instanceof Error && err.name === "AbortError"
          ? "Tempo esgotado ao conectar no servidor do bot."
          : "Não foi possível conectar no servidor do bot.",
      transitorio: true,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function chamarBot<T>(
  caminho: string,
  opcoes?: { method?: "GET" | "POST"; body?: unknown },
): Promise<{ ok: true; dados: T } | { ok: false; erro: string }> {
  const metodo = opcoes?.method ?? "GET";
  if (metodo === "GET") {
    const res = await executarConsultaBotComRetry({
      consultar: () => chamarBotUmaVez<T>(caminho, opcoes),
      maxTentativas: 2,
      esperaMs: 1200,
    });
    return res.ok ? res : { ok: false, erro: res.erro };
  }
  const res = await chamarBotUmaVez<T>(caminho, opcoes);
  return res.ok ? res : { ok: false, erro: res.erro };
}

export async function obterStatusBotWhatsapp(instancia: string) {
  return chamarBot<StatusBotWhatsapp>(
    `/status?instancia=${encodeURIComponent(instancia)}`,
  );
}

export async function listarGruposBotWhatsapp(
  instancia: string,
): Promise<
  { ok: true; grupos: GrupoWhatsappItem[] } | { ok: false; erro: string }
> {
  const res = await chamarBot<{ grupos?: GrupoWhatsappItem[] }>(
    `/grupos?instancia=${encodeURIComponent(instancia)}`,
  );
  if (!res.ok) return res;
  return {
    ok: true,
    grupos: Array.isArray(res.dados.grupos) ? res.dados.grupos : [],
  };
}

export async function enviarMensagemGrupoBotWhatsapp(params: {
  instancia: string;
  grupoJid: string;
  texto: string;
}): Promise<{ ok: true } | { ok: false; erro: string }> {
  const jid = params.grupoJid.trim();
  if (!jid.endsWith("@g.us")) {
    return { ok: false, erro: "ID do grupo WhatsApp inválido." };
  }

  const res = await chamarBot<{ ok: boolean }>("/enviar-grupo", {
    method: "POST",
    body: {
      instancia: params.instancia,
      grupoJid: jid,
      texto: params.texto,
    },
  });
  if (!res.ok) return res;
  return { ok: true };
}

export async function enviarMensagemPrivadaBotWhatsapp(params: {
  instancia: string;
  telefone: string;
  texto: string;
}): Promise<{ ok: true } | { ok: false; erro: string }> {
  const res = await chamarBot<{ ok: boolean }>("/enviar-privado", {
    method: "POST",
    body: {
      instancia: params.instancia,
      telefone: params.telefone,
      texto: params.texto,
    },
  });
  if (!res.ok) return res;
  return { ok: true };
}

export async function reconectarBotWhatsapp(instancia: string) {
  const res = await executarConsultaBotComRetry({
    consultar: () =>
      chamarBotUmaVez<StatusBotWhatsapp>("/reconectar", {
        method: "POST",
        body: { instancia },
      }),
    maxTentativas: 2,
    esperaMs: 1200,
  });
  return res.ok ? res : { ok: false as const, erro: res.erro };
}

export async function desconectarBotWhatsapp(instancia: string) {
  return chamarBot<StatusBotWhatsapp>("/desconectar", {
    method: "POST",
    body: { instancia },
  });
}

/**
 * Envia um ping leve ao endpoint `/health` do servidor do bot (sem falhar o chamador)
 * para manter a instância ativa entre execuções do cron.
 */
export async function pingarHealthBotWhatsapp(
  timeoutMs = 3_000,
  agora = new Date(),
): Promise<void> {
  if (!deveFazerKeepAliveBot(agora)) return;
  const cfg = obterConfigBot();
  if (!cfg) return;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    await fetch(`${cfg.url}/health`, {
      method: "GET",
      signal: controller.signal,
      cache: "no-store",
    });
  } catch {
    // Keep-alive não deve interromper o fluxo principal do /api/tick.
  } finally {
    clearTimeout(timer);
  }
}
