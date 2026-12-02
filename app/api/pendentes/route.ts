import { connection } from "next/server";
import { exigirSessao, jsonOk } from "@/src/server/guards";
import { listarPendentesDoUsuario } from "@/src/server/pendentes";

/**
 * GET /api/pendentes: retorna todos os cadastros pendentes de aprovação
 * dos grupos em que o usuário autenticado é ADM, fiscal ou superadmin.
 */
export async function GET() {
  await connection();
  const auth = await exigirSessao();
  if (!auth.ok) return auth.resposta;

  const pendentes = await listarPendentesDoUsuario(auth.dados);
  return jsonOk({
    total: pendentes.length,
    pendentes,
  });
}
