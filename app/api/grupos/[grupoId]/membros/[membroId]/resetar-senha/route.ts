import { getDb } from "@/src/server/db";
import { gerarSenhaTemporaria, hashSenha } from "@/src/server/auth/senha";
import { revogarSessoesUsuario } from "@/src/server/auth/sessao";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

export async function POST(
  _request: Request,
  context: { params: Promise<{ grupoId: string; membroId: string }> },
) {
  const { grupoId, membroId } = await context.params;
  const auth = await exigirPermissaoGrupo(grupoId, "adm");
  if (!auth.ok) return auth.resposta;

  const db = getDb();
  const { data: membro, error: erroBusca } = await db
    .from("membros")
    .select("id, usuario_id, status")
    .eq("id", membroId)
    .eq("grupo_id", grupoId)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!membro) return jsonErro("membro_nao_encontrado", 404);

  const senhaTemporaria = gerarSenhaTemporaria();
  const senhaHash = await hashSenha(senhaTemporaria);

  const { error: erroUpdate } = await db
    .from("usuarios")
    .update({
      senha_hash: senhaHash,
      senha_temporaria: true,
    })
    .eq("id", membro.usuario_id);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await revogarSessoesUsuario(membro.usuario_id);

  await registrarLog({
    grupoId,
    usuarioId: auth.dados.usuario.id,
    acao: "senha_temporaria_gerada",
    entidade: "usuarios",
    entidadeId: membro.usuario_id,
  });

  return jsonOk({ ok: true, senhaTemporaria });
}
