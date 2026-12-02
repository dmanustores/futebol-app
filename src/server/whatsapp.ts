import "server-only";
import { getEnv } from "@/src/server/env";

const TIMEOUT_MS = 8_000;

export interface GrupoWhatsappItem {
  id: string;
  subject: string;
  size?: number;
}

function obterConfigEvolution(): {
  url: string;
  apiKey: string;
  instance: string;
} | null {
  try {
    const env = getEnv();
    if (
      !env.EVOLUTION_API_URL ||
      !env.EVOLUTION_API_KEY ||
      !env.EVOLUTION_INSTANCE
    ) {
      return null;
    }
    return {
      url: env.EVOLUTION_API_URL.replace(/\/+$/, ""),
      apiKey: env.EVOLUTION_API_KEY,
      instance: encodeURIComponent(env.EVOLUTION_INSTANCE),
    };
  } catch {
    return null;
  }
}

export function evolutionEstaConfigurada(): boolean {
  return obterConfigEvolution() !== null;
}

/**
 * Envia uma mensagem de texto para um grupo do WhatsApp via Evolution API v2.
 * Nunca dispara exceção não tratada.
 */
export async function enviarMensagemGrupoWhatsapp(params: {
  grupoJid: string;
  texto: string;
}): Promise<{ ok: true } | { ok: false; erro: string }> {
  const cfg = obterConfigEvolution();
  if (!cfg) {
    return { ok: false, erro: "evolution_nao_configurada" };
  }

  const jid = params.grupoJid.trim();
  if (!jid || !jid.endsWith("@g.us")) {
    return { ok: false, erro: "jid_grupo_invalido" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(`${cfg.url}/message/sendText/${cfg.instance}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: cfg.apiKey,
      },
      body: JSON.stringify({
        number: jid,
        text: params.texto,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const detalhe = await res.text().catch(() => "");
      console.error(
        `Falha Evolution API (${res.status}):`,
        detalhe.slice(0, 300),
      );
      return {
        ok: false,
        erro: `Evolution API retornou HTTP ${res.status}.`,
      };
    }

    return { ok: true };
  } catch (err) {
    console.error("Erro ao enviar mensagem via Evolution API:", err);
    return {
      ok: false,
      erro:
        err instanceof Error && err.name === "AbortError"
          ? "Tempo esgotado ao conectar na Evolution API."
          : "Não foi possível conectar na Evolution API.",
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Busca os grupos do WhatsApp em que o número conectado na Evolution API participa.
 */
export async function listarGruposWhatsapp(): Promise<
  { ok: true; grupos: GrupoWhatsappItem[] } | { ok: false; erro: string }
> {
  const cfg = obterConfigEvolution();
  if (!cfg) {
    return {
      ok: false,
      erro: "Evolution API não configurada no servidor (EVOLUTION_API_URL, EVOLUTION_API_KEY, EVOLUTION_INSTANCE).",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(
      `${cfg.url}/group/fetchAllGroups/${cfg.instance}?getParticipants=false`,
      {
        method: "GET",
        headers: {
          apikey: cfg.apiKey,
        },
        signal: controller.signal,
      },
    );

    if (!res.ok) {
      return {
        ok: false,
        erro: `Não foi possível listar grupos (HTTP ${res.status}). Verifique se a instância está conectada.`,
      };
    }

    const raw = (await res.json()) as unknown;
    const lista = Array.isArray(raw) ? raw : [];

    const grupos: GrupoWhatsappItem[] = lista
      .map((item): GrupoWhatsappItem | null => {
        if (!item || typeof item !== "object") return null;
        const obj = item as Record<string, unknown>;
        const id = typeof obj.id === "string" ? obj.id : "";
        const subject =
          typeof obj.subject === "string" && obj.subject.trim()
            ? obj.subject.trim()
            : id;
        const size = typeof obj.size === "number" ? obj.size : undefined;
        if (!id.endsWith("@g.us")) return null;
        return size !== undefined ? { id, subject, size } : { id, subject };
      })
      .filter((g): g is GrupoWhatsappItem => g !== null)
      .sort((a, b) => a.subject.localeCompare(b.subject, "pt-BR"));

    return { ok: true, grupos };
  } catch (err) {
    return {
      ok: false,
      erro:
        err instanceof Error && err.name === "AbortError"
          ? "Tempo esgotado ao consultar grupos na Evolution API."
          : "Erro de conexão com a Evolution API.",
    };
  } finally {
    clearTimeout(timer);
  }
}
