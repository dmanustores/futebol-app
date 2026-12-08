import { connection } from "next/server";
import { listarErrosSistemaQuerySchema } from "@/src/schemas/erros-sistema";
import { getDb } from "@/src/server/db";
import { exigirSuperadmin, jsonErro, jsonOk } from "@/src/server/guards";

/**
 * GET /api/superadmin/erros
 * Lista os 100 erros automáticos mais recentes do radar com filtros de status e origem.
 * Nunca expõe telefone de usuários.
 */
export async function GET(request: Request) {
  await connection();
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  const { searchParams } = new URL(request.url);
  const statusParam = searchParams.get("status") || undefined;
  const origemParam = searchParams.get("origem") || undefined;

  const parsed = listarErrosSistemaQuerySchema.safeParse({
    status: statusParam,
    origem: origemParam,
  });

  if (!parsed.success) {
    return jsonErro("Filtros inválidos.", 400, "filtros_invalidos");
  }

  const db = getDb();
  let query = db
    .from("erros_sistema")
    .select(
      "id, assinatura, origem, nivel, codigo, mensagem, detalhe_tecnico, rota, rotas_recentes, metodo_http, user_agent, viewport, pwa, ocorrencias, status, nota_interna, primeiro_visto_em, ultimo_visto_em, atualizado_em, usuarios(nome), grupos(nome)",
    )
    .order("ultimo_visto_em", { ascending: false })
    .limit(100);

  if (parsed.data.status) {
    query = query.eq("status", parsed.data.status);
  }
  if (parsed.data.origem) {
    query = query.eq("origem", parsed.data.origem);
  }

  const [{ data: rows, error }, { count: novosCount, error: countError }] =
    await Promise.all([
      query,
      db
        .from("erros_sistema")
        .select("id", { count: "exact", head: true })
        .eq("status", "novo"),
    ]);

  if (error || countError) {
    return jsonErro("Falha ao listar erros do sistema.", 500, "falha_banco", error ?? countError);
  }

  const erros = (rows ?? []).map((row) => {
    const usuarioRel = Array.isArray(row.usuarios)
      ? row.usuarios[0]
      : row.usuarios;
    const grupoRel = Array.isArray(row.grupos) ? row.grupos[0] : row.grupos;

    return {
      id: row.id as string,
      assinatura: row.assinatura as string,
      origem: row.origem as "api_500" | "react_render" | "client_js" | "client_fetch",
      nivel: row.nivel as "erro" | "fatal",
      codigo: (row.codigo as string | null) ?? null,
      mensagem: row.mensagem as string,
      detalhe_tecnico: (row.detalhe_tecnico as string | null) ?? null,
      rota: (row.rota as string | null) ?? null,
      rotas_recentes: Array.isArray(row.rotas_recentes)
        ? (row.rotas_recentes as string[])
        : [],
      metodo_http: (row.metodo_http as string | null) ?? null,
      user_agent: (row.user_agent as string | null) ?? null,
      viewport: (row.viewport as string | null) ?? null,
      pwa: typeof row.pwa === "boolean" ? row.pwa : null,
      ocorrencias: Number(row.ocorrencias ?? 1),
      status: row.status as "novo" | "em_analise" | "resolvido" | "ignorado",
      nota_interna: (row.nota_interna as string | null) ?? null,
      primeiro_visto_em: row.primeiro_visto_em as string,
      ultimo_visto_em: row.ultimo_visto_em as string,
      atualizado_em: row.atualizado_em as string,
      ultimo_usuario_nome:
        (usuarioRel as { nome?: string } | null)?.nome ?? null,
      ultimo_grupo_nome: (grupoRel as { nome?: string } | null)?.nome ?? null,
    };
  });

  return jsonOk({
    erros,
    novosCount: novosCount ?? 0,
  });
}
