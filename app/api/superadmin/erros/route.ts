import { connection } from "next/server";
import {
  listarErrosSistemaQuerySchema,
  type OrigemErroSistema,
} from "@/src/schemas/erros-sistema";
import { getDb } from "@/src/server/db";
import { exigirSuperadmin, jsonErro, jsonOk } from "@/src/server/guards";
import { criarUrlVisualizacaoComprovante } from "@/src/server/storage";

const REGEX_RELATO_ID = /Relato #([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})/i;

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
  const apenasAtivos = searchParams.get("ativos") === "1";
  const apenasHistorico = searchParams.get("historico") === "1";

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
      "id, assinatura, origem, nivel, codigo, mensagem, resumo, detalhe_tecnico, rota, rotas_recentes, metodo_http, user_agent, viewport, pwa, ocorrencias, status, nota_interna, primeiro_visto_em, ultimo_visto_em, atualizado_em, usuarios(nome, is_superadmin), grupos(nome)",
    )
    .order(apenasHistorico ? "atualizado_em" : "ultimo_visto_em", {
      ascending: false,
    })
    .limit(100);

  if (parsed.data.status) {
    query = query.eq("status", parsed.data.status);
  } else if (apenasHistorico) {
    query = query.in("status", ["resolvido", "ignorado"]);
  } else if (apenasAtivos) {
    query = query.in("status", ["novo", "em_analise"]);
  }
  if (parsed.data.origem) {
    query = query.eq("origem", parsed.data.origem);
  }

  const [
    { data: rows, error },
    { count: novosCount, error: countError },
    { count: historicoCount, error: historicoError },
  ] = await Promise.all([
    query,
    db
      .from("erros_sistema")
      .select("id", { count: "exact", head: true })
      .eq("status", "novo"),
    db
      .from("erros_sistema")
      .select("id", { count: "exact", head: true })
      .in("status", ["resolvido", "ignorado"]),
  ]);

  if (error || countError || historicoError) {
    return jsonErro("Falha ao listar erros do sistema.", 500, "falha_banco", error ?? countError ?? historicoError);
  }

  const listaRows = rows ?? [];
  const feedbackIds = Array.from(
    new Set(
      listaRows
        .filter((row) => row.origem === "feedback_usuario" && typeof row.detalhe_tecnico === "string")
        .map((row) => {
          const match = REGEX_RELATO_ID.exec(row.detalhe_tecnico as string);
          return match?.[1] ?? null;
        })
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const printUrlPorFeedback = new Map<string, string>();
  if (feedbackIds.length > 0) {
    const { data: feedbacksPrint } = await db
      .from("feedbacks")
      .select("id, print_path")
      .in("id", feedbackIds)
      .not("print_path", "is", null);

    await Promise.all(
      (feedbacksPrint ?? []).map(async (fb) => {
        const path = fb.print_path as string | null;
        if (!path) return;
        const url = await criarUrlVisualizacaoComprovante(path);
        if (url) {
          printUrlPorFeedback.set(fb.id as string, url);
        }
      }),
    );
  }

  const erros = listaRows.map((row) => {
    const usuarioRel = Array.isArray(row.usuarios)
      ? row.usuarios[0]
      : row.usuarios;
    const grupoRel = Array.isArray(row.grupos) ? row.grupos[0] : row.grupos;
    const matchRelato =
      row.origem === "feedback_usuario" && typeof row.detalhe_tecnico === "string"
        ? REGEX_RELATO_ID.exec(row.detalhe_tecnico)
        : null;
    const printUrl = matchRelato?.[1]
      ? (printUrlPorFeedback.get(matchRelato[1]) ?? null)
      : null;

    return {
      id: row.id as string,
      assinatura: row.assinatura as string,
      origem: row.origem as OrigemErroSistema,
      nivel: row.nivel as "erro" | "fatal",
      codigo: (row.codigo as string | null) ?? null,
      mensagem: row.mensagem as string,
      resumo: (row.resumo as string | null) ?? null,
      detalhe_tecnico: (row.detalhe_tecnico as string | null) ?? null,
      rota: (row.rota as string | null) ?? null,
      rotas_recentes: Array.isArray(row.rotas_recentes)
        ? (row.rotas_recentes as string[])
        : [],
      metodo_http: (row.metodo_http as string | null) ?? null,
      user_agent: (row.user_agent as string | null) ?? null,
      viewport: (row.viewport as string | null) ?? null,
      pwa: typeof row.pwa === "boolean" ? row.pwa : null,
      print_url: printUrl,
      ocorrencias: Number(row.ocorrencias ?? 1),
      status: row.status as "novo" | "em_analise" | "resolvido" | "ignorado",
      nota_interna: (row.nota_interna as string | null) ?? null,
      primeiro_visto_em: row.primeiro_visto_em as string,
      ultimo_visto_em: row.ultimo_visto_em as string,
      atualizado_em: row.atualizado_em as string,
      ultimo_usuario_nome:
        (usuarioRel as { nome?: string } | null)?.nome ?? null,
      ultimo_usuario_is_superadmin: Boolean(
        (usuarioRel as { is_superadmin?: boolean } | null)?.is_superadmin,
      ),
      ultimo_grupo_nome: (grupoRel as { nome?: string } | null)?.nome ?? null,
    };
  });

  return jsonOk({
    erros,
    novosCount: novosCount ?? 0,
    historicoCount: historicoCount ?? 0,
  });
}
