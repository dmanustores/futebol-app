import { connection } from "next/server";
import { getDb } from "@/src/server/db";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";

/**
 * GET /api/grupos/[grupoId]/logs
 * Somente Fiscal, ADM ou superadmin.
 * Suporta filtros: ?acao=...&usuarioId=...&de=YYYY-MM-DD&ate=YYYY-MM-DD
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;

  const auth = await exigirPermissaoGrupo(grupoId, "fiscal");
  if (!auth.ok) return auth.resposta;

  const url = new URL(request.url);
  const acao = (url.searchParams.get("acao") ?? "").trim();
  const usuarioId = (url.searchParams.get("usuarioId") ?? "").trim();
  const de = (url.searchParams.get("de") ?? "").trim();
  const ate = (url.searchParams.get("ate") ?? "").trim();

  const db = getDb();
  let query = db
    .from("logs")
    .select(
      "id, acao, entidade, entidade_id, antes, depois, criado_em, usuario_id, usuarios(nome)",
    )
    .eq("grupo_id", grupoId)
    .order("criado_em", { ascending: false })
    .limit(150);

  if (acao) {
    query = query.ilike("acao", `%${acao.replace(/[%_,]/g, "")}%`);
  }
  if (usuarioId) {
    query = query.eq("usuario_id", usuarioId);
  }
  if (de && /^\d{4}-\d{2}-\d{2}$/.test(de)) {
    query = query.gte("criado_em", `${de}T00:00:00.000Z`);
  }
  if (ate && /^\d{4}-\d{2}-\d{2}$/.test(ate)) {
    query = query.lte("criado_em", `${ate}T23:59:59.999Z`);
  }

  const { data, error } = await query;
  if (error) return jsonErro("falha_banco", 500);

  const logs = (data ?? []).map((item) => {
    const u = Array.isArray(item.usuarios) ? item.usuarios[0] : item.usuarios;
    return {
      id: item.id,
      acao: item.acao,
      entidade: item.entidade,
      entidade_id: item.entidade_id,
      antes: item.antes,
      depois: item.depois,
      criado_em: item.criado_em,
      usuario_id: item.usuario_id,
      usuario_nome: u?.nome ?? "Sistema",
    };
  });

  return jsonOk({ logs });
}
