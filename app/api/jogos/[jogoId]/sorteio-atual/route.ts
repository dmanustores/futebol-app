import { connection } from "next/server";
import { extrairNomesTimesJogo } from "@/src/domain/coletes";
import { getDb } from "@/src/server/db";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";
import {
  avaliarSorteioCompleto,
  obterTitularesParaSorteio,
} from "@/src/server/sorteio";
import { executarTickGrupo } from "@/src/server/tick";

/**
 * GET /api/jogos/[jogoId]/sorteio-atual
 * Retorna o sorteio mais recente do jogo.
 * - Jogador comum recebe apenas sorteio confirmado/desatualizado, SEM estrelas.
 * - Fiscal/ADM/Superadmin recebe o último rascunho/confirmado + titulares com estrelas.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  await connection();
  const { jogoId } = await context.params;
  const db = getDb();

  const { data: jogo, error } = await db
    .from("jogos")
    .select("id, grupo_id, data_hora, status, nomes_times")
    .eq("id", jogoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const auth = await exigirPermissaoGrupo(jogo.grupo_id, "membro");
  if (!auth.ok) return auth.resposta;

  await executarTickGrupo(jogo.grupo_id);

  const nomesTimes = extrairNomesTimesJogo(jogo.nomes_times);

  const podeGestao =
    auth.dados.usuario.is_superadmin ||
    Boolean(auth.dados.membro?.papel_adm) ||
    Boolean(auth.dados.membro?.papel_fiscal);

  const podeLiberarIncompleto =
    auth.dados.usuario.is_superadmin || Boolean(auth.dados.membro?.papel_adm);

  let query = db
    .from("sorteios")
    .select("id, status")
    .eq("jogo_id", jogoId)
    .order("versao", { ascending: false })
    .limit(1);

  if (!podeGestao) {
    query = query.in("status", ["confirmado", "desatualizado"]);
  }

  const { data: ultimo } = await query.maybeSingle();

  if (!podeGestao) {
    if (!ultimo) {
      return jsonOk({ jogo, nomesTimes, sorteio: null, alocacoes: [] });
    }
    const av = await avaliarSorteioCompleto(ultimo.id);
    if (!av) return jsonOk({ jogo, nomesTimes, sorteio: null, alocacoes: [] });
    return jsonOk({
      jogo,
      nomesTimes,
      sorteio: av.sorteio,
      alocacoes: av.alocacoes.map((a) => ({
        inscricaoId: a.inscricaoId,
        membroId: a.membroId,
        apelido: a.apelido,
        time: a.time,
        papel: a.papel,
      })),
    });
  }

  const titulares = await obterTitularesParaSorteio(jogoId);
  const avaliacao = ultimo ? await avaliarSorteioCompleto(ultimo.id) : null;

  return jsonOk({
    jogo,
    nomesTimes,
    permissoes: { podeGestao, podeLiberarIncompleto },
    titulares: avaliacao?.titulares ?? titulares,
    sorteio: avaliacao?.sorteio ?? null,
    alocacoes: avaliacao?.alocacoes ?? [],
    validacaoDura: avaliacao?.validacaoDura ?? null,
    penalidades: avaliacao?.penalidades ?? null,
    repeticao: avaliacao?.repeticao ?? null,
  });
}
