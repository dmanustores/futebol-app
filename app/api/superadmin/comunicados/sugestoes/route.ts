import { connection } from "next/server";
import { exigirSuperadmin, jsonOk } from "@/src/server/guards";
import { gerarSugestoesNovidades } from "@/src/server/novidades-ia";

/**
 * GET /api/superadmin/comunicados/sugestoes
 * Analisa entregas reais recentes com IA (ou fallback local) e retorna
 * sugestões selecionáveis com caminho de menu validado para o Superadmin.
 */
export async function GET() {
  await connection();
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  const resultado = await gerarSugestoesNovidades();
  return jsonOk(resultado);
}
