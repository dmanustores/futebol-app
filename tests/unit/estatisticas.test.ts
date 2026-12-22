import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calcularEstatisticasRodadaJogo,
  extrairDataJogoLocal,
} from "../../src/domain/estatisticas.ts";
import {
  agruparEstatisticasPorMembro,
  calcularRankingAba,
} from "../../src/domain/ranking.ts";

describe("Estatísticas por rodada (base permanente)", () => {
  it("extrai data local YYYY-MM-DD respeitando o fuso America/Sao_Paulo", () => {
    // 2026-12-08T01:30:00Z = 2026-12-07 22:30 em America/Sao_Paulo
    const data = extrairDataJogoLocal(
      "2026-12-08T01:30:00.000Z",
      "America/Sao_Paulo",
    );
    assert.equal(data, "2026-12-07");
  });

  it("calcula partidas, vitórias, empates, derrotas, gols, assistências e gols sofridos apenas para membros (ignora convidados)", () => {
    const linhas = calcularEstatisticasRodadaJogo({
      alocacoes: [
        { inscricaoId: "i1", membroId: "m1", time: "A", papel: "linha" },
        { inscricaoId: "i2", membroId: "m2", time: "A", papel: "goleiro" },
        { inscricaoId: "i3", membroId: "m3", time: "B", papel: "linha" },
        { inscricaoId: "i4", membroId: "m4", time: "B", papel: "goleiro" },
        // Convidado sem membroId deve ser ignorado
        { inscricaoId: "i5", membroId: null, time: "C", papel: "linha" },
      ],
      partidasEncerradas: [
        {
          timeCasa: "A",
          timeVisitante: "B",
          golsCasa: 3,
          golsVisitante: 1,
          vencedor: "A",
        },
        {
          timeCasa: "A",
          timeVisitante: "C",
          golsCasa: 2,
          golsVisitante: 2,
          vencedor: "empate",
        },
        {
          timeCasa: "B",
          timeVisitante: "C",
          golsCasa: 0,
          golsVisitante: 1,
          vencedor: "C",
        },
      ],
      eventos: [
        { tipo: "gol", autorInscricaoId: "i1", assistenciaInscricaoId: "i2" },
        { tipo: "gol", autorInscricaoId: "i1", assistenciaInscricaoId: null },
        { tipo: "gol_contra", autorInscricaoId: "i3", assistenciaInscricaoId: null },
        { tipo: "gol", autorInscricaoId: "i3", assistenciaInscricaoId: "i1" },
      ],
    });

    assert.equal(linhas.length, 4);

    const m1 = linhas.find((l) => l.membroId === "m1");
    assert.ok(m1);
    assert.equal(m1.papel, "linha");
    assert.equal(m1.partidas, 2);
    assert.equal(m1.vitorias, 1);
    assert.equal(m1.empates, 1);
    assert.equal(m1.derrotas, 0);
    assert.equal(m1.gols, 2);
    assert.equal(m1.assistencias, 1);
    assert.equal(m1.golsSofridos, 0);

    const m2 = linhas.find((l) => l.membroId === "m2");
    assert.ok(m2);
    assert.equal(m2.papel, "goleiro");
    assert.equal(m2.partidas, 2);
    assert.equal(m2.vitorias, 1);
    assert.equal(m2.empates, 1);
    assert.equal(m2.derrotas, 0);
    assert.equal(m2.gols, 0);
    assert.equal(m2.assistencias, 1);
    // Sofreu 1 contra B + 2 contra C = 3 gols
    assert.equal(m2.golsSofridos, 3);

    const m3 = linhas.find((l) => l.membroId === "m3");
    assert.ok(m3);
    // Gol contra não conta como gol marcado pelo jogador
    assert.equal(m3.gols, 1);
    assert.equal(m3.partidas, 2);
    assert.equal(m3.derrotas, 2);

    const m4 = linhas.find((l) => l.membroId === "m4");
    assert.ok(m4);
    assert.equal(m4.papel, "goleiro");
    // Sofreu 3 contra A + 1 contra C = 4 gols
    assert.equal(m4.golsSofridos, 4);
  });

  it("inclui titular ativo sem alocação no sorteio com 0 partidas quando não houve sorteio/alocação", () => {
    const linhas = calcularEstatisticasRodadaJogo({
      alocacoes: [],
      titularesSemAlocacao: [
        { inscricaoId: "i10", membroId: "m10", posicao: "linha" },
        { inscricaoId: "i11", membroId: null, posicao: "linha" },
      ],
      partidasEncerradas: [],
      eventos: [],
    });

    assert.equal(linhas.length, 1);
    assert.equal(linhas[0].membroId, "m10");
    assert.equal(linhas[0].partidas, 0);
    assert.equal(linhas[0].gols, 0);
  });

  it("anula estatísticas do ranking quando rankingModo='anulado'", () => {
    const linhas = calcularEstatisticasRodadaJogo({
      alocacoes: [
        { inscricaoId: "g1", membroId: "mg1", time: "FIXO", papel: "goleiro" },
        { inscricaoId: "g2", membroId: "mg2", time: "FIXO", papel: "goleiro" },
        { inscricaoId: "i1", membroId: "m1", time: "A", papel: "linha" },
        { inscricaoId: "i2", membroId: "m2", time: "B", papel: "linha" },
      ],
      titularesSemAlocacao: [],
      partidasEncerradas: [
        {
          timeCasa: "A",
          timeVisitante: "B",
          golsCasa: 2,
          golsVisitante: 0,
          vencedor: "A",
          goleiroCasaInscricaoId: "g1",
          goleiroVisitanteInscricaoId: "g2",
        },
      ],
      eventos: [
        { tipo: "gol", autorInscricaoId: "i1", assistenciaInscricaoId: null },
      ],
      rankingModo: "anulado",
    });
    assert.equal(linhas.length, 0);
  });

  it("computa apenas presença quando rankingModo='apenas_presenca'", () => {
    const linhas = calcularEstatisticasRodadaJogo({
      alocacoes: [
        { inscricaoId: "g1", membroId: "mg1", time: "FIXO", papel: "goleiro" },
        { inscricaoId: "i1", membroId: "m1", time: "A", papel: "linha" },
      ],
      titularesSemAlocacao: [],
      partidasEncerradas: [
        {
          timeCasa: "A",
          timeVisitante: "B",
          golsCasa: 3,
          golsVisitante: 1,
          vencedor: "A",
          goleiroCasaInscricaoId: "g1",
          goleiroVisitanteInscricaoId: null,
        },
      ],
      eventos: [
        { tipo: "gol", autorInscricaoId: "i1", assistenciaInscricaoId: null },
      ],
      rankingModo: "apenas_presenca",
    });
    assert.equal(linhas.length, 2);
    for (const l of linhas) {
      assert.equal(l.partidas, 0);
      assert.equal(l.vitorias, 0);
      assert.equal(l.gols, 0);
      assert.equal(l.golsSofridos, 0);
    }

    const jogadores = agruparEstatisticasPorMembro(
      linhas.map((l) => ({
        ...l,
        apelido: l.membroId,
        posicaoCadastro: l.papel,
        numeroCamisa: null,
        dataJogo: "2026-12-21",
        apenasPresenca: true,
      })),
    );
    assert.equal(jogadores.length, 2);
    assert.equal(jogadores[0].rodadas, 1);

    const rankingPresenca = calcularRankingAba({
      jogadores,
      aba: "presenca",
      totalRodadasGrupo: 1,
    });
    assert.equal(rankingPresenca.elegiveis.length, 2);
  });

  it("computa partidas e gols sofridos dos goleiros FIXO quando rankingModo='normal'", () => {
    const linhas = calcularEstatisticasRodadaJogo({
      alocacoes: [
        { inscricaoId: "g1", membroId: "mg1", time: "FIXO", papel: "goleiro" },
        { inscricaoId: "g2", membroId: "mg2", time: "FIXO", papel: "goleiro" },
        { inscricaoId: "i1", membroId: "m1", time: "A", papel: "linha" },
        { inscricaoId: "i2", membroId: "m2", time: "B", papel: "linha" },
      ],
      titularesSemAlocacao: [],
      partidasEncerradas: [
        {
          timeCasa: "A",
          timeVisitante: "B",
          golsCasa: 2,
          golsVisitante: 1,
          vencedor: "A",
          goleiroCasaInscricaoId: "g1",
          goleiroVisitanteInscricaoId: "g2",
        },
        {
          timeCasa: "A",
          timeVisitante: "C",
          golsCasa: 0,
          golsVisitante: 3,
          vencedor: "C",
          goleiroCasaInscricaoId: "g2",
          goleiroVisitanteInscricaoId: "g1",
        },
      ],
      eventos: [],
      rankingModo: "normal",
    });

    const g1 = linhas.find((l) => l.membroId === "mg1");
    assert.ok(g1);
    assert.equal(g1.partidas, 2);
    assert.equal(g1.vitorias, 2);
    assert.equal(g1.golsSofridos, 1);

    const g2 = linhas.find((l) => l.membroId === "mg2");
    assert.ok(g2);
    assert.equal(g2.partidas, 2);
    assert.equal(g2.derrotas, 2);
    assert.equal(g2.golsSofridos, 5);
  });

  it("ignora gols e assistências no ranking individual quando o jogador atuou emprestado em outro time", () => {
    const linhas = calcularEstatisticasRodadaJogo({
      alocacoes: [
        { inscricaoId: "i1", membroId: "m1", time: "A", papel: "linha" },
        { inscricaoId: "i2", membroId: "m2", time: "B", papel: "linha" },
        { inscricaoId: "i3", membroId: "m3", time: "C", papel: "linha" },
      ],
      titularesSemAlocacao: [],
      partidasEncerradas: [
        { timeCasa: "A", timeVisitante: "B", golsCasa: 2, golsVisitante: 1, vencedor: "A" },
      ],
      eventos: [
        // m1 fez gol e deu assistência pelo próprio time A -> conta
        { tipo: "gol", timeBeneficiado: "A", autorInscricaoId: "i1", assistenciaInscricaoId: null },
        // m3 (do Time C) estava emprestado no Time B: fez gol no B e deu assistência no A -> não conta no ranking individual
        { tipo: "gol", timeBeneficiado: "B", autorInscricaoId: "i3", assistenciaInscricaoId: "i2" },
        { tipo: "gol", timeBeneficiado: "A", autorInscricaoId: "i1", assistenciaInscricaoId: "i3" },
      ],
    });

    const m1 = linhas.find((l) => l.membroId === "m1");
    const m2 = linhas.find((l) => l.membroId === "m2");
    const m3 = linhas.find((l) => l.membroId === "m3");
    assert.equal(m1?.gols, 2);
    assert.equal(m2?.assistencias, 1);
    assert.equal(m3?.gols, 0);
    assert.equal(m3?.assistencias, 0);
  });
});
