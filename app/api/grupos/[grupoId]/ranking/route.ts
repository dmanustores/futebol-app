import { connection } from "next/server";
import type { TimeLetra } from "@/src/domain/partidas";
import {
  calcularRankingTemporadaGrupo,
  type EventoRankingSimples,
  type PartidaSimples,
} from "@/src/domain/temporada";
import { getDb } from "@/src/server/db";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";

/**
 * GET /api/grupos/[grupoId]/ranking
 * Retorna o ranking da temporada atual (gols, assistências, vitórias, rodadas e aproveitamento)
 * dos membros do grupo. Nunca expõe estrelas nem métricas internas de gestão.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;

  const auth = await exigirPermissaoGrupo(grupoId, "membro");
  if (!auth.ok) return auth.resposta;

  const db = getDb();
  const ano = new Date().getFullYear();
  const inicioAnoIso = `${ano}-01-01T00:00:00.000Z`;

  const [grupoRes, membrosRes, jogosRes] = await Promise.all([
    db.from("grupos").select("id, nome").eq("id", grupoId).maybeSingle(),
    db
      .from("membros")
      .select("id, apelido, posicao")
      .eq("grupo_id", grupoId)
      .eq("status", "ativo"),
    db
      .from("jogos")
      .select("id")
      .eq("grupo_id", grupoId)
      .gte("data_hora", inicioAnoIso),
  ]);

  if (grupoRes.error || membrosRes.error || jogosRes.error) {
    return jsonErro("falha_banco", 500);
  }
  if (!grupoRes.data) {
    return jsonErro("grupo_nao_encontrado", 404);
  }

  const membros = (membrosRes.data ?? []).map((m) => ({
    id: m.id as string,
    apelido: m.apelido as string,
    posicao: (m.posicao === "goleiro" ? "goleiro" : "linha") as
      | "linha"
      | "goleiro",
  }));

  const jogoIds = (jogosRes.data ?? []).map((j) => j.id as string);
  if (jogoIds.length === 0 || membros.length === 0) {
    return jsonOk({
      grupo: { id: grupoRes.data.id, nome: grupoRes.data.nome },
      ano,
      totalRodadasGrupo: 0,
      totalPartidasGrupo: 0,
      ranking: [],
    });
  }

  const [inscricoesRes, sorteiosRes, partidasRes] = await Promise.all([
    db
      .from("inscricoes")
      .select("id, membro_id, jogo_id, tipo")
      .in("jogo_id", jogoIds)
      .eq("situacao", "ativa"),
    db
      .from("sorteios")
      .select("id, jogo_id, versao")
      .in("jogo_id", jogoIds)
      .in("status", ["confirmado", "desatualizado"]),
    db
      .from("partidas")
      .select("id, jogo_id, time_casa, time_visitante, vencedor")
      .in("jogo_id", jogoIds)
      .eq("status", "encerrada"),
  ]);

  if (inscricoesRes.error || sorteiosRes.error || partidasRes.error) {
    return jsonErro("falha_banco", 500);
  }

  const inscricoes = inscricoesRes.data ?? [];
  const inscricaoParaMembro = new Map<string, string>();
  const jogosPorMembro = new Map<string, Set<string>>();

  for (const insc of inscricoes) {
    const inscId = insc.id as string;
    const mId = insc.membro_id as string;
    const jId = insc.jogo_id as string;
    inscricaoParaMembro.set(inscId, mId);

    if (insc.tipo === "titular") {
      const set = jogosPorMembro.get(mId) ?? new Set<string>();
      set.add(jId);
      jogosPorMembro.set(mId, set);
    }
  }

  // Seleciona o sorteio de maior versão por jogo
  const melhorSorteioPorJogo = new Map<
    string,
    { id: string; versao: number }
  >();
  for (const s of sorteiosRes.data ?? []) {
    const jId = s.jogo_id as string;
    const versao = Number(s.versao) || 0;
    const atual = melhorSorteioPorJogo.get(jId);
    if (!atual || versao >= atual.versao) {
      melhorSorteioPorJogo.set(jId, { id: s.id as string, versao });
    }
  }

  const sorteioIds = Array.from(melhorSorteioPorJogo.values()).map((s) => s.id);
  const sorteioParaJogo = new Map<string, string>();
  for (const [jId, info] of melhorSorteioPorJogo.entries()) {
    sorteioParaJogo.set(info.id, jId);
  }

  const partidas = partidasRes.data ?? [];
  const partidaIds = partidas.map((p) => p.id as string);

  const [alocacoesRes, eventosRes] = await Promise.all([
    sorteioIds.length > 0
      ? db
          .from("sorteio_alocacoes")
          .select("sorteio_id, inscricao_id, time")
          .in("sorteio_id", sorteioIds)
      : Promise.resolve({ data: [], error: null }),
    partidaIds.length > 0
      ? db
          .from("partida_eventos")
          .select("tipo, autor_inscricao_id, assistencia_inscricao_id")
          .in("partida_id", partidaIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (alocacoesRes.error || eventosRes.error) {
    return jsonErro("falha_banco", 500);
  }

  const alocacoesPorMembroJogo = new Map<string, Map<string, TimeLetra>>();
  for (const a of alocacoesRes.data ?? []) {
    const jId = sorteioParaJogo.get(a.sorteio_id as string);
    const mId = inscricaoParaMembro.get(a.inscricao_id as string);
    if (!jId || !mId) continue;

    const mapJogo =
      alocacoesPorMembroJogo.get(mId) ?? new Map<string, TimeLetra>();
    mapJogo.set(jId, a.time as TimeLetra);
    alocacoesPorMembroJogo.set(mId, mapJogo);

    const set = jogosPorMembro.get(mId) ?? new Set<string>();
    set.add(jId);
    jogosPorMembro.set(mId, set);
  }

  const partidasEncerradas: PartidaSimples[] = partidas.map((p) => ({
    jogoId: p.jogo_id as string,
    timeCasa: p.time_casa as TimeLetra,
    timeVisitante: p.time_visitante as TimeLetra,
    vencedor: (p.vencedor as TimeLetra | "empate" | null) ?? null,
  }));

  const eventos: EventoRankingSimples[] = (eventosRes.data ?? []).map((e) => ({
    tipo: e.tipo as "gol" | "gol_contra",
    autorMembroId: e.autor_inscricao_id
      ? (inscricaoParaMembro.get(e.autor_inscricao_id as string) ?? null)
      : null,
    assistenciaMembroId: e.assistencia_inscricao_id
      ? (inscricaoParaMembro.get(e.assistencia_inscricao_id as string) ?? null)
      : null,
  }));

  const ranking = calcularRankingTemporadaGrupo({
    membros,
    jogosPorMembro,
    alocacoesPorMembroJogo,
    partidasEncerradas,
    eventos,
  });

  const jogosComPartidaOuInscricao = new Set<string>([
    ...partidasEncerradas.map((p) => p.jogoId),
    ...Array.from(melhorSorteioPorJogo.keys()),
  ]);

  return jsonOk({
    grupo: { id: grupoRes.data.id, nome: grupoRes.data.nome },
    ano,
    totalRodadasGrupo: jogosComPartidaOuInscricao.size,
    totalPartidasGrupo: partidasEncerradas.length,
    ranking,
  });
}
