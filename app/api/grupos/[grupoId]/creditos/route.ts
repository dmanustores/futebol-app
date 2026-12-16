import { connection } from "next/server";
import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";

/**
 * GET /api/grupos/[grupoId]/creditos
 * Lista os créditos gerados por cancelamento de partidas (disponíveis e utilizados)
 * para controle no Financeiro do grupo (ADM e Fiscal).
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;

  const auth = await exigirPermissaoAcao(grupoId, "tela.financeiro");
  if (!auth.ok) return auth.resposta;

  const { data: rows, error } = await getDb()
    .from("creditos_membros")
    .select(
      "id, membro_id, valor, status, motivo, criado_em, utilizado_em, origem_jogo_id, utilizado_jogo_id, membros!inner(apelido, usuarios!inner(nome)), origem_jogo:jogos!creditos_membros_origem_jogo_id_fkey(data_hora), utilizado_jogo:jogos!creditos_membros_utilizado_jogo_id_fkey(data_hora)",
    )
    .eq("grupo_id", grupoId)
    .order("criado_em", { ascending: false })
    .limit(100);

  if (error) return jsonErro("falha_banco", 500);

  const creditos = (rows ?? []).map((r) => {
    const m = Array.isArray(r.membros) ? r.membros[0] : r.membros;
    const u = m?.usuarios
      ? Array.isArray(m.usuarios)
        ? m.usuarios[0]
        : m.usuarios
      : null;
    const origemJogo = Array.isArray(r.origem_jogo)
      ? r.origem_jogo[0]
      : r.origem_jogo;
    const utilizadoJogo = Array.isArray(r.utilizado_jogo)
      ? r.utilizado_jogo[0]
      : r.utilizado_jogo;

    return {
      id: r.id,
      membro_id: r.membro_id,
      apelido: m?.apelido ?? "Membro",
      nome: u?.nome ?? m?.apelido ?? "Membro",
      valor: Number(r.valor),
      status: r.status as "disponivel" | "utilizado" | "estornado",
      motivo: r.motivo,
      criado_em: r.criado_em,
      utilizado_em: r.utilizado_em,
      origem_jogo_data: origemJogo?.data_hora ?? null,
      utilizado_jogo_data: utilizadoJogo?.data_hora ?? null,
    };
  });

  const totalDisponivel = creditos
    .filter((c) => c.status === "disponivel")
    .reduce((acc, c) => acc + c.valor, 0);
  const totalUtilizado = creditos
    .filter((c) => c.status === "utilizado")
    .reduce((acc, c) => acc + c.valor, 0);

  return jsonOk({
    creditos,
    resumo: {
      quantidadeDisponivel: creditos.filter((c) => c.status === "disponivel")
        .length,
      totalDisponivel,
      quantidadeUtilizado: creditos.filter((c) => c.status === "utilizado")
        .length,
      totalUtilizado,
    },
  });
}
