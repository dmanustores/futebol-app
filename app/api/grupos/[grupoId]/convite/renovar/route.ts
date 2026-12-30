import { getDb } from "@/src/server/db";
import { gerarCodigoConvite } from "@/src/server/auth/senha";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

export async function POST(
  _request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  const { grupoId } = await context.params;
  const auth = await exigirPermissaoAcao(grupoId, "cfg.grupo");
  if (!auth.ok) return auth.resposta;

  const db = getDb();
  const { data: grupoAtual, error: erroBusca } = await db
    .from("grupos")
    .select("id, nome")
    .eq("id", grupoId)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!grupoAtual) return jsonErro("Grupo não encontrado.", 404, "nao_encontrado");

  const novoCodigo = gerarCodigoConvite(grupoAtual.nome, true);
  const { data: grupo, error } = await db
    .from("grupos")
    .update({ codigo_convite: novoCodigo })
    .eq("id", grupoId)
    .select("id, nome, codigo_convite")
    .single();

  if (error || !grupo) return jsonErro("falha_banco", 500);

  await registrarLog({
    grupoId,
    usuarioId: auth.dados.usuario.id,
    acao: "convite_renovado",
    entidade: "grupos",
    entidadeId: grupoId,
  });

  return jsonOk({ ok: true, codigo_convite: grupo.codigo_convite });
}
