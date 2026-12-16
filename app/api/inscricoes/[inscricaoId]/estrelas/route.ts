import { after } from "next/server";
import { atualizarEstrelasSchema } from "@/src/schemas/membros";
import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import { exigirNenhumaPartidaIniciada } from "@/src/server/sorteio";

/**
 * PATCH /api/inscricoes/[inscricaoId]/estrelas
 * Define as estrelas (1 a 5 ou null) de um convidado (suplente ou titular promovido).
 * Permitido para ADM, Fiscal ou Superadmin.
 * Estrelas de membros fixos do grupo continuam exclusivas do ADM via /api/membros/[membroId]/estrelas.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ inscricaoId: string }> },
) {
  const { inscricaoId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = atualizarEstrelasSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const db = getDb();
  const { data: inscricao, error: erroBusca } = await db
    .from("inscricoes")
    .select(
      "id, jogo_id, eh_convidado, convidado_nome, convidado_estrelas, posicao, situacao, jogos!inner(grupo_id)",
    )
    .eq("id", inscricaoId)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!inscricao) return jsonErro("inscricao_nao_encontrada", 404);

  const jogo = Array.isArray(inscricao.jogos)
    ? inscricao.jogos[0]
    : inscricao.jogos;

  const [auth, travaPartida] = await Promise.all([
    exigirPermissaoAcao(jogo.grupo_id, "sort.estrelas_jogo"),
    exigirNenhumaPartidaIniciada(inscricao.jogo_id),
  ]);
  if (!auth.ok) return auth.resposta;
  if (!travaPartida.ok) return travaPartida.resposta;

  if (!inscricao.eh_convidado) {
    return jsonErro(
      "Somente convidados podem ter estrelas definidas por aqui. Estrelas de membros são definidas pelo ADM na gestão de membros.",
      400,
      "nao_eh_convidado",
    );
  }

  const { estrelas } = parsed.data;

  if (inscricao.posicao === "goleiro" && estrelas !== null) {
    return jsonErro(
      "Goleiros não utilizam estrelas.",
      400,
      "goleiro_sem_estrelas",
    );
  }

  const { error: erroUpdate } = await db
    .from("inscricoes")
    .update({ convidado_estrelas: estrelas })
    .eq("id", inscricaoId);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  after(async () => {
    await registrarLog({
      grupoId: jogo.grupo_id,
      usuarioId: auth.dados.usuario.id,
      acao: "convidado_estrelas_atualizadas",
      entidade: "inscricoes",
      entidadeId: inscricaoId,
      antes: { convidado_estrelas: inscricao.convidado_estrelas },
      depois: { convidado_estrelas: estrelas, convidado_nome: inscricao.convidado_nome },
    });
  });

  return jsonOk({ ok: true, estrelas });
}
