import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { obterAvisoFixoClima, resetarContagemClimaDia } from "../../bot/src/comandos.mjs";

describe("obterAvisoFixoClima", () => {
  beforeEach(() => {
    resetarContagemClimaDia();
  });

  it("retorna o lembrete padrão na primeira consulta do dia e varia sem repetir nas seguintes", () => {
    const dia1Manha = new Date("2026-12-18T13:00:00Z");
    const dia1Tarde = new Date("2026-12-18T17:00:00Z");
    const dia1Noite = new Date("2026-12-18T21:00:00Z");

    const primeira = obterAvisoFixoClima("grupo-1", "America/Sao_Paulo", dia1Manha);
    assert.match(primeira, /nosso compromisso são com os jogos/);

    const segunda = obterAvisoFixoClima("grupo-1", "America/Sao_Paulo", dia1Tarde);
    assert.notEqual(segunda, primeira);

    const terceira = obterAvisoFixoClima("grupo-1", "America/Sao_Paulo", dia1Noite);
    assert.notEqual(terceira, segunda);
  });

  it("reinicia a contagem quando muda o dia no fuso do grupo", () => {
    const dia1 = new Date("2026-12-18T15:00:00Z");
    const dia2 = new Date("2026-12-19T15:00:00Z");

    obterAvisoFixoClima("grupo-1", "America/Sao_Paulo", dia1);
    const repetidaDia1 = obterAvisoFixoClima("grupo-1", "America/Sao_Paulo", dia1);
    assert.doesNotMatch(repetidaDia1, /nosso compromisso são com os jogos/);

    const primeiraDia2 = obterAvisoFixoClima("grupo-1", "America/Sao_Paulo", dia2);
    assert.match(primeiraDia2, /nosso compromisso são com os jogos/);
  });

  it("mantém contagem independente por grupo", () => {
    const agora = new Date("2026-12-18T15:00:00Z");

    obterAvisoFixoClima("grupo-a", "America/Sao_Paulo", agora);
    const repetidaA = obterAvisoFixoClima("grupo-a", "America/Sao_Paulo", agora);
    assert.doesNotMatch(repetidaA, /nosso compromisso são com os jogos/);

    const primeiraB = obterAvisoFixoClima("grupo-b", "America/Sao_Paulo", agora);
    assert.match(primeiraB, /nosso compromisso são com os jogos/);
  });
});
