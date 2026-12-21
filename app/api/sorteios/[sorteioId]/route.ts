import { connection } from "next/server";
import { temPermissaoGestao } from "@/src/domain/permissoes";
import { ehModoJogadorSimulado } from "@/src/server/auth/sessao";
import { getDb } from "@/src/server/db";
import {
  exigirPermissaoGrupo,
  jsonErro,
  jsonOk,
  obterPermissoesDoGrupo,
} from "@/src/server/guards";
import { sanitizarAvaliacaoPorPermissao } from "@/src/domain/sorteio/tipos";
import { avaliarSorteioCompleto } from "@/src/server/sorteio";

export async function GET(
  _request: Request,
  context: { params: Promise<{ sorteioId: string }> },
) {
  await connection();
  const { sorteioId } = await context.params;

  const { data: s, error } = await getDb()
    .from("sorteios")
    .select("id, status, jogos!inner(grupo_id)")
    .eq("id", sorteioId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!s) return jsonErro("sorteio_nao_encontrado", 404);

  const jogo = Array.isArray(s.jogos) ? s.jogos[0] : s.jogos;
  const auth = await exigirPermissaoGrupo(jogo.grupo_id, "membro");
  if (!auth.ok) return auth.resposta;

  const permissoesGrupo = await obterPermissoesDoGrupo(jogo.grupo_id);
  const ctxPerm = {
    isSuperadmin: auth.dados.usuario.is_superadmin,
    modoJogadorSimulado: ehModoJogadorSimulado(auth.dados.usuario),
    papelAdm: Boolean(auth.dados.membro?.papel_adm),
    papelFiscal: Boolean(auth.dados.membro?.papel_fiscal),
    permissoes: permissoesGrupo,
  };
  const podeGestao = temPermissaoGestao(ctxPerm, "sorteio.gerenciar");
  const podeVerEstrelas = temPermissaoGestao(ctxPerm, "sort.ver_estrelas");

  if (!podeGestao && s.status !== "confirmado" && s.status !== "desatualizado") {
    return jsonErro("sem_permissao", 403);
  }

  const avaliacao = await avaliarSorteioCompleto(sorteioId);
  if (!avaliacao) return jsonErro("sorteio_nao_encontrado", 404);

  // Jogador comum nunca recebe estrelas
  if (!podeGestao) {
    return jsonOk({
      sorteio: avaliacao.sorteio,
      alocacoes: avaliacao.alocacoes.map((a) => ({
        inscricaoId: a.inscricaoId,
        membroId: a.membroId,
        apelido: a.apelido,
        time: a.time,
        papel: a.papel,
      })),
    });
  }

  return jsonOk(sanitizarAvaliacaoPorPermissao(avaliacao, podeVerEstrelas));
}
