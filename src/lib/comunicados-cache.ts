export interface ComunicadoPendenteResposta {
  comunicado?: unknown;
  comunicados?: unknown[];
  ativos?: unknown[];
}

let promessaEmVoo: Promise<ComunicadoPendenteResposta | null> | null = null;
let cacheDados: ComunicadoPendenteResposta | null = null;
let cacheExpiraEm = 0;

/**
 * Deduplica `GET /api/me/comunicado-pendente` entre `NovidadeModalClient` e `MuralAvisosClient`.
 */
export function obterComunicadosPendentesDeduplicado(): Promise<ComunicadoPendenteResposta | null> {
  const agora = Date.now();
  if (cacheDados && agora < cacheExpiraEm) {
    return Promise.resolve(cacheDados);
  }
  if (promessaEmVoo) {
    return promessaEmVoo;
  }

  promessaEmVoo = fetch("/api/me/comunicado-pendente")
    .then(async (r) => {
      if (!r.ok) return null;
      const data = (await r.json()) as ComunicadoPendenteResposta;
      cacheDados = data;
      cacheExpiraEm = Date.now() + 30_000;
      return data;
    })
    .catch(() => null)
    .finally(() => {
      promessaEmVoo = null;
    });

  return promessaEmVoo;
}
