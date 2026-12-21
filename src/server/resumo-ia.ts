import "server-only";
import { resumirRelatoLocalmente } from "@/src/domain/resumo-relato";
import { verificarRateLimitPersistente } from "@/src/server/auth/rate-limit-persistente";
import { getEnv } from "@/src/server/env";

const MODELO_RESUMO_GEMINI = "gemini-flash-latest";

function obterPrimeiraChaveGemini(): string | null {
  const bruto = getEnv().GEMINI_API_KEYS;
  if (!bruto) return null;
  const primeira = bruto
    .split(",")
    .map((c) => c.trim())
    .find(Boolean);
  return primeira ?? null;
}

/**
 * Gera um resumo curto em 1 frase (até ~90 chars) usando Gemini,
 * enviando apenas o texto da mensagem (sem dados pessoais ou URLs).
 * Retorna fallback local se a chave não existir ou se a API falhar.
 */
export async function gerarResumoRelatoIA(texto: string): Promise<string> {
  const local = resumirRelatoLocalmente(texto);
  const limpo = texto.replace(/\s+/g, " ").trim();
  if (limpo.length <= 90) return local;

  const apiKey = obterPrimeiraChaveGemini();
  if (!apiKey) return local;

  const rlGlobal = await verificarRateLimitPersistente({
    chave: "ia-resumo:global",
    maxRequisicoes: 30,
    janelaMs: 60 * 1000,
  });
  if (!rlGlobal.permitido) return local;

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODELO_RESUMO_GEMINI}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(4500),
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `Resuma o relato/erro de aplicativo abaixo em UMA única frase curta e objetiva em português do Brasil (máximo 85 caracteres), sem aspas e sem prefixos:\n\n${limpo.slice(0, 1000)}`,
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 60,
        },
      }),
    });

    if (!res.ok) return local;

    const json = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const resposta = json.candidates?.[0]?.content?.parts?.[0]?.text
      ?.replace(/^["'“”]+|["'“”]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();

    if (!resposta || resposta.length < 5) return local;
    return resposta.length > 110 ? `${resposta.slice(0, 109).trimEnd()}…` : resposta;
  } catch {
    return local;
  }
}
