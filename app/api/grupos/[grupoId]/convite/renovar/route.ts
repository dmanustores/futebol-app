import { getDb } from "@/src/server/db";
import { gerarCodigoConvite } from "@/src/server/auth/senha";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

export async function POST(
  _request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  const { grupoId } = await context.params;
  const auth = await exigirPermissaoAcao(grupoId, "cfg.convite");
  if (!auth.ok) return auth.resposta;

  const novoCodigo = gerarCodigoConvite();
  const { data: grupo, error } = await getDb()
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
