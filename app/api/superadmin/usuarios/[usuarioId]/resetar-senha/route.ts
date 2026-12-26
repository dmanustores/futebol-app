import { getDb } from "@/src/server/db";
import { desbloquearTentativasLogin } from "@/src/server/auth/rate-limit";
import { gerarSenhaTemporaria, hashSenha } from "@/src/server/auth/senha";
import { revogarSessoesUsuario } from "@/src/server/auth/sessao";
import { exigirSuperadmin, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

export async function POST(
  _request: Request,
  context: { params: Promise<{ usuarioId: string }> },
) {
  const { usuarioId } = await context.params;
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  const db = getDb();
  const { data: usuario, error: erroBusca } = await db
    .from("usuarios")
    .select("id, nome, telefone")
    .eq("id", usuarioId)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!usuario) return jsonErro("usuario_nao_encontrado", 404);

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
    .eq("id", usuarioId);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  if (usuario.telefone) {
    await desbloquearTentativasLogin(usuario.telefone);
  }
  await revogarSessoesUsuario(usuarioId);

  await registrarLog({
    usuarioId: auth.dados.id,
    acao: "senha_temporaria_gerada_superadmin",
    entidade: "usuarios",
    entidadeId: usuarioId,
  });

  return jsonOk({ ok: true, senhaTemporaria });
}
