import "server-only";
import type { TimeLetra } from "@/src/domain/partidas";
import {
  calcularResumoTemporada,
  type EstatisticasTemporada,
  type PartidaSimples,
} from "@/src/domain/temporada";
import { getDb } from "@/src/server/db";

export async function obterEstatisticasTemporadaUsuario(
  usuarioId: string,
  nomeFallback: string,
): Promise<EstatisticasTemporada> {
  const ano = new Date().getFullYear();
  const inicioAnoIso = `${ano}-01-01T00:00:00.000Z`;
  const primeiroNome = nomeFallback.trim().split(/\s+/)[0] || nomeFallback;

  const db = getDb();

  const { data: membros } = await db
    .from("membros")
    .select("id, grupo_id, apelido, posicao, grupos!inner(nome)")
    .eq("usuario_id", usuarioId)
    .eq("status", "ativo");

  const listaMembros = membros ?? [];
  if (listaMembros.length === 0) {
    return calcularResumoTemporada({
      ano,
      apelido: primeiroNome,
      posicao: "linha",
      grupoNome: null,
      jogosIdsParticipados: [],
      alocacoesPorJogo: new Map(),
      partidasEncerradas: [],
      gols: 0,
      assistencias: 0,
    });
  }

  const primeiroMembro = listaMembros[0];
  const grupoPrimeiro = Array.isArray(primeiroMembro.grupos)
    ? primeiroMembro.grupos[0]
    : primeiroMembro.grupos;

  const membroIds = listaMembros.map((m) => m.id as string);

  const { data: inscricoesRows } = await db
    .from("inscricoes")
    .select("id, jogo_id, tipo, situacao, jogos!inner(id, data_hora, status)")
    .in("membro_id", membroIds)
    .eq("situacao", "ativa")
    .gte("jogos.data_hora", inicioAnoIso);

  const inscricoes = inscricoesRows ?? [];
  if (inscricoes.length === 0) {
    return calcularResumoTemporada({
      ano,
      apelido: (primeiroMembro.apelido as string) || primeiroNome,
      posicao:
        primeiroMembro.posicao === "goleiro" ? "goleiro" : "linha",
      grupoNome: (grupoPrimeiro?.nome as string | undefined) ?? null,
      jogosIdsParticipados: [],
      alocacoesPorJogo: new Map(),
      partidasEncerradas: [],
      gols: 0,
      assistencias: 0,
    });
  }

  const inscricaoIds = inscricoes.map((i) => i.id as string);
  const jogoIds = Array.from(new Set(inscricoes.map((i) => i.jogo_id as string)));

  // Jogos em que o jogador entrou como titular ativo (ou que tenham alocação no sorteio)
  const jogosTitularIds = inscricoes
    .filter((i) => i.tipo === "titular")
    .map((i) => i.jogo_id as string);

  const [golsRes, assistenciasRes, alocacoesRes, partidasRes] =
    await Promise.all([
      db
        .from("partida_eventos")
        .select("id")
        .in("autor_inscricao_id", inscricaoIds)
        .eq("tipo", "gol"),
      db
        .from("partida_eventos")
        .select("id")
        .in("assistencia_inscricao_id", inscricaoIds),
      db
        .from("sorteio_alocacoes")
        .select(
          "inscricao_id, time, sorteios!inner(id, jogo_id, status, versao)",
        )
        .in("inscricao_id", inscricaoIds)
        .in("sorteios.status", ["confirmado", "desatualizado"]),
      db
        .from("partidas")
        .select("jogo_id, time_casa, time_visitante, vencedor")
        .in("jogo_id", jogoIds)
        .eq("status", "encerrada"),
    ]);

  // Escolhe a alocação do sorteio de maior versão por jogo
  const melhorAlocacaoPorJogo = new Map<
    string,
    { versao: number; time: TimeLetra }
  >();
  for (const row of alocacoesRes.data ?? []) {
    const s = Array.isArray(row.sorteios) ? row.sorteios[0] : row.sorteios;
    if (!s?.jogo_id) continue;
    const jId = s.jogo_id as string;
    const versao = Number(s.versao) || 0;
    const atual = melhorAlocacaoPorJogo.get(jId);
    if (!atual || versao >= atual.versao) {
      melhorAlocacaoPorJogo.set(jId, {
        versao,
        time: row.time as TimeLetra,
      });
    }
  }

  const alocacoesPorJogo = new Map<string, TimeLetra>();
  for (const [jId, info] of melhorAlocacaoPorJogo.entries()) {
    alocacoesPorJogo.set(jId, info.time);
  }

  const partidasEncerradas: PartidaSimples[] = (partidasRes.data ?? []).map(
    (p) => ({
      jogoId: p.jogo_id as string,
      timeCasa: p.time_casa as TimeLetra,
      timeVisitante: p.time_visitante as TimeLetra,
      vencedor: (p.vencedor as TimeLetra | "empate" | null) ?? null,
    }),
  );

  const jogosParticipados = [
    ...jogosTitularIds,
    ...Array.from(alocacoesPorJogo.keys()),
  ];

  return calcularResumoTemporada({
    ano,
    apelido: (primeiroMembro.apelido as string) || primeiroNome,
    posicao: primeiroMembro.posicao === "goleiro" ? "goleiro" : "linha",
    grupoNome: (grupoPrimeiro?.nome as string | undefined) ?? null,
    jogosIdsParticipados: jogosParticipados,
    alocacoesPorJogo,
    partidasEncerradas,
    gols: (golsRes.data ?? []).length,
    assistencias: (assistenciasRes.data ?? []).length,
  });
}
