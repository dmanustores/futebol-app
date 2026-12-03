import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calcularRankingTemporadaGrupo,
  calcularResumoTemporada,
  gerarTextoCartaWhatsapp,
} from "../../src/domain/temporada.ts";

describe("Estatísticas da temporada e Carta do Jogador", () => {
  it("calcula rodadas, partidas, vitórias, empates, derrotas e aproveitamento corretamente", () => {
    const alocacoes = new Map<string, "A" | "B" | "C">([
      ["j1", "A"],
      ["j2", "B"],
    ]);

    const resumo = calcularResumoTemporada({
      ano: 2026,
      apelido: "Vini",
      posicao: "linha",
      grupoNome: "Barber Fut",
      jogosIdsParticipados: ["j1", "j2", "j1"],
      alocacoesPorJogo: alocacoes,
      partidasEncerradas: [
        { jogoId: "j1", timeCasa: "A", timeVisitante: "B", vencedor: "A" },
        { jogoId: "j1", timeCasa: "A", timeVisitante: "C", vencedor: "empate" },
        { jogoId: "j1", timeCasa: "B", timeVisitante: "C", vencedor: "B" },
        { jogoId: "j2", timeCasa: "A", timeVisitante: "B", vencedor: "A" },
      ],
      gols: 5,
      assistencias: 3,
    });

    assert.equal(resumo.rodadas, 2);
    assert.equal(resumo.partidas, 3);
    assert.equal(resumo.vitorias, 1);
    assert.equal(resumo.empates, 1);
    assert.equal(resumo.derrotas, 1);
    assert.equal(resumo.gols, 5);
    assert.equal(resumo.assistencias, 3);
    assert.equal(resumo.participacoesGol, 8);
    // (1*3 + 1) / (3*3) = 4/9 = 44%
    assert.equal(resumo.aproveitamento, 44);
  });

  it("retorna zeros limpos quando ainda não há partidas na temporada", () => {
    const resumo = calcularResumoTemporada({
      ano: 2026,
      apelido: "Goleiro1",
      posicao: "goleiro",
      grupoNome: null,
      jogosIdsParticipados: [],
      alocacoesPorJogo: new Map(),
      partidasEncerradas: [],
      gols: 0,
      assistencias: 0,
    });

    assert.equal(resumo.rodadas, 0);
    assert.equal(resumo.partidas, 0);
    assert.equal(resumo.aproveitamento, 0);

    const texto = gerarTextoCartaWhatsapp("João", resumo);
    assert.match(texto, /Peneira FC — Temporada 2026/);
    assert.match(texto, /Goleiro1/);
    assert.match(texto, /Goleiro/);
  });

  it("calcula ranking do grupo ignorando gol contra e ordenando por gols e assistências", () => {
    const ranking = calcularRankingTemporadaGrupo({
      membros: [
        { id: "m1", apelido: "Ana", posicao: "linha" },
        { id: "m2", apelido: "Beto", posicao: "linha" },
        { id: "m3", apelido: "SemJogo", posicao: "goleiro" },
      ],
      jogosPorMembro: new Map([
        ["m1", new Set(["j1"])],
        ["m2", new Set(["j1"])],
      ]),
      alocacoesPorMembroJogo: new Map<string, Map<string, "A" | "B" | "C">>([
        ["m1", new Map<string, "A" | "B" | "C">([["j1", "A"]])],
        ["m2", new Map<string, "A" | "B" | "C">([["j1", "B"]])],
      ]),
      partidasEncerradas: [
        { jogoId: "j1", timeCasa: "A", timeVisitante: "B", vencedor: "A" },
      ],
      eventos: [
        { tipo: "gol", autorMembroId: "m1", assistenciaMembroId: "m2" },
        { tipo: "gol", autorMembroId: "m1", assistenciaMembroId: null },
        { tipo: "gol_contra", autorMembroId: "m2", assistenciaMembroId: null },
      ],
    });

    assert.equal(ranking.length, 2);
    assert.equal(ranking[0].apelido, "Ana");
    assert.equal(ranking[0].gols, 2);
    assert.equal(ranking[0].vitorias, 1);
    assert.equal(ranking[0].aproveitamento, 100);
    assert.equal(ranking[1].apelido, "Beto");
    assert.equal(ranking[1].gols, 0);
    assert.equal(ranking[1].assistencias, 1);
    assert.equal(ranking[1].derrotas, 1);
  });
});
