import { connection } from "next/server";
import { extrairNomesTimesJogo } from "@/src/domain/coletes";
import { ordenarFilaSuplentes } from "@/src/domain/inscricao";
import { calcularClassificacaoDia, type TimeLetra } from "@/src/domain/partidas";
import { calcularLimitesListaGrupo } from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import { exigirVisibilidadeJogador, jsonErro, jsonOk } from "@/src/server/guards";
import {
  obterContextoPlanoGrupo,
  respostaPlanoRestrito,
} from "@/src/server/planos";

/**
 * GET /api/grupos/[grupoId]/historico
 * Lista rodadas encerradas (últimos 90 dias) e retorna os detalhes somente leitura
 * (lista final + times sorteados) da rodada selecionada (ou da mais recente).
 * Nunca expõe estrelas nem métricas internas de gestão.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;
  const jogoIdQuery = new URL(request.url).searchParams.get("jogoId");

  const auth = await exigirVisibilidadeJogador(grupoId, "jog.historico");
  if (!auth.ok) return auth.resposta;

  const ctxPlano = await obterContextoPlanoGrupo(grupoId);
  if (ctxPlano && !ctxPlano.permissoes.permiteHistoricoPartidas) {
    return respostaPlanoRestrito(
      "O Histórico de partidas está disponível no plano PRO.",
    );
  }

  const db = getDb();

  const [grupoRes, jogosRes] = await Promise.all([
    db
      .from("grupos")
      .select("id, nome, fuso, config")
      .eq("id", grupoId)
      .maybeSingle(),
    db
      .from("jogos")
      .select("id, data_hora, valor, status, nomes_times")
      .eq("grupo_id", grupoId)
      .eq("status", "encerrado")
      .order("data_hora", { ascending: false })
      .limit(20),
  ]);

  if (grupoRes.error || jogosRes.error) {
    return jsonErro("falha_banco", 500);
  }
  if (!grupoRes.data) {
    return jsonErro("grupo_nao_encontrado", 404);
  }

  const grupo = {
    id: grupoRes.data.id,
    nome: grupoRes.data.nome,
    fuso: grupoRes.data.fuso || "America/Sao_Paulo",
  };
  const limites = calcularLimitesListaGrupo(grupoRes.data.config);

  const jogos = jogosRes.data ?? [];
  if (jogos.length === 0) {
    return jsonOk({
      grupo,
      limites,
      rodadas: [],
      detalhe: null,
    });
  }

  const jogoIds = jogos.map((j) => j.id);
  const jogoSelecionado =
    (jogoIdQuery ? jogos.find((j) => j.id === jogoIdQuery) : null) ?? jogos[0];

  const [
    resumoInscricoesRes,
    resumoSorteiosRes,
    resumoPartidasRes,
    inscricoesDetalheRes,
    sorteioDetalheRes,
    partidasDetalheRes,
  ] = await Promise.all([
    db
      .from("inscricoes")
      .select("jogo_id, tipo")
      .in("jogo_id", jogoIds)
      .eq("situacao", "ativa"),
    db
      .from("sorteios")
      .select("jogo_id")
      .in("jogo_id", jogoIds)
      .in("status", ["confirmado", "desatualizado"]),
    db
      .from("partidas")
      .select("jogo_id")
      .in("jogo_id", jogoIds)
      .eq("status", "encerrada"),
    db
      .from("inscricoes")
      .select(
        "id, tipo, ordem, posicao, situacao, status_pagamento, com_advertencia, eh_convidado, convidado_nome, membro:membros!inscricoes_membro_id_fkey(apelido)",
      )
      .eq("jogo_id", jogoSelecionado.id)
      .in("situacao", ["ativa", "removida_nao_pago"])
      .order("ordem", { ascending: true }),
    db
      .from("sorteios")
      .select("id, versao, status, goleiros_fixos, confirmado_em")
      .eq("jogo_id", jogoSelecionado.id)
      .in("status", ["confirmado", "desatualizado"])
      .order("versao", { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from("partidas")
      .select(
        "id, numero, time_casa, time_visitante, gols_casa, gols_visitante, vencedor, proximo_fora",
      )
      .eq("jogo_id", jogoSelecionado.id)
      .eq("status", "encerrada")
      .order("numero", { ascending: true }),
  ]);

  if (
    inscricoesDetalheRes.error ||
    sorteioDetalheRes.error ||
    partidasDetalheRes.error
  ) {
    return jsonErro("falha_banco", 500);
  }

  const contagemPorJogo = new Map<
    string,
    { titulares: number; suplentes: number }
  >();
  for (const row of resumoInscricoesRes.data ?? []) {
    const atual = contagemPorJogo.get(row.jogo_id) ?? {
      titulares: 0,
      suplentes: 0,
    };
    if (row.tipo === "titular") atual.titulares += 1;
    else if (row.tipo === "suplente") atual.suplentes += 1;
    contagemPorJogo.set(row.jogo_id, atual);
  }

  const contagemPartidasPorJogo = new Map<string, number>();
  for (const row of resumoPartidasRes.data ?? []) {
    contagemPartidasPorJogo.set(
      row.jogo_id,
      (contagemPartidasPorJogo.get(row.jogo_id) ?? 0) + 1,
    );
  }

  const jogosComSorteio = new Set(
    (resumoSorteiosRes.data ?? []).map((s) => s.jogo_id),
  );

  const rodadas = jogos.map((j) => {
    const cont = contagemPorJogo.get(j.id) ?? { titulares: 0, suplentes: 0 };
    return {
      id: j.id,
      data_hora: j.data_hora,
      valor: Number(j.valor),
      status: j.status,
      titulares: cont.titulares,
      suplentes: cont.suplentes,
      temSorteio: jogosComSorteio.has(j.id),
      totalPartidas: contagemPartidasPorJogo.get(j.id) ?? 0,
    };
  });

  const todasInscricoes = (inscricoesDetalheRes.data ?? []).map((item) => {
    const m = Array.isArray(item.membro) ? item.membro[0] : item.membro;
    const ehConvidado = Boolean(item.eh_convidado);
    return {
      id: item.id,
      tipo: item.tipo as "titular" | "suplente",
      ordem: item.ordem,
      posicao: item.posicao as "linha" | "goleiro",
      situacao: item.situacao as "ativa" | "removida_nao_pago",
      status_pagamento: item.status_pagamento as
        | "pendente"
        | "pago"
        | "local"
        | "contestado"
        | "mensalista",
      com_advertencia: Boolean(item.com_advertencia),
      eh_convidado: ehConvidado,
      apelido: ehConvidado
        ? (item.convidado_nome ?? "Convidado")
        : (m?.apelido ?? "Jogador"),
    };
  });

  const titulares = todasInscricoes.filter(
    (i) => i.situacao === "ativa" && i.tipo === "titular",
  );
  const suplentes = ordenarFilaSuplentes(
    todasInscricoes.filter(
      (i) => i.situacao === "ativa" && i.tipo === "suplente",
    ),
  );
  const naoPagos = todasInscricoes.filter(
    (i) => i.situacao === "removida_nao_pago",
  );

  const sorteio = sorteioDetalheRes.data ?? null;
  let alocacoes: Array<{
    inscricaoId: string;
    apelido: string;
    time: TimeLetra | "FIXO";
    papel: "goleiro" | "linha";
  }> = [];

  if (sorteio) {
    const { data: alocRows } = await db
      .from("sorteio_alocacoes")
      .select(
        "inscricao_id, time, papel, inscricoes!inner(eh_convidado, convidado_nome, membro:membros!inscricoes_membro_id_fkey(apelido))",
      )
      .eq("sorteio_id", sorteio.id);

    alocacoes = (alocRows ?? []).map((row) => {
      const insc = Array.isArray(row.inscricoes)
        ? row.inscricoes[0]
        : row.inscricoes;
      const membro = insc?.membro
        ? Array.isArray(insc.membro)
          ? insc.membro[0]
          : insc.membro
        : null;
      return {
        inscricaoId: row.inscricao_id,
        apelido: insc?.eh_convidado
          ? (insc.convidado_nome ?? "Convidado")
          : (membro?.apelido ?? "Jogador"),
        time: row.time as TimeLetra | "FIXO",
        papel: row.papel as "goleiro" | "linha",
      };
    });
  }

  const nomesTimes = extrairNomesTimesJogo(jogoSelecionado.nomes_times);
  const partidas = (partidasDetalheRes.data ?? []).map((p) => ({
    id: p.id as string,
    numero: Number(p.numero),
    time_casa: p.time_casa as TimeLetra,
    time_visitante: p.time_visitante as TimeLetra,
    gols_casa: Number(p.gols_casa),
    gols_visitante: Number(p.gols_visitante),
    vencedor: (p.vencedor as TimeLetra | "empate" | null) ?? null,
    proximo_fora: (p.proximo_fora as TimeLetra | null) ?? null,
  }));
  const classificacao =
    partidas.length > 0
      ? calcularClassificacaoDia(partidas, limites.quantidadeTimes)
      : [];

  return jsonOk({
    grupo,
    limites,
    rodadas,
    detalhe: {
      jogo: {
        id: jogoSelecionado.id,
        data_hora: jogoSelecionado.data_hora,
        valor: Number(jogoSelecionado.valor),
        status: jogoSelecionado.status,
      },
      nomesTimes,
      partidas,
      classificacao,
      titulares,
      suplentes,
      naoPagos,
      sorteio,
      alocacoes,
    },
  });
}
