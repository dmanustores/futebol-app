import { connection, type NextRequest } from "next/server";
import { exigirSuperadmin, jsonOk } from "@/src/server/guards";
import { gerarSugestoesNovidades } from "@/src/server/novidades-ia";

/**
 * GET /api/superadmin/comunicados/sugestoes?rotacao=0
 * Analisa entregas reais recentes alternando entre IAs configuradas
 * (Groq, OpenRouter e Gemini) com fallback local para linguagem simples.
 */
export async function GET(req: NextRequest) {
  await connection();
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  const rotacaoRaw = req.nextUrl.searchParams.get("rotacao");
  const rotacaoParsed = rotacaoRaw !== null ? Number.parseInt(rotacaoRaw, 10) : 0;
  const indiceRotacao =
    Number.isFinite(rotacaoParsed) && rotacaoParsed >= 0 ? rotacaoParsed : 0;
  const incluirAnteriores =
    req.nextUrl.searchParams.get("incluirAnteriores") === "1";

  const resultado = await gerarSugestoesNovidades(indiceRotacao, {
    incluirAnteriores,
  });
  return jsonOk(resultado);
}
