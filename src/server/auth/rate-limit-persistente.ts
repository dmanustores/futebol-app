import "server-only";
import { getDb } from "@/src/server/db";
import { verificarRateLimitMemoria } from "@/src/server/auth/ip-rate-limit";

export interface ResultadoRateLimit {
  permitido: boolean;
  restante?: number;
  tentarEmSegundos: number;
}

interface LinhaRpcRateLimit {
  permitido: boolean;
  restante: number;
  tentar_em_segundos: number;
}

/**
 * Rate limit persistente no Postgres (compartilhado entre instâncias serverless).
 * Faz fallback automático para memória caso a migration 0035 ainda não tenha sido aplicada.
 */
export async function verificarRateLimitPersistente(params: {
  chave: string;
  maxRequisicoes: number;
  janelaMs: number;
}): Promise<ResultadoRateLimit> {
  try {
    const db = getDb();
    const { data, error } = await db.rpc("consumir_rate_limit", {
      p_chave: params.chave,
      p_max: params.maxRequisicoes,
      p_janela_ms: params.janelaMs,
    });

    if (error || !data) {
      return verificarRateLimitMemoria(params);
    }

    const row = (Array.isArray(data) ? data[0] : data) as
      | LinhaRpcRateLimit
      | undefined;
    if (!row || typeof row.permitido !== "boolean") {
      return verificarRateLimitMemoria(params);
    }

    return {
      permitido: row.permitido,
      restante: row.restante ?? 0,
      tentarEmSegundos: row.tentar_em_segundos ?? 0,
    };
  } catch {
    return verificarRateLimitMemoria(params);
  }
}

export async function verificarMultiplosRateLimits(
  lista: Array<{ chave: string; maxRequisicoes: number; janelaMs: number }>,
): Promise<ResultadoRateLimit> {
  const resultados: ResultadoRateLimit[] = await Promise.all(
    lista.map((item) => verificarRateLimitPersistente(item)),
  );
  const bloqueado = resultados.find((r) => !r.permitido);
  if (bloqueado) return bloqueado;

  const menorRestante = resultados.reduce(
    (min, r) => Math.min(min, r.restante ?? 0),
    Number.POSITIVE_INFINITY,
  );
  return {
    permitido: true,
    restante: Number.isFinite(menorRestante) ? menorRestante : 0,
    tentarEmSegundos: 0,
  };
}
