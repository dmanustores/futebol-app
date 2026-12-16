import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * POST /api/grupos/[grupoId]/pendentes/[membroId]/adiar
 * Move um cadastro pendente para a fila "Para aprovar depois" (adiado_em = now()),
 * removendo-o do modal/alerta insistente sem recusá-lo.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ grupoId: string; membroId: string }> },
) {
  const { grupoId, membroId } = await context.params;
  const auth = await exigirPermissaoAcao(grupoId, "pend.gerenciar");
  if (!auth.ok) return auth.resposta;

  let voltarParaFila = false;
  try {
    const body = (await request.json()) as { voltarParaFila?: boolean };
    voltarParaFila = Boolean(body?.voltarParaFila);
  } catch {
    // Corpo vazio é permitido (padrão: adiar)
  }

  const db = getDb();
  const { data: membro, error: erroBusca } = await db
    .from("membros")
    .select("id, usuario_id, apelido, status, adiado_em")
    .eq("id", membroId)
    .eq("grupo_id", grupoId)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!membro) return jsonErro("membro_nao_encontrado", 404);
  if (membro.status !== "pendente") {
    const mensagem =
      membro.status === "ativo"
        ? "Este cadastro já foi aprovado anteriormente."
        : membro.status === "recusado"
          ? "Este cadastro já foi recusado anteriormente."
          : "Este cadastro não está mais pendente.";
    return jsonErro(mensagem, 409, "cadastro_nao_esta_pendente");
  }

  const novoAdiadoEm = voltarParaFila ? null : new Date().toISOString();

  const { error: erroUpdate } = await db
    .from("membros")
    .update({ adiado_em: novoAdiadoEm })
    .eq("id", membroId);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await registrarLog({
    grupoId,
    usuarioId: auth.dados.usuario.id,
    acao: voltarParaFila ? "cadastro_reativado_fila" : "cadastro_adiado",
    entidade: "membros",
    entidadeId: membroId,
    antes: { adiado_em: membro.adiado_em },
    depois: { adiado_em: novoAdiadoEm },
  });

  return jsonOk({ ok: true, adiado_em: novoAdiadoEm });
}
