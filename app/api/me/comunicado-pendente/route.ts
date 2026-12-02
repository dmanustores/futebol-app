import { connection } from "next/server";
import { z } from "zod";
import { getDb } from "@/src/server/db";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";

const marcarLidoSchema = z.object({
  comunicadoId: z.string().uuid("Comunicado inválido."),
});

/**
 * GET /api/me/comunicado-pendente
 * Retorna o comunicado ativo mais recente que o usuário ainda não marcou como lido.
 */
export async function GET() {
  await connection();
  const auth = await exigirSessao();
  if (!auth.ok) return auth.resposta;

  const db = getDb();
  const { data: ativo, error } = await db
    .from("comunicados_sistema")
    .select("id, titulo, mensagem, versao, criado_em")
    .eq("ativo", true)
    .order("criado_em", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !ativo) {
    return jsonOk({ comunicado: null });
  }

  const { data: jaLeu } = await db
    .from("comunicados_lidos")
    .select("comunicado_id")
    .eq("comunicado_id", ativo.id)
    .eq("usuario_id", auth.dados.id)
    .maybeSingle();

  if (jaLeu) {
    return jsonOk({ comunicado: null });
  }

  return jsonOk({ comunicado: ativo });
}

/**
 * POST /api/me/comunicado-pendente
 * Marca o comunicado como lido pelo usuário atual (não aparece novamente).
 */
export async function POST(request: Request) {
  const auth = await exigirSessao();
  if (!auth.ok) return auth.resposta;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = marcarLidoSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro("dados_invalidos", 400, "validacao");
  }

  const { error } = await getDb()
    .from("comunicados_lidos")
    .upsert(
      {
        comunicado_id: parsed.data.comunicadoId,
        usuario_id: auth.dados.id,
        lido_em: new Date().toISOString(),
      },
      { onConflict: "comunicado_id,usuario_id" },
    );

  if (error) return jsonErro("falha_banco", 500);
  return jsonOk({ ok: true });
}
