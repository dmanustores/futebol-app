import { getDb } from "@/src/server/db";
import { desbloquearTentativasLogin } from "@/src/server/auth/rate-limit";
import { gerarSenhaTemporaria, hashSenha } from "@/src/server/auth/senha";
import { revogarSessoesUsuario } from "@/src/server/auth/sessao";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

export async function POST(
  _request: Request,
  context: { params: Promise<{ grupoId: string; membroId: string }> },
) {
  const { grupoId, membroId } = await context.params;
  const auth = await exigirPermissaoAcao(grupoId, "mem.admin");
  if (!auth.ok) return auth.resposta;

  const db = getDb();
  const { data: membro, error: erroBusca } = await db
    .from("membros")
    .select("id, usuario_id, status, papel_adm, usuarios!inner(is_superadmin, telefone)")
    .eq("id", membroId)
    .eq("grupo_id", grupoId)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!membro) return jsonErro("membro_nao_encontrado", 404);

  const usuarioAlvo = Array.isArray(membro.usuarios)
    ? membro.usuarios[0]
    : membro.usuarios;

  if (usuarioAlvo?.is_superadmin && !auth.dados.usuario.is_superadmin) {
    return jsonErro(
      "Apenas um superadmin pode resetar a senha de outro superadmin.",
      403,
      "sem_permissao",
    );
  }

  if (
    membro.papel_adm &&
    !auth.dados.usuario.is_superadmin &&
    !auth.dados.membro?.papel_adm
  ) {
    return jsonErro(
      "Apenas um ADM do grupo ou Superadmin pode resetar a senha de outro ADM.",
      403,
      "sem_permissao",
    );
  }

  if (!auth.dados.usuario.is_superadmin) {
    const { data: outrosVinculos } = await db
      .from("membros")
      .select("id")
      .eq("usuario_id", membro.usuario_id)
      .neq("grupo_id", grupoId)
      .in("status", ["ativo", "pendente"])
      .limit(1);

    if (outrosVinculos && outrosVinculos.length > 0) {
      return jsonErro(
        "Este jogador também participa de outro grupo. Por segurança, apenas o Superadmin pode resetar a senha global desta conta.",
        403,
        "conta_multi_grupo",
      );
    }
  }

  const senhaTemporaria = gerarSenhaTemporaria();
  const senhaHash = await hashSenha(senhaTemporaria);

  const expiraEm = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  const { error: erroUpdate } = await db
    .from("usuarios")
    .update({
      senha_hash: senhaHash,
      senha_temporaria: true,
      senha_temporaria_expira_em: expiraEm,
    })
    .eq("id", membro.usuario_id);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  if (usuarioAlvo?.telefone) {
    await desbloquearTentativasLogin(usuarioAlvo.telefone);
  }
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
