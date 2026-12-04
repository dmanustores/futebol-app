import { z } from "zod";
import { getDb } from "@/src/server/db";
import { exigirSuperadmin, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

const alterarPlanoSchema = z.object({
  plano: z.enum(["free", "basic", "pro", "ultra"]),
});

/** PATCH /api/superadmin/grupos/[grupoId]/plano: altera o plano do grupo (somente superadmin). */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  const { grupoId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("JSON inválido.", 400, "json_invalido");
  }

  const parsed = alterarPlanoSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro("Plano inválido. Use free, basic, pro ou ultra.", 400, "validacao");
  }

  const db = getDb();
  const { data: grupo, error: erroBusca } = await db
    .from("grupos")
    .select("id, nome, config")
    .eq("id", grupoId)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!grupo) return jsonErro("Grupo não encontrado.", 404, "nao_encontrado");

  const configAtual =
    grupo.config &&
    typeof grupo.config === "object" &&
    !Array.isArray(grupo.config)
      ? (grupo.config as Record<string, unknown>)
      : {};

  const planoAnterior =
    typeof configAtual.plano === "string" ? configAtual.plano : "basic";

  const novaConfig = {
    ...configAtual,
    plano: parsed.data.plano,
  };

  const { error: erroUpdate } = await db
    .from("grupos")
    .update({ config: novaConfig })
    .eq("id", grupoId);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await registrarLog({
    grupoId,
    usuarioId: auth.dados.id,
    acao: "plano_grupo_alterado",
    entidade: "grupos",
    entidadeId: grupoId,
    antes: { plano: planoAnterior },
    depois: { plano: parsed.data.plano },
  });

  return jsonOk({ ok: true, plano: parsed.data.plano });
}
