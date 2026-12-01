import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calcularPrazoPresenca,
  dentroPrazoPresenca,
  faltaGeraAdvertenciaAutomatica,
} from "../../src/domain/presenca.ts";

describe("Regras de presença e advertência (PRD seção 8)", () => {
  it("prazo de presença após jogo de segunda é quarta-feira às 23:59:59 (America/Sao_Paulo)", () => {
    // Segunda 07/12/2026 19:00 BRT = 22:00 UTC
    const jogoSegunda = new Date("2026-12-07T22:00:00.000Z");
    const prazo = calcularPrazoPresenca(jogoSegunda, "America/Sao_Paulo");
    // Quarta 09/12/2026 23:59:59.999 BRT = 10/12/2026 02:59:59.999 UTC
    assert.equal(prazo.toISOString(), "2026-12-10T02:59:59.999Z");

    assert.equal(
      dentroPrazoPresenca(
        jogoSegunda,
        new Date("2026-12-10T02:59:00.000Z"),
        "America/Sao_Paulo",
      ),
      true,
    );
    assert.equal(
      dentroPrazoPresenca(
        jogoSegunda,
        new Date("2026-12-10T03:00:00.000Z"),
        "America/Sao_Paulo",
      ),
      false,
    );
  });

  it("falta só gera advertência automática para pagamento no local (não para Pix pago)", () => {
    assert.equal(faltaGeraAdvertenciaAutomatica("local"), true);
    assert.equal(faltaGeraAdvertenciaAutomatica("pago"), false);
    assert.equal(faltaGeraAdvertenciaAutomatica("pendente"), false);
    assert.equal(faltaGeraAdvertenciaAutomatica("contestado"), false);
  });
});
