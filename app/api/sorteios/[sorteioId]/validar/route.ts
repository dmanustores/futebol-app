import { sanitizarAvaliacaoPorPermissao } from "@/src/domain/sorteio/tipos";
import { getDb } from "@/src/server/db";
import {
  exigirPermissaoAcao,
  jsonErro,
  jsonOk,
  verificarPermissaoAcaoMembro,
} from "@/src/server/guards";
import { avaliarSorteioCompleto } from "@/src/server/sorteio";

export async function POST(
  _request: Request,
  context: { params: Promise<{ sorteioId: string }> },
) {
  const { sorteioId } = await context.params;
  const { data: s } = await getDb()
    .from("sorteios")
    .select("id, jogos!inner(grupo_id)")
    .eq("id", sorteioId)
    .maybeSingle();

  if (!s) return jsonErro("sorteio_nao_encontrado", 404);

  const jogo = Array.isArray(s.jogos) ? s.jogos[0] : s.jogos;
  const auth = await exigirPermissaoAcao(jogo.grupo_id, "sorteio.gerenciar");
  if (!auth.ok) return auth.resposta;

  const avaliacao = await avaliarSorteioCompleto(sorteioId);
  if (!avaliacao) return jsonErro("sorteio_nao_encontrado", 404);

  const podeVerEstrelas = verificarPermissaoAcaoMembro(
    auth.dados.usuario,
    auth.dados.membro,
    auth.dados.permissoes,
    "sort.ver_estrelas",
  ).ok;

  return jsonOk({
    ok: true,
    ...sanitizarAvaliacaoPorPermissao(avaliacao, podeVerEstrelas),
  });
}
