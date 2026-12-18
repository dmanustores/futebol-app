export type ResultadoEnvioWhatsapp =
  | { ok: true }
  | { ok: false; erro: string };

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
  /tempo esgotado|não foi possível conectar|HTTP 5\d\d|ECONNRESET|ETIMEDOUT|fetch failed|network/i;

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
      esperaMs: 3000,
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
