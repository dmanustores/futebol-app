import { connection } from "next/server";
import { getDb } from "@/src/server/db";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";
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

  const podeGestao =
    auth.dados.usuario.is_superadmin ||
    Boolean(auth.dados.membro?.papel_adm) ||
    Boolean(auth.dados.membro?.papel_fiscal);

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

  return jsonOk(avaliacao);
}
