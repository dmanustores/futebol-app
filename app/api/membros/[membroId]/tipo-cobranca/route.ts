import { z } from "zod";
import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

const alterarTipoCobrancaSchema = z.object({
  tipo_cobranca: z.enum(["avulso", "mensalista"], {
    message: "Tipo de cobrança inválido.",
  }),
});

/**
 * PATCH /api/membros/[membroId]/tipo-cobranca
 * Permite ao ADM definir se o membro é 'avulso' ou 'mensalista'.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ membroId: string }> },
) {
  const { membroId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = alterarTipoCobrancaSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const db = getDb();
  const { data: alvo, error: erroBusca } = await db
    .from("membros")
    .select("id, grupo_id, apelido, tipo_cobranca, status")
    .eq("id", membroId)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!alvo) return jsonErro("membro_nao_encontrado", 404);

  const auth = await exigirPermissaoAcao(alvo.grupo_id, "mem.editar");
  if (!auth.ok) return auth.resposta;

  const { error: erroUpdate } = await db
    .from("membros")
    .update({ tipo_cobranca: parsed.data.tipo_cobranca })
    .eq("id", membroId);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await registrarLog({
    grupoId: alvo.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: "membro.tipo_cobranca_alterado",
    entidade: "membro",
    entidadeId: membroId,
    depois: {
      apelido: alvo.apelido,
      antes: alvo.tipo_cobranca,
      depois: parsed.data.tipo_cobranca,
    },
  });

  return jsonOk({
    id: membroId,
    tipo_cobranca: parsed.data.tipo_cobranca,
  });
}
