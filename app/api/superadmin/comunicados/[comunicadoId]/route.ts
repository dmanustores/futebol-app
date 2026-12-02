import { z } from "zod";
import { getDb } from "@/src/server/db";
import { exigirSuperadmin, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

const atualizarComunicadoSchema = z.object({
  ativo: z.boolean(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ comunicadoId: string }> },
) {
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  const { comunicadoId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = atualizarComunicadoSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro("dados_invalidos", 400, "validacao");
  }

  const { error } = await getDb()
    .from("comunicados_sistema")
    .update({ ativo: parsed.data.ativo })
    .eq("id", comunicadoId);

  if (error) return jsonErro("falha_banco", 500);

  await registrarLog({
    usuarioId: auth.dados.id,
    acao: parsed.data.ativo
      ? "comunicado_novidade_reativado"
      : "comunicado_novidade_encerrado",
    entidade: "comunicados_sistema",
    entidadeId: comunicadoId,
  });

  return jsonOk({ ok: true, ativo: parsed.data.ativo });
}
