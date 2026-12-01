import { connection } from "next/server";
import { ordenarFilaSuplentes } from "@/src/domain/inscricao";
import { getDb } from "@/src/server/db";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";
import { executarTickGrupo } from "@/src/server/tick";

/**
 * GET /api/jogos/[jogoId]/lista
 * Retorna titulares (1..15), suplentes (16..20) e não pagos.
 * Nunca expõe estrelas (mesmo para ADM/fiscal, esta tela é a lista pública do grupo).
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
    .select("id, grupo_id, data_hora, valor, status, aberto_em")
    .eq("id", jogoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const auth = await exigirPermissaoGrupo(jogo.grupo_id, "membro");
  if (!auth.ok) return auth.resposta;

  const tick = await executarTickGrupo(jogo.grupo_id);

  // Reaproveita o jogo atualizado do tick sem fazer nova consulta quando for o mesmo jogo
  const jogoAtualizado =
    tick.jogo && tick.jogo.id === jogoId
      ? {
          id: tick.jogo.id,
          grupo_id: tick.jogo.grupo_id,
          data_hora: tick.jogo.data_hora,
          valor: tick.jogo.valor,
          status: tick.jogo.status,
          aberto_em: tick.jogo.aberto_em,
        }
      : (
          await db
            .from("jogos")
            .select("id, grupo_id, data_hora, valor, status, aberto_em")
            .eq("id", jogoId)
            .single()
        ).data;

  const { data: inscricoes, error: erroLista } = await db
    .from("inscricoes")
    .select(
      "id, membro_id, tipo, ordem, posicao, situacao, forma_pagamento, status_pagamento, prazo_pagamento, promovido_em, com_advertencia, criado_em, membros!inner(apelido, usuarios!inner(nome))",
    )
    .eq("jogo_id", jogoId)
    .in("situacao", ["ativa", "removida_nao_pago"])
    .order("ordem", { ascending: true });

  if (erroLista) return jsonErro("falha_banco", 500);

  const formatar = (item: (typeof inscricoes)[number]) => {
    const m = Array.isArray(item.membros) ? item.membros[0] : item.membros;
    const u = Array.isArray(m.usuarios) ? m.usuarios[0] : m.usuarios;
    return {
      id: item.id,
      membro_id: item.membro_id,
      tipo: item.tipo,
      ordem: item.ordem,
      posicao: item.posicao,
      situacao: item.situacao,
      forma_pagamento: item.forma_pagamento,
      status_pagamento: item.status_pagamento,
      prazo_pagamento: item.prazo_pagamento,
      promovido_em: item.promovido_em,
      com_advertencia: Boolean(item.com_advertencia),
      apelido: m.apelido,
      nome: u.nome,
    };
  };

  const todas = (inscricoes ?? []).map(formatar);
  const titulares = todas.filter(
    (i) => i.situacao === "ativa" && i.tipo === "titular",
  );
  const suplentes = ordenarFilaSuplentes(
    todas.filter((i) => i.situacao === "ativa" && i.tipo === "suplente"),
  );
  const naoPagos = todas.filter((i) => i.situacao === "removida_nao_pago");

  const meuMembroId = auth.dados.membro?.id ?? null;
  const minhaInscricao = meuMembroId
    ? (todas.find(
        (i) => i.situacao === "ativa" && i.membro_id === meuMembroId,
      ) ?? null)
    : null;

  const podeRemoverAdm =
    auth.dados.usuario.is_superadmin || Boolean(auth.dados.membro?.papel_adm);

  return jsonOk({
    jogo: {
      ...(jogoAtualizado ?? jogo),
      valor: Number((jogoAtualizado ?? jogo).valor),
    },
    titulares,
    suplentes,
    naoPagos,
    minhaInscricao,
    permissoes: {
      podeRemoverAdm,
    },
  });
}
