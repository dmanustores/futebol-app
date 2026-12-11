import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  agruparEstatisticasPorMembro,
  calcularMinimoRodadasTaxa,
  calcularRankingAba,
  gerarTextoRankingWhatsapp,
  obterDataCortePeriodo,
  type RegistroRodadaEntrada,
} from "../../src/domain/ranking.ts";

describe("Ranking v2 (domínio puro)", () => {
  const registrosGolden: RegistroRodadaEntrada[] = [
    // 6 rodadas do grupo; Jogador A e Jogador B empatados em gols (6 gols cada),
    // mas A tem mais assistências (4 vs 2). C jogou só 1 rodada com 100% de aproveitamento.
    // G1 é goleiro com 6 rodadas e 6 gols sofridos em 12 partidas (média 0.50).
    // G2 é goleiro com 1 rodada e 0 gols sofridos (abaixo do mínimo de 30%).
    {
      membroId: "a",
      apelido: "Alice",
      posicaoCadastro: "linha",
      numeroCamisa: 10,
      dataJogo: "2026-10-05",
      papel: "linha",
      partidas: 3,
      vitorias: 2,
      empates: 0,
      derrotas: 1,
      gols: 2,
      assistencias: 2,
      golsSofridos: 0,
    },
    {
      membroId: "a",
      apelido: "Alice",
      posicaoCadastro: "linha",
      numeroCamisa: 10,
      dataJogo: "2026-10-12",
      papel: "linha",
      partidas: 3,
      vitorias: 1,
      empates: 1,
      derrotas: 1,
      gols: 4,
      assistencias: 2,
      golsSofridos: 0,
    },
    {
      membroId: "b",
      apelido: "Bruno",
      posicaoCadastro: "linha",
      numeroCamisa: 9,
      dataJogo: "2026-10-05",
      papel: "linha",
      partidas: 3,
      vitorias: 2,
      empates: 1,
      derrotas: 0,
      gols: 3,
      assistencias: 1,
      golsSofridos: 0,
    },
    {
      membroId: "b",
      apelido: "Bruno",
      posicaoCadastro: "linha",
      numeroCamisa: 9,
      dataJogo: "2026-10-12",
      papel: "linha",
      partidas: 3,
      vitorias: 1,
      empates: 0,
      derrotas: 2,
      gols: 3,
      assistencias: 1,
      golsSofridos: 0,
    },
    {
      membroId: "c",
      apelido: "Caio",
      posicaoCadastro: "linha",
      numeroCamisa: null,
      dataJogo: "2026-10-12",
      papel: "linha",
      partidas: 2,
      vitorias: 2,
      empates: 0,
      derrotas: 0,
      gols: 1,
      assistencias: 0,
      golsSofridos: 0,
    },
    {
      membroId: "g1",
      apelido: "DudaGol",
      posicaoCadastro: "goleiro",
      numeroCamisa: 1,
      dataJogo: "2026-10-05",
      papel: "goleiro",
      partidas: 6,
      vitorias: 3,
      empates: 1,
      derrotas: 2,
      gols: 0,
      assistencias: 1,
      golsSofridos: 3,
    },
    {
      membroId: "g1",
      apelido: "DudaGol",
      posicaoCadastro: "goleiro",
      numeroCamisa: 1,
      dataJogo: "2026-10-12",
      papel: "goleiro",
      partidas: 6,
      vitorias: 2,
      empates: 2,
      derrotas: 2,
      gols: 0,
      assistencias: 0,
      golsSofridos: 3,
    },
    {
      membroId: "g2",
      apelido: "EduGol",
      posicaoCadastro: "goleiro",
      numeroCamisa: 12,
      dataJogo: "2026-10-12",
      papel: "goleiro",
      partidas: 2,
      vitorias: 2,
      empates: 0,
      derrotas: 0,
      gols: 0,
      assistencias: 0,
      golsSofridos: 0,
    },
  ];

  it("calcula mínimo de 30% das rodadas do período (mínimo 1)", () => {
    assert.equal(calcularMinimoRodadasTaxa(0), 1);
    assert.equal(calcularMinimoRodadasTaxa(1), 1);
    assert.equal(calcularMinimoRodadasTaxa(6), 2);
    assert.equal(calcularMinimoRodadasTaxa(10), 3);
  });

  it("divide a posição em empate real e ordena por critério secundário na aba Artilharia", () => {
    const agregados = agruparEstatisticasPorMembro(registrosGolden);
    const res = calcularRankingAba({
      jogadores: agregados,
      aba: "gols",
      totalRodadasGrupo: 6,
    });

    // Alice (6 gols, 4 assist) e Bruno (6 gols, 2 assist) empatam na 1ª posição
    assert.equal(res.elegiveis[0].membroId, "a");
    assert.equal(res.elegiveis[0].posicaoRanking, 1);
    assert.equal(res.elegiveis[1].membroId, "b");
    assert.equal(res.elegiveis[1].posicaoRanking, 1);
    // Próximo jogador pula para 3º lugar
    assert.equal(res.elegiveis[2].membroId, "c");
    assert.equal(res.elegiveis[2].posicaoRanking, 3);
  });

  it("separa jogador abaixo do mínimo de rodadas no ranking de Aproveitamento (taxa)", () => {
    const agregados = agruparEstatisticasPorMembro(registrosGolden);
    const res = calcularRankingAba({
      jogadores: agregados,
      aba: "aproveitamento",
      totalRodadasGrupo: 6, // mínimo = 2 rodadas
    });

    // Caio (1 rodada, 100%) e EduGol (1 rodada, 100%) ficam fora dos elegíveis
    assert.equal(res.minimoRodadas, 2);
    assert.equal(
      res.elegiveis.some((j) => j.membroId === "c"),
      false,
    );
    assert.equal(
      res.abaixoMinimo.some((j) => j.membroId === "c"),
      true,
    );
    // Bruno tem 3V 1E 2D = 10/18 = 56%; Alice tem 3V 1E 2D = 56% -> empatados em 1º
    assert.equal(res.elegiveis[0].aproveitamento, 56);
    assert.equal(res.elegiveis[0].posicaoRanking, 1);
    assert.equal(res.elegiveis[1].posicaoRanking, 1);
  });

  it("ordena goleiros por menor média de gols sofridos por partida e separa quem está abaixo do mínimo", () => {
    const agregados = agruparEstatisticasPorMembro(registrosGolden);
    const res = calcularRankingAba({
      jogadores: agregados,
      aba: "goleiros",
      totalRodadasGrupo: 6, // mínimo = 2
    });

    assert.equal(res.elegiveis.length, 1);
    assert.equal(res.elegiveis[0].membroId, "g1");
    assert.equal(res.elegiveis[0].golsSofridos, 6);
    assert.equal(res.elegiveis[0].partidasGoleiro, 12);
    assert.equal(res.elegiveis[0].mediaGolsSofridos, 0.5);

    assert.equal(res.abaixoMinimo.length, 1);
    assert.equal(res.abaixoMinimo[0].membroId, "g2");
  });

  it("calcula datas de corte corretamente para os períodos", () => {
    const ref = new Date("2026-12-07T12:00:00.000Z");
    assert.equal(obterDataCortePeriodo("temporada", ref), "2026-01-01");
    assert.equal(obterDataCortePeriodo("mes", ref), "2026-12-01");
    assert.equal(obterDataCortePeriodo("semestre", ref), "2026-06-07");
    assert.equal(obterDataCortePeriodo("total", ref), null);
  });

  it("gera texto de compartilhamento para WhatsApp sem emojis quebrados", () => {
    const agregados = agruparEstatisticasPorMembro(registrosGolden);
    const res = calcularRankingAba({
      jogadores: agregados,
      aba: "gols",
      totalRodadasGrupo: 6,
    });
    const texto = gerarTextoRankingWhatsapp({
      grupoNome: "Barber Fut",
      periodoLabel: "Temporada 2026",
      aba: "gols",
      itens: res.elegiveis,
    });

    assert.match(texto, /Barber Fut/);
    assert.match(texto, /1º \*Alice\* — 6 gols/);
    assert.match(texto, /1º \*Bruno\* — 6 gols/);
    assert.match(texto, /3º \*Caio\* — 1 gol/);
  });

  it("ignora jogadores e rodadas sem partidas realizadas (partidas = 0)", () => {
    const agregados = agruparEstatisticasPorMembro([
      {
        membroId: "z1",
        apelido: "SemPartida",
        posicaoCadastro: "linha",
        numeroCamisa: null,
        dataJogo: "2026-12-10",
        papel: "linha",
        partidas: 0,
        vitorias: 0,
        empates: 0,
        derrotas: 0,
        gols: 0,
        assistencias: 0,
        golsSofridos: 0,
      },
    ]);

    assert.equal(agregados.length, 0);

    const res = calcularRankingAba({
      jogadores: agregados,
      aba: "gols",
      totalRodadasGrupo: 0,
    });
    assert.equal(res.elegiveis.length, 0);
  });
});
