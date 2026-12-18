import { connection } from "next/server";
import { getDb } from "@/src/server/db";
import {
  construirContextoPermissaoGrupo,
  exigirPermissaoAcao,
  jsonErro,
  jsonOk,
} from "@/src/server/guards";
import { temPermissaoGestao } from "@/src/domain/permissoes";

export async function GET(
  _request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;

  const auth = await exigirPermissaoAcao(grupoId, "pend.gerenciar");
  if (!auth.ok) return auth.resposta;

  const ctxPerm = construirContextoPermissaoGrupo(
    auth.dados.usuario,
    auth.dados.membro,
    auth.dados.permissoes,
  );
  const podeRenovarConvite = temPermissaoGestao(ctxPerm, "cfg.grupo");

  const { data, error } = await getDb()
    .from("membros")
    .select(
      "id, apelido, posicao, status, criado_em, adiado_em, usuarios!inner(id, nome, telefone, email)",
    )
    .eq("grupo_id", grupoId)
    .eq("status", "pendente")
    .order("criado_em", { ascending: true });

  if (error) return jsonErro("falha_banco", 500);

  const pendentes = (data ?? []).map((item) => {
    const u = Array.isArray(item.usuarios) ? item.usuarios[0] : item.usuarios;
    return {
      id: item.id,
      apelido: item.apelido,
      posicao: item.posicao,
      status: item.status,
      criado_em: item.criado_em,
      adiado_em: item.adiado_em ?? null,
      usuario: {
        id: u.id,
        nome: u.nome,
        telefone: u.telefone,
        email: u.email,
      },
    };
  });

  return jsonOk({
    pendentes,
    permissoes: {
      podeRenovarConvite,
    },
  });
}
