export type ResultadoEnvioWhatsapp =
  | { ok: true }
  | { ok: false; erro: string };

export type ResultadoConsultaBot<T> =
  | { ok: true; dados: T }
  | { ok: false; erro: string; transitorio?: boolean };

const STATUS_HTTP_TRANSITORIOS_BOT = new Set([502, 503, 504]);

/**
 * Indica se está na janela ativa de keep-alive do bot WhatsApp (05:00–23:59 BRT).
 * Entre 00:00 e 04:59 o `/api/tick` não envia `/health`, permitindo que o serviço
 * hiberne na madrugada (~150h/mês economizadas).
 */
export function deveFazerKeepAliveBot(agora = new Date()): boolean {
  const horaStr = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    hour12: false,
  }).format(agora);
  const hora = Number(horaStr) % 24;
  return hora >= 5;
}

/**
 * Indica se um código HTTP retornado pelo proxy/servidor do bot é transitório
 * (ex.: cold start, reinício ou indisponibilidade momentânea no Render).
 */
export function ehStatusHttpTransitorioBot(status: number): boolean {
  return STATUS_HTTP_TRANSITORIOS_BOT.has(status);
}

/**
 * Executa uma consulta idempotente (GET) ao servidor do bot com retentativa
 * automática quando ocorre erro transitório (ex.: HTTP 502/503/504 ou timeout).
 */
export async function executarConsultaBotComRetry<T>(params: {
  consultar: () => Promise<ResultadoConsultaBot<T>>;
  aguardar?: (ms: number) => Promise<void>;
  maxTentativas?: number;
  esperaMs?: number;
}): Promise<ResultadoConsultaBot<T>> {
  const maxTentativas = Math.max(1, params.maxTentativas ?? 2);
  const esperaMs = Math.max(0, params.esperaMs ?? 1200);
  const aguardar =
    params.aguardar ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  let ultimoErro = "Não foi possível conectar no servidor do bot.";
  let ultimoTransitorio = false;

  for (let tentativa = 1; tentativa <= maxTentativas; tentativa++) {
    const res = await params.consultar();
    if (res.ok) return res;

    ultimoErro = res.erro;
    ultimoTransitorio = Boolean(res.transitorio);

    if (!ultimoTransitorio || tentativa >= maxTentativas) {
      return { ok: false, erro: ultimoErro, transitorio: ultimoTransitorio };
    }

    if (esperaMs > 0) {
      await aguardar(esperaMs);
    }
  }

  return { ok: false, erro: ultimoErro, transitorio: ultimoTransitorio };
}

export interface ClassificacaoErroWhatsapp {
  recuperavel: boolean;
  precisaReconectar: boolean;
  esperaMs: number;
}

export interface ResultadoEnvioComRetry {
  ok: boolean;
  tentativas: number;
  erro?: string;
}

const PADROES_RECONEXAO =
  /ainda não conectou|não está conectado|desconectad/i;

const PADROES_TRANSITORIOS =
  /tempo esgotado|não foi possível conectar|HTTP 5\d\d|ECONNRESET|ETIMEDOUT|fetch failed|network|connection closed|timed out|stream errored/i;

/**
 * Classifica o erro retornado pelo servidor do bot para decidir se vale tentar
 * novamente e se é necessário acionar reconexão da instância antes do retry.
 */
export function classificarErroWhatsapp(
  erro: string,
): ClassificacaoErroWhatsapp {
  const texto = erro.trim();
  if (PADROES_RECONEXAO.test(texto)) {
    return {
      recuperavel: true,
      precisaReconectar: true,
      esperaMs: 5000,
    };
  }
  if (PADROES_TRANSITORIOS.test(texto)) {
    return {
      recuperavel: true,
      precisaReconectar: false,
      esperaMs: 2500,
    };
  }
  return {
    recuperavel: false,
    precisaReconectar: false,
    esperaMs: 0,
  };
}

/**
 * Executa o envio ao grupo do WhatsApp com retentativa automática quando o erro
 * é transitório (ex.: timeout/cold start ou instância ainda não conectada).
 */
export async function executarEnvioWhatsappComRetry(params: {
  enviar: () => Promise<ResultadoEnvioWhatsapp>;
  reconectar?: () => Promise<unknown>;
  aguardar?: (ms: number) => Promise<void>;
  maxTentativas?: number;
}): Promise<ResultadoEnvioComRetry> {
  const maxTentativas = Math.max(1, params.maxTentativas ?? 2);
  const aguardar =
    params.aguardar ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  let ultimoErro = "Erro desconhecido ao enviar mensagem no WhatsApp.";

  for (let tentativa = 1; tentativa <= maxTentativas; tentativa++) {
    const res = await params.enviar();
    if (res.ok) {
      return { ok: true, tentativas: tentativa };
    }

    ultimoErro = res.erro;
    const classificacao = classificarErroWhatsapp(res.erro);
    if (!classificacao.recuperavel || tentativa >= maxTentativas) {
      return { ok: false, tentativas: tentativa, erro: ultimoErro };
    }

    if (classificacao.precisaReconectar && params.reconectar) {
      await params.reconectar().catch(() => undefined);
    }

    if (classificacao.esperaMs > 0) {
      await aguardar(classificacao.esperaMs);
    }
  }

  return { ok: false, tentativas: maxTentativas, erro: ultimoErro };
}
