import { connection } from "next/server";
import { listarFeedbacksQuerySchema } from "@/src/schemas/feedback";
import { getDb } from "@/src/server/db";
import { exigirSuperadmin, jsonErro, jsonOk } from "@/src/server/guards";

/**
 * GET /api/superadmin/feedbacks
 * Lista os 100 relatos mais recentes com filtros opcionais de status e tipo.
 * Nunca expõe telefone do usuário.
 */
export async function GET(request: Request) {
  await connection();
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  const { searchParams } = new URL(request.url);
  const statusParam = searchParams.get("status") || undefined;
  const tipoParam = searchParams.get("tipo") || undefined;
  const apenasAtivos = searchParams.get("ativos") === "1";

  const parsed = listarFeedbacksQuerySchema.safeParse({
    status: statusParam,
    tipo: tipoParam,
  });

  if (!parsed.success) {
    return jsonErro("Filtros inválidos.", 400, "filtros_invalidos");
  }

  const db = getDb();
  let query = db
    .from("feedbacks")
    .select(
      "id, tipo, mensagem, resumo, rota, rotas_recentes, user_agent, viewport, pwa, print_path, status, nota_interna, criado_em, atualizado_em, usuarios(nome, is_superadmin), grupos(nome)",
    )
    .order("criado_em", { ascending: false })
    .limit(100);

  if (parsed.data.status) {
    query = query.eq("status", parsed.data.status);
  } else if (apenasAtivos) {
    query = query.in("status", ["novo", "em_analise"]);
  }
  if (parsed.data.tipo) {
    query = query.eq("tipo", parsed.data.tipo);
  } else {
    // Relatos do tipo 'bug' ficam centralizados exclusivamente no Radar de erros
    query = query.in("tipo", ["sugestao", "duvida"]);
  }

  const [
    { data: rows, error },
    { count: novosCount, error: countError },
    { count: resolvidosCount, error: resolvidosError },
  ] = await Promise.all([
    query,
    db
      .from("feedbacks")
      .select("id", { count: "exact", head: true })
      .eq("status", "novo")
      .in("tipo", ["sugestao", "duvida"]),
    db
      .from("feedbacks")
      .select("id", { count: "exact", head: true })
      .eq("status", "resolvido")
      .in("tipo", ["sugestao", "duvida"]),
  ]);

  if (error || countError || resolvidosError) {
    return jsonErro("Falha ao listar relatos.", 500, "falha_banco");
  }

  const feedbacks = (rows ?? []).map((row) => {
    const usuarioRel = Array.isArray(row.usuarios)
      ? row.usuarios[0]
      : row.usuarios;
    const grupoRel = Array.isArray(row.grupos) ? row.grupos[0] : row.grupos;
    const printPath = (row.print_path as string | null) ?? null;
    const printUrl = printPath
      ? `/api/superadmin/feedbacks/${row.id as string}/print`
      : null;

    return {
      id: row.id as string,
      tipo: row.tipo as "bug" | "sugestao" | "duvida",
      mensagem: row.mensagem as string,
      resumo: (row.resumo as string | null) ?? null,
      rota: (row.rota as string | null) ?? null,
      rotas_recentes: Array.isArray(row.rotas_recentes)
        ? (row.rotas_recentes as string[])
        : [],
      user_agent: (row.user_agent as string | null) ?? null,
      viewport: (row.viewport as string | null) ?? null,
      pwa: typeof row.pwa === "boolean" ? row.pwa : null,
      print_url: printUrl,
      status: row.status as "novo" | "em_analise" | "resolvido",
      nota_interna: (row.nota_interna as string | null) ?? null,
      criado_em: row.criado_em as string,
      atualizado_em: row.atualizado_em as string,
      usuario_nome:
        (usuarioRel as { nome?: string } | null)?.nome ?? "Usuário",
      usuario_is_superadmin: Boolean(
        (usuarioRel as { is_superadmin?: boolean } | null)?.is_superadmin,
      ),
      grupo_nome: (grupoRel as { nome?: string } | null)?.nome ?? null,
    };
  });

  return jsonOk({
    feedbacks,
    novosCount: novosCount ?? 0,
    resolvidosCount: resolvidosCount ?? 0,
  });
}
