import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

export async function POST(
  _request: Request,
  context: { params: Promise<{ grupoId: string; membroId: string }> },
) {
  const { grupoId, membroId } = await context.params;
  const auth = await exigirPermissaoAcao(grupoId, "pend.gerenciar");
  if (!auth.ok) return auth.resposta;

  const db = getDb();
  const { data: membro, error: erroBusca } = await db
    .from("membros")
    .select("id, usuario_id, apelido, status")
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

  const { error: erroUpdate } = await db
    .from("membros")
    .update({ status: "recusado", adiado_em: null })
    .eq("id", membroId);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await registrarLog({
    grupoId,
    usuarioId: auth.dados.usuario.id,
    acao: "cadastro_recusado",
    entidade: "membros",
    entidadeId: membroId,
    antes: { status: "pendente" },
    depois: { status: "recusado" },
  });

  return jsonOk({ ok: true });
}
