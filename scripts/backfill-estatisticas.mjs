import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import {
  calcularEstatisticasRodadaJogo,
  extrairDataJogoLocal,
} from "../src/domain/estatisticas.ts";

if (existsSync(".env.local") && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(".env.local");
}

const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceKey) {
  console.error(
    "Erro: SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY precisam estar definidos em .env.local.",
  );
  process.exit(1);
}

const db = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function main() {
  const { data: jogos, error } = await db
    .from("jogos")
    .select("id, grupo_id, data_hora, status, partidas_encerradas_em, grupos!inner(fuso)")
    .or("status.eq.encerrado,partidas_encerradas_em.not.is.null")
    .neq("status", "cancelado")
    .order("data_hora", { ascending: true });

  if (error) {
    throw new Error(`Falha ao listar jogos: ${error.message}`);
  }

  const lista = jogos ?? [];
  console.log(`Encontrados ${lista.length} jogo(s) para consolidar...`);

  let totalRegistros = 0;

  for (const jogo of lista) {
    const grupo = Array.isArray(jogo.grupos) ? jogo.grupos[0] : jogo.grupos;
    const fuso = grupo?.fuso || "America/Sao_Paulo";
    const dataJogo = extrairDataJogoLocal(jogo.data_hora, fuso);

    const [inscricoesRes, sorteiosRes, partidasRes] = await Promise.all([
      db
        .from("inscricoes")
        .select("id, membro_id, tipo, posicao")
        .eq("jogo_id", jogo.id)
        .eq("situacao", "ativa"),
      db
        .from("sorteios")
        .select("id, versao")
        .eq("jogo_id", jogo.id)
        .in("status", ["confirmado", "desatualizado"])
        .order("versao", { ascending: false })
        .limit(1),
      db
        .from("partidas")
        .select("id, time_casa, time_visitante, gols_casa, gols_visitante, vencedor")
        .eq("jogo_id", jogo.id)
        .eq("status", "encerrada"),
    ]);

    if (inscricoesRes.error || sorteiosRes.error || partidasRes.error) {
      console.warn(`Pulando jogo ${jogo.id}: falha na leitura.`);
      continue;
    }

    const inscricoes = inscricoesRes.data ?? [];
    const inscricaoParaMembro = new Map();
    for (const insc of inscricoes) {
      inscricaoParaMembro.set(insc.id, insc.membro_id ?? null);
    }

    const melhorSorteioId = sorteiosRes.data?.[0]?.id;
    const partidas = partidasRes.data ?? [];
    const partidaIds = partidas.map((p) => p.id);

    const [alocacoesRes, eventosRes] = await Promise.all([
      melhorSorteioId
        ? db
            .from("sorteio_alocacoes")
            .select("inscricao_id, time, papel")
            .eq("sorteio_id", melhorSorteioId)
        : Promise.resolve({ data: [], error: null }),
      partidaIds.length > 0
        ? db
            .from("partida_eventos")
            .select("tipo, autor_inscricao_id, assistencia_inscricao_id")
            .in("partida_id", partidaIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (alocacoesRes.error || eventosRes.error) {
      console.warn(`Pulando jogo ${jogo.id}: falha ao ler alocações/eventos.`);
      continue;
    }

    const alocacoes = (alocacoesRes.data ?? []).map((a) => ({
      inscricaoId: a.inscricao_id,
      membroId: inscricaoParaMembro.get(a.inscricao_id) ?? null,
      time: a.time,
      papel: a.papel === "goleiro" ? "goleiro" : "linha",
    }));

    const titularesSemAlocacao = inscricoes
      .filter((i) => i.tipo === "titular")
      .map((i) => ({
        inscricaoId: i.id,
        membroId: i.membro_id ?? null,
        posicao: i.posicao === "goleiro" ? "goleiro" : "linha",
      }));

    const partidasEncerradas = partidas.map((p) => ({
      timeCasa: p.time_casa,
      timeVisitante: p.time_visitante,
      golsCasa: Number(p.gols_casa) || 0,
      golsVisitante: Number(p.gols_visitante) || 0,
      vencedor: p.vencedor ?? null,
    }));

    const eventos = (eventosRes.data ?? []).map((e) => ({
      tipo: e.tipo,
      autorInscricaoId: e.autor_inscricao_id ?? null,
      assistenciaInscricaoId: e.assistencia_inscricao_id ?? null,
    }));

    const linhas = calcularEstatisticasRodadaJogo({
      alocacoes,
      titularesSemAlocacao,
      partidasEncerradas,
      eventos,
    });

    if (linhas.length === 0) continue;

    const agoraIso = new Date().toISOString();
    const payload = linhas.map((l) => ({
      grupo_id: jogo.grupo_id,
      membro_id: l.membroId,
      data_jogo: dataJogo,
      papel: l.papel,
      partidas: l.partidas,
      vitorias: l.vitorias,
      empates: l.empates,
      derrotas: l.derrotas,
      gols: l.gols,
      assistencias: l.assistencias,
      gols_sofridos: l.golsSofridos,
      atualizado_em: agoraIso,
    }));

    const { error: errUpsert } = await db
      .from("estatisticas_rodada")
      .upsert(payload, { onConflict: "membro_id,data_jogo" });

    if (errUpsert) {
      throw new Error(`Erro no jogo ${jogo.id} (${dataJogo}): ${errUpsert.message}`);
    }

    totalRegistros += payload.length;
    console.log(`✔ ${dataJogo} (jogo ${jogo.id}): ${payload.length} membro(s)`);
  }

  console.log(`Backfill concluído: ${totalRegistros} registro(s) consolidado(s).`);
}

main().catch((err) => {
  console.error("Falha no backfill:", err.message);
  process.exit(1);
});
