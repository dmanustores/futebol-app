import { connection } from "next/server";
import { calcularRodadaAtual } from "@/src/domain/cronograma";
import { podeJogadorCancelar } from "@/src/domain/inscricao";
import { getDb } from "@/src/server/db";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";
import { executarTickGrupo } from "@/src/server/tick";

export async function GET(
  _request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;

  const auth = await exigirPermissaoGrupo(grupoId, "membro");
  if (!auth.ok) return auth.resposta;

  const agora = new Date();
  const tick = await executarTickGrupo(grupoId, agora);

  const db = getDb();
  const { data: grupo } = await db
    .from("grupos")
    .select("id, nome, fuso, config")
    .eq("id", grupoId)
    .maybeSingle();

  if (!grupo) return jsonErro("grupo_nao_encontrado", 404);

  const fuso = grupo.fuso || "America/Sao_Paulo";
  const rodada = calcularRodadaAtual(agora, grupo.config, fuso);

  if (!tick.jogoId) {
    return jsonOk({
      grupo: { id: grupo.id, nome: grupo.nome, fuso },
      jogo: null,
    });
  }

  const { data: jogo, error } = await db
    .from("jogos")
    .select("id, grupo_id, data_hora, valor, status, aberto_em, aberto_por")
    .eq("id", tick.jogoId)
    .single();

  if (error || !jogo) return jsonErro("falha_banco", 500);

  const { data: inscricoesAtivas } = await db
    .from("inscricoes")
    .select(
      "id, membro_id, tipo, ordem, posicao, forma_pagamento, status_pagamento, prazo_pagamento, promovido_em, com_advertencia",
    )
    .eq("jogo_id", jogo.id)
    .eq("situacao", "ativa");

  const lista = inscricoesAtivas ?? [];
  const titulares = lista.filter((i) => i.tipo === "titular").length;
  const suplentes = lista.filter((i) => i.tipo === "suplente").length;

  const membro = auth.dados.membro;
  const minhaInscricao = membro
    ? (lista.find((i) => i.membro_id === membro.id) ?? null)
    : null;

  const podeLiberar =
    auth.dados.usuario.is_superadmin ||
    Boolean(membro?.papel_adm) ||
    Boolean(membro?.papel_fiscal);

  const podeCancelar =
    Boolean(minhaInscricao) &&
    ["aberto", "fechado"].includes(jogo.status) &&
    podeJogadorCancelar(agora, rodada.dataHoraPrazoPagamento);

  return jsonOk({
    grupo: { id: grupo.id, nome: grupo.nome, fuso },
    jogo: {
      ...jogo,
      valor: Number(jogo.valor),
      abertura_prevista: rodada.dataHoraAbertura.toISOString(),
      prazo_pagamento_padrao: rodada.dataHoraPrazoPagamento.toISOString(),
      titulares,
      suplentes,
      vagas_totais: 20,
    },
    membro: membro
      ? {
          id: membro.id,
          apelido: membro.apelido,
          posicao: membro.posicao,
        }
      : null,
    minhaInscricao,
    permissoes: {
      podeLiberar,
      podeInscrever: Boolean(membro && membro.status === "ativo"),
      podeCancelar,
    },
  });
}
