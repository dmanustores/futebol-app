import { connection } from "next/server";
import { getDb } from "@/src/server/db";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";

/**
 * GET /api/grupos/[grupoId]/membros
 * Regra do PRD (3 e 11.4):
 * - Qualquer membro ativo do grupo pode listar membros.
 * - Estrelas são retornadas SOMENTE para fiscal, ADM ou superadmin.
 * - Jogador comum nunca recebe o campo `estrelas`.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;

  const auth = await exigirPermissaoGrupo(grupoId, "membro");
  if (!auth.ok) return auth.resposta;

  const { usuario, membro: solicitante } = auth.dados;
  const podeVerEstrelas =
    usuario.is_superadmin ||
    Boolean(solicitante?.papel_adm) ||
    Boolean(solicitante?.papel_fiscal);

  const podeEditar =
    usuario.is_superadmin || Boolean(solicitante?.papel_adm);

  const { data, error } = await getDb()
    .from("membros")
    .select(
      "id, usuario_id, apelido, posicao, estrelas, papel_adm, papel_fiscal, status, criado_em, usuarios!inner(id, nome, telefone)",
    )
    .eq("grupo_id", grupoId)
    .eq("status", "ativo")
    .order("apelido", { ascending: true });

  if (error) return jsonErro("falha_banco", 500);

  const membros = (data ?? []).map((item) => {
    const u = Array.isArray(item.usuarios) ? item.usuarios[0] : item.usuarios;
    const base = {
      id: item.id,
      usuario_id: item.usuario_id,
      apelido: item.apelido,
      posicao: item.posicao,
      papel_adm: item.papel_adm,
      papel_fiscal: item.papel_adm ? false : item.papel_fiscal,
      status: item.status,
      criado_em: item.criado_em,
      usuario: podeVerEstrelas
        ? {
            id: u.id,
            nome: u.nome,
            telefone: u.telefone,
          }
        : {
            id: u.id,
          },
    };

    if (podeVerEstrelas) {
      return {
        ...base,
        estrelas: item.posicao === "goleiro" ? null : item.estrelas,
      };
    }
    return base;
  });

  return jsonOk({
    membros,
    permissoes: {
      podeVerEstrelas,
      podeEditar,
    },
  });
}
