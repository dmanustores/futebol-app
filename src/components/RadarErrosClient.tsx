"use client";

import { useEffect } from "react";
import { lerGrupoSalvo } from "@/src/components/GrupoSeletorTopo";
import { lerRotasRecentes } from "@/src/components/RotaRastreador";
import { montarDetalheTecnicoErroNavegador } from "@/src/lib/radar-erros-cliente";

const MAX_ENVIOS_SESSAO = 10;
const INTERVALO_MINIMO_MS = 1500;

let enviosNaSessao = 0;
let ultimoEnvioMs = 0;
const assinaturasEnviadas = new Set<string>();

function lerGrupoIdAtual(): string | null {
  try {
    const grupoQuery = new URLSearchParams(window.location.search).get("grupoId");
    const candidato = (grupoQuery || lerGrupoSalvo()).trim();
    return candidato.length === 36 ? candidato : null;
  } catch {
    return null;
  }
}

function coletarContextoNavegador() {
  const pathname = window.location.pathname || "/";
  const viewport = `${window.innerWidth}x${window.innerHeight}`;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const pwa =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    Boolean(nav.standalone);

  return {
    rota: pathname.startsWith("/") ? pathname.slice(0, 120) : null,
    rotas_recentes: lerRotasRecentes(),
    grupo_id: lerGrupoIdAtual(),
    viewport,
    pwa,
  };
}

function deveIgnorarMensagem(msg: string, detalheTecnico?: string | null): boolean {
  const limpa = msg.trim().toLowerCase();
  if (!limpa) return true;
  if (limpa.includes("resizeobserver loop")) return true;
  if (limpa.includes("aborterror")) return true;
  if (limpa.includes("script error.")) return true;
  // Falhas transitórias de rede / navegação abortada no iOS Safari e Chrome sem stack útil
  if (
    limpa === "load failed" ||
    limpa === "failed to fetch" ||
    limpa.includes("networkerror when attempting to fetch resource")
  ) {
    return true;
  }
  // Evita registrar erro genérico sem mensagem real nem stack/arquivo
  if (
    !detalheTecnico?.trim() &&
    (limpa === "erro javascript no navegador" ||
      limpa === "promise rejeitada sem tratamento")
  ) {
    return true;
  }
  return false;
}

export function reportarErroRadarCliente(params: {
  origem: "react_render" | "client_js" | "client_fetch";
  nivel?: "erro" | "fatal";
  codigo?: string | null;
  mensagem: string;
  detalheTecnico?: string | null;
  rota?: string | null;
  metodoHttp?: string | null;
  fetchOriginal?: typeof window.fetch;
}): void {
  if (typeof window === "undefined") return;
  if (deveIgnorarMensagem(params.mensagem, params.detalheTecnico)) return;

  const agora = Date.now();
  if (enviosNaSessao >= MAX_ENVIOS_SESSAO) return;
  if (agora - ultimoEnvioMs < INTERVALO_MINIMO_MS) return;

  const chave = `${params.origem}|${params.codigo ?? ""}|${params.rota ?? window.location.pathname}|${params.mensagem.slice(0, 140)}`;
  if (assinaturasEnviadas.has(chave)) return;

  assinaturasEnviadas.add(chave);
  enviosNaSessao += 1;
  ultimoEnvioMs = agora;

  const contexto = coletarContextoNavegador();
  const payload = {
    origem: params.origem,
    nivel: params.nivel ?? "erro",
    codigo: params.codigo ?? null,
    mensagem: params.mensagem.slice(0, 1000),
    detalhe_tecnico: params.detalheTecnico?.slice(0, 4000) ?? null,
    rota: params.rota ?? contexto.rota,
    rotas_recentes: contexto.rotas_recentes,
    metodo_http: params.metodoHttp ?? null,
    grupo_id: contexto.grupo_id,
    viewport: contexto.viewport,
    pwa: contexto.pwa,
  };

  const usarFetch = params.fetchOriginal ?? window.fetch.bind(window);
  try {
    void usarFetch("/api/radar-erros", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {
      // Nunca gera novo erro ao tentar reportar falha
    });
  } catch {
    // Ignora
  }
}

export function RadarErrosClient() {
  useEffect(() => {
    const fetchOriginal = window.fetch.bind(window);

    const onError = (event: ErrorEvent) => {
      const err = event.error instanceof Error ? event.error : null;
      const mensagem =
        event.message || err?.message || "Erro JavaScript no navegador";
      const detalhe = montarDetalheTecnicoErroNavegador({
        mensagem,
        stack: err?.stack ?? null,
        filename: event.filename ?? null,
        lineno: event.lineno,
        colno: event.colno,
      });

      reportarErroRadarCliente({
        origem: "client_js",
        codigo: err?.name || "Error",
        mensagem,
        detalheTecnico: detalhe,
        fetchOriginal,
      });
    };

    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      if (reason instanceof DOMException && reason.name === "AbortError") {
        return;
      }
      const err = reason instanceof Error ? reason : null;
      const mensagem =
        err?.message ||
        (typeof reason === "string" ? reason : "Promise rejeitada sem tratamento");

      reportarErroRadarCliente({
        origem: "client_js",
        codigo: err?.name || "UnhandledRejection",
        mensagem,
        detalheTecnico: montarDetalheTecnicoErroNavegador({
          mensagem,
          stack: err?.stack ?? null,
        }),
        fetchOriginal,
      });
    };

    const fetchMonitorado: typeof window.fetch = async (input, init) => {
      const resposta = await fetchOriginal(input, init);
      try {
        const urlStr =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url;

        const urlParsed = new URL(urlStr, window.location.origin);
        const ehApiLocal =
          urlParsed.origin === window.location.origin &&
          urlParsed.pathname.startsWith("/api/") &&
          !urlParsed.pathname.startsWith("/api/radar-erros");

        if (
          ehApiLocal &&
          resposta.status >= 500 &&
          !resposta.headers.get("x-radar-erro-registrado")
        ) {
          const metodo =
            (init?.method ??
              (input instanceof Request ? input.method : "GET")) ||
            "GET";
          reportarErroRadarCliente({
            origem: "client_fetch",
            codigo: String(resposta.status),
            mensagem: `Erro HTTP ${resposta.status} em ${urlParsed.pathname}`,
            detalheTecnico: `Endpoint: ${metodo.toUpperCase()} ${urlParsed.pathname} (status ${resposta.status})`,
            rota: urlParsed.pathname,
            metodoHttp: metodo.toUpperCase(),
            fetchOriginal,
          });
        }
      } catch {
        // Ignora erro de inspeção
      }
      return resposta;
    };

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onUnhandledRejection);
    window.fetch = fetchMonitorado;

    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onUnhandledRejection);
      window.fetch = fetchOriginal;
    };
  }, []);

  return null;
}
