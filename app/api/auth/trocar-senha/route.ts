import { trocarSenhaSchema } from "@/src/schemas/auth";
import { getDb } from "@/src/server/db";
import { hashSenha, verificarSenha } from "@/src/server/auth/senha";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

export async function POST(request: Request) {
  const res = await exigirSessao({ permitirSenhaTemporaria: true });
  if (!res.ok) return res.resposta;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = trocarSenhaSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const { senhaAtual, novaSenha } = parsed.data;
  const db = getDb();

  const { data: usuario, error } = await db
    .from("usuarios")
    .select("id, senha_hash, senha_temporaria")
    .eq("id", res.dados.id)
    .single();

  if (error || !usuario) return jsonErro("falha_banco", 500);

  const senhaConfere = await verificarSenha(senhaAtual, usuario.senha_hash);
  if (!senhaConfere) {
    return jsonErro("Senha atual incorreta.", 401, "senha_atual_incorreta");
  }

  const novoHash = await hashSenha(novaSenha);
  const { error: erroUpdate } = await db
    .from("usuarios")
    .update({
      senha_hash: novoHash,
      senha_temporaria: false,
    })
    .eq("id", usuario.id);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await registrarLog({
    usuarioId: usuario.id,
    acao: usuario.senha_temporaria ? "troca_senha_temporaria" : "troca_senha",
    entidade: "usuarios",
    entidadeId: usuario.id,
  });

  return jsonOk({ ok: true });
}
