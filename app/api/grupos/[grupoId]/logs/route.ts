import { connection } from "next/server";
import {
  ACOES_SISTEMA_OU_SUPERADMIN,
  classificarCategoriaLog,
  ehLogSistemaOuSuperadmin,
} from "@/src/domain/logs";
import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import {
  obterContextoPlanoGrupo,
  respostaPlanoRestrito,
} from "@/src/server/planos";

const ACOES_SISTEMA_SQL_LIST = `(${Array.from(ACOES_SISTEMA_OU_SUPERADMIN)
  .map((a) => `"${a}"`)
  .join(",")})`;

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

  const auth = await exigirPermissaoAcao(grupoId, "tela.logs");
  if (!auth.ok) return auth.resposta;

  const ctxPlano = await obterContextoPlanoGrupo(grupoId);
  if (ctxPlano && !ctxPlano.permissoes.permiteLogs) {
    return respostaPlanoRestrito(
      "Logs de auditoria estão disponíveis no plano PRO.",
    );
  }

  const url = new URL(request.url);
  const acao = (url.searchParams.get("acao") ?? "").trim();
  const usuarioId = (url.searchParams.get("usuarioId") ?? "").trim();
  const de = (url.searchParams.get("de") ?? "").trim();
  const ate = (url.searchParams.get("ate") ?? "").trim();

  const ehSuperadmin = auth.dados.usuario.is_superadmin;
  const db = getDb();

  const aplicarFiltros = <
    T extends {
      ilike: (col: string, val: string) => T;
      eq: (col: string, val: string) => T;
      gte: (col: string, val: string) => T;
      lte: (col: string, val: string) => T;
    },
  >(
    q: T,
  ): T => {
    let queryAtual = q;
    if (acao) {
      queryAtual = queryAtual.ilike(
        "acao",
        `%${acao.replace(/[%_,]/g, "")}%`,
      );
    }
    if (usuarioId) {
      queryAtual = queryAtual.eq("usuario_id", usuarioId);
    }
    if (de && /^\d{4}-\d{2}-\d{2}$/.test(de)) {
      queryAtual = queryAtual.gte("criado_em", `${de}T00:00:00.000Z`);
    }
    if (ate && /^\d{4}-\d{2}-\d{2}$/.test(ate)) {
      queryAtual = queryAtual.lte("criado_em", `${ate}T23:59:59.999Z`);
    }
    return queryAtual;
  };

  const queryGrupo = aplicarFiltros(
    db
      .from("logs")
      .select(
        "id, acao, entidade, entidade_id, antes, depois, criado_em, usuario_id, usuarios(nome)",
      )
      .eq("grupo_id", grupoId)
      .not("acao", "in", ACOES_SISTEMA_SQL_LIST)
      .order("criado_em", { ascending: false })
      .limit(300),
  );

  const querySistema = ehSuperadmin
    ? aplicarFiltros(
        db
          .from("logs")
          .select(
            "id, acao, entidade, entidade_id, antes, depois, criado_em, usuario_id, usuarios(nome)",
          )
          .or(`grupo_id.eq.${grupoId},grupo_id.is.null`)
          .order("criado_em", { ascending: false })
          .limit(250),
      )
    : null;

  const [grupoRes, sistemaRes] = await Promise.all([
    queryGrupo,
    querySistema ?? Promise.resolve({ data: null, error: null }),
  ]);

  if (grupoRes.error || sistemaRes.error) return jsonErro("falha_banco", 500);

  const mapearLog = (item: NonNullable<typeof grupoRes.data>[number]) => {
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
  };

  const logsOperacionais = grupoRes.data ?? [];
  const logsUsuarios = logsOperacionais
    .filter((item) => classificarCategoriaLog(item) === "usuario")
    .slice(0, 150)
    .map(mapearLog);
  const logsAdm = logsOperacionais
    .filter((item) => classificarCategoriaLog(item) === "adm")
    .slice(0, 150)
    .map(mapearLog);

  const logsSistema = ehSuperadmin
    ? (sistemaRes.data ?? [])
        .filter((item) => ehLogSistemaOuSuperadmin(item))
        .slice(0, 150)
        .map(mapearLog)
    : [];

  return jsonOk({
    logsUsuarios,
    logsAdm,
    logsSistema,
    podeVerLogsSistema: ehSuperadmin,
  });
}
