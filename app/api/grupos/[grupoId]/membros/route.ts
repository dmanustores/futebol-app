import { connection } from "next/server";
import { getDb } from "@/src/server/db";
import {
  exigirPermissaoAlgumaAcao,
  jsonErro,
  jsonOk,
} from "@/src/server/guards";
import {
  temAcessoTelaMembros,
  temPermissaoGestao,
} from "@/src/domain/permissoes";

/**
 * GET /api/grupos/[grupoId]/membros
 * - Exige `tela.membros` (visão completa de Gestão) ou `lista.inscritos` (apenas dropdown de inscrição).
 * - Sem `tela.membros`, nunca expõe telefone, nome completo, estrelas ou flags administrativas.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;

  const auth = await exigirPermissaoAlgumaAcao(grupoId, [
    "tela.membros",
    "mem.estrelas",
    "mem.editar",
    "mem.admin",
    "lista.inscritos",
  ]);
  if (!auth.ok) return auth.resposta;

  const { ctxPerm, usuario, membro: solicitante } = auth.dados;
  const podeVerTelaMembros = temAcessoTelaMembros(ctxPerm);
  const podeEditarEstrelas = temPermissaoGestao(ctxPerm, "mem.estrelas");
  const podeEditar = temPermissaoGestao(ctxPerm, "mem.editar");
  const podeAdmin = temPermissaoGestao(ctxPerm, "mem.admin");
  const podeVerTelefone =
    temPermissaoGestao(ctxPerm, "tela.membros") || podeEditar;
  const podeVerEstrelas =
    podeVerTelaMembros &&
    (temPermissaoGestao(ctxPerm, "sort.ver_estrelas") || podeEditarEstrelas);
  const podeAlterarPapeis = Boolean(
    usuario.is_superadmin || solicitante?.papel_adm,
  );

  const { data, error } = await getDb()
    .from("membros")
    .select(
      "id, usuario_id, apelido, posicao, estrelas, papel_adm, papel_fiscal, tipo_cobranca, status, criado_em, usuarios!inner(id, nome, telefone)",
    )
    .eq("grupo_id", grupoId)
    .eq("status", "ativo")
    .order("apelido", { ascending: true });

  if (error) return jsonErro("falha_banco", 500);

  const membros = (data ?? []).map((item) => {
    const u = Array.isArray(item.usuarios) ? item.usuarios[0] : item.usuarios;
    if (!podeVerTelaMembros) {
      return {
        id: item.id,
        usuario_id: item.usuario_id,
        apelido: item.apelido,
        posicao: item.posicao,
        papel_adm: false,
        papel_fiscal: false,
        tipo_cobranca: item.tipo_cobranca ?? "avulso",
        status: item.status,
        criado_em: item.criado_em,
        usuario: {
          id: u.id,
          nome: item.apelido,
        },
      };
    }

    const base = {
      id: item.id,
      usuario_id: item.usuario_id,
      apelido: item.apelido,
      posicao: item.posicao,
      papel_adm: item.papel_adm,
      papel_fiscal: item.papel_adm ? false : item.papel_fiscal,
      tipo_cobranca: item.tipo_cobranca ?? "avulso",
      status: item.status,
      criado_em: item.criado_em,
      usuario: {
        id: u.id,
        nome: u.nome,
        telefone: podeVerTelefone ? u.telefone : "",
      },
      estrelas:
        podeVerEstrelas && item.posicao !== "goleiro" ? item.estrelas : null,
    };

    return base;
  });

  return jsonOk({
    membros,
    permissoes: {
      podeVerTelaMembros,
      podeVerEstrelas,
      podeEditarEstrelas,
      podeEditar,
      podeAdmin,
      podeAlterarPapeis,
    },
  });
}
