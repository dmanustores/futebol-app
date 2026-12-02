import { z } from "zod";
import { definirModoVisualizacao } from "@/src/server/auth/sessao";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";

const modoSchema = z.object({
  modo: z.enum(["superadmin", "jogador"]),
});

/**
 * POST /api/me/modo
 * Permite que um superadmin alterne entre a visão de Superadmin e a visão de Jogador
 * usando a mesma conta e o mesmo número de telefone, sem precisar sair da sessão.
 */
export async function POST(request: Request) {
  const auth = await exigirSessao();
  if (!auth.ok) return auth.resposta;

  if (!auth.dados.is_superadmin_real) {
    return jsonErro("sem_permissao", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = modoSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro("Modo inválido.", 400, "validacao");
  }

  await definirModoVisualizacao(parsed.data.modo);
  return jsonOk({ ok: true, modo: parsed.data.modo });
}
