import "server-only";

interface EntradaJanela {
  tempos: number[];
}

const buckets = new Map<string, EntradaJanela>();

export function extrairIpRequisicao(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) {
    const primeiro = fwd.split(",")[0]?.trim();
    if (primeiro) return primeiro.slice(0, 64);
  }
  return request.headers.get("x-real-ip")?.trim().slice(0, 64) || "desconhecido";
}

/**
 * Limita requisições por chave (ex.: `login:1.2.3.4`) em janela deslizante em memória.
 * Protege contra brute-force distribuído, enumeração e abuso de endpoints caros.
 */
export function verificarRateLimitMemoria(params: {
  chave: string;
  maxRequisicoes: number;
  janelaMs: number;
  agoraMs?: number;
}): { permitido: boolean; tentarEmSegundos: number } {
  const agora = params.agoraMs ?? Date.now();
  const corte = agora - params.janelaMs;
  const atual = buckets.get(params.chave)?.tempos.filter((t) => t > corte) ?? [];

  if (atual.length >= params.maxRequisicoes) {
    buckets.set(params.chave, { tempos: atual });
    const maisAntigo = atual[0] ?? agora;
    const restanteMs = Math.max(1000, maisAntigo + params.janelaMs - agora);
    return {
      permitido: false,
      tentarEmSegundos: Math.ceil(restanteMs / 1000),
    };
  }

  atual.push(agora);
  buckets.set(params.chave, { tempos: atual });

  if (buckets.size > 1000) {
    for (const [k, v] of buckets) {
      if (v.tempos.every((t) => t <= corte)) {
        buckets.delete(k);
      }
    }
  }

  return { permitido: true, tentarEmSegundos: 0 };
}

export function registrarAtividadeSuspeita(
  evento: string,
  detalhes: Record<string, unknown>,
): void {
  console.warn(
    `[SEGURANCA] ${evento}`,
    JSON.stringify({
      ...detalhes,
      ts: new Date().toISOString(),
    }),
  );
}
