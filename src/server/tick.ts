import "server-only";
import { calcularRodadaAtual } from "@/src/domain/cronograma";
import { getDb } from "@/src/server/db";
import { registrarLog } from "@/src/server/logs";
import { executarPromocoesERemocoesJogo } from "@/src/server/promocao";
import { executarLimpezaComprovantesGrupo } from "@/src/server/storage";

export interface ResultadoTickGrupo {
  grupoId: string;
  jogoId: string | null;
  status: string | null;
  abriuAgora: boolean;
  encerrados: number;
  removidosNaoPagos: number;
  suplentesPromovidos: number;
  comprovantesLimpos: number;
}

/**
 * Executa as ações automáticas de cronograma para um grupo de forma idempotente.
 * Chamada tanto por GET /api/tick (cron externo) quanto antes das rotas de jogo/lista.
 */
export async function executarTickGrupo(
  grupoId: string,
  agora = new Date(),
): Promise<ResultadoTickGrupo> {
  const db = getDb();

  const { data: grupo } = await db
    .from("grupos")
    .select("id, fuso, config")
    .eq("id", grupoId)
    .maybeSingle();

  if (!grupo) {
    return {
      grupoId,
      jogoId: null,
      status: null,
      abriuAgora: false,
      encerrados: 0,
      removidosNaoPagos: 0,
      suplentesPromovidos: 0,
      comprovantesLimpos: 0,
    };
  }

  const fuso = grupo.fuso || "America/Sao_Paulo";
  const rodada = calcularRodadaAtual(agora, grupo.config, fuso);

  // 1. Encerra jogos anteriores que já passaram há mais de 3 horas
  const limiteEncerrar = new Date(
    agora.getTime() - 3 * 60 * 60 * 1000,
  ).toISOString();

  const { data: encerradosRows } = await db
    .from("jogos")
    .update({ status: "encerrado" })
    .eq("grupo_id", grupoId)
    .in("status", ["agendado", "aberto", "fechado", "sorteado"])
    .lt("data_hora", limiteEncerrar)
    .select("id");

  // 2. Garante a existência do jogo da rodada atual (idempotente via unique grupo_id, data_hora)
  const dataHoraIso = rodada.dataHoraJogo.toISOString();
  await db.from("jogos").upsert(
    {
      grupo_id: grupoId,
      data_hora: dataHoraIso,
      valor: rodada.valor,
      status: "agendado",
    },
    { onConflict: "grupo_id,data_hora", ignoreDuplicates: true },
  );

  const { data: jogo } = await db
    .from("jogos")
    .select("id, status, data_hora, valor, aberto_em")
    .eq("grupo_id", grupoId)
    .eq("data_hora", dataHoraIso)
    .maybeSingle();

  if (!jogo) {
    const comprovantesLimpos = await executarLimpezaComprovantesGrupo(
      grupoId,
      fuso,
      agora,
    );
    return {
      grupoId,
      jogoId: null,
      status: null,
      abriuAgora: false,
      encerrados: encerradosRows?.length ?? 0,
      removidosNaoPagos: 0,
      suplentesPromovidos: 0,
      comprovantesLimpos,
    };
  }

  // 3. Abre a lista automaticamente se chegou no horário de abertura e o jogo ainda está agendado
  let abriuAgora = false;
  let statusFinal = jogo.status;

  if (jogo.status === "agendado" && rodada.deveEstarAberto) {
    const { data: atualizado } = await db
      .from("jogos")
      .update({
        status: "aberto",
        aberto_em: agora.toISOString(),
      })
      .eq("id", jogo.id)
      .eq("status", "agendado")
      .select("id, status")
      .maybeSingle();

    if (atualizado) {
      abriuAgora = true;
      statusFinal = atualizado.status;
      await registrarLog({
        grupoId,
        acao: "lista_aberta_automaticamente",
        entidade: "jogos",
        entidadeId: jogo.id,
        antes: { status: "agendado" },
        depois: { status: "aberto" },
      });
    }
  }

  // 4. Processa remoções por não pagamento (16:00 / 10 min) e promoções de suplentes (até 16:20)
  let removidosNaoPagos = 0;
  let suplentesPromovidos = 0;

  if (statusFinal === "aberto" || statusFinal === "fechado") {
    const resumo = await executarPromocoesERemocoesJogo(jogo.id, agora);
    removidosNaoPagos = resumo.removidos;
    suplentesPromovidos = resumo.promovidos;
  }

  // 5. Limpeza de comprovantes na quinta-feira 00:00 (PRD 12.3)
  const comprovantesLimpos = await executarLimpezaComprovantesGrupo(
    grupoId,
    fuso,
    agora,
  );

  // 6. Retenção de 90 dias (PRD 12.3): exclui jogos com mais de 90 dias (cascade limpa inscrições, pagamentos e sorteios)
  const limite90Dias = new Date(
    agora.getTime() - 90 * 24 * 60 * 60 * 1000,
  ).toISOString();

  const { data: jogosAntigos } = await db
    .from("jogos")
    .delete()
    .eq("grupo_id", grupoId)
    .lt("data_hora", limite90Dias)
    .select("id");

  if (jogosAntigos && jogosAntigos.length > 0) {
    await registrarLog({
      grupoId,
      acao: "retencao_90_dias_executada",
      entidade: "jogos",
      depois: { jogos_excluidos: jogosAntigos.length },
    });
  }

  return {
    grupoId,
    jogoId: jogo.id,
    status: statusFinal,
    abriuAgora,
    encerrados: encerradosRows?.length ?? 0,
    removidosNaoPagos,
    suplentesPromovidos,
    comprovantesLimpos,
  };
}

export async function executarTickTodosGrupos(agora = new Date()) {
  const { data: grupos, error } = await getDb()
    .from("grupos")
    .select("id");

  if (error || !grupos) {
    throw new Error("Falha ao listar grupos no tick");
  }

  const resultados: ResultadoTickGrupo[] = [];
  for (const g of grupos) {
    resultados.push(await executarTickGrupo(g.id, agora));
  }
  return resultados;
}
