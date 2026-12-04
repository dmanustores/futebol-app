import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calcularHorarioLimpezaComprovantes,
  calcularResumoFinanceiro,
  comprovanteDeveSerLimpo,
  podeTrocarFormaPagamento,
} from "../../src/domain/pagamento.ts";

describe("Regras de pagamento e limpeza de comprovantes", () => {
  it("limpeza de comprovantes ocorre na quarta-feira às 23:59 (America/Sao_Paulo) após jogo de segunda", () => {
    // Jogo: segunda 07/12/2026 às 19:00 BRT (22:00 UTC)
    const jogoSegunda = new Date("2026-12-07T22:00:00.000Z");
    const limpeza = calcularHorarioLimpezaComprovantes(
      jogoSegunda,
      "America/Sao_Paulo",
    );
    // Quarta 09/12/2026 às 23:59 BRT = 10/12 02:59 UTC
    assert.equal(limpeza.toISOString(), "2026-12-10T02:59:00.000Z");

    assert.equal(
      comprovanteDeveSerLimpo(
        jogoSegunda,
        new Date("2026-12-10T02:58:59.000Z"),
        "America/Sao_Paulo",
      ),
      false,
    );
    assert.equal(
      comprovanteDeveSerLimpo(
        jogoSegunda,
        new Date("2026-12-10T02:59:00.000Z"),
        "America/Sao_Paulo",
      ),
      true,
    );
  });

  it("troca de forma de pagamento é permitida até o prazo e bloqueada depois ou se já pago", () => {
    const prazo1600 = new Date("2026-12-07T19:00:00.000Z");
    const antes = new Date("2026-12-07T18:30:00.000Z");
    const depois = new Date("2026-12-07T19:01:00.000Z");

    assert.equal(
      podeTrocarFormaPagamento(
        {
          situacao: "ativa",
          tipo: "titular",
          status_pagamento: "pendente",
          prazo_pagamento: prazo1600.toISOString(),
        },
        antes,
        prazo1600,
      ),
      true,
    );

    assert.equal(
      podeTrocarFormaPagamento(
        {
          situacao: "ativa",
          tipo: "titular",
          status_pagamento: "pendente",
          prazo_pagamento: prazo1600.toISOString(),
        },
        depois,
        prazo1600,
      ),
      false,
    );

    assert.equal(
      podeTrocarFormaPagamento(
        {
          situacao: "ativa",
          tipo: "titular",
          status_pagamento: "pago",
          prazo_pagamento: prazo1600.toISOString(),
        },
        antes,
        prazo1600,
      ),
      false,
    );
  });

  it("resumo financeiro separa arrecadado Pix, previsto no local e estornos", () => {
    const resumo = calcularResumoFinanceiro(
      [
        { situacao: "ativa", tipo: "titular", status_pagamento: "pago" },
        { situacao: "ativa", tipo: "titular", status_pagamento: "local" },
        { situacao: "ativa", tipo: "titular", status_pagamento: "pendente" },
        { situacao: "ativa", tipo: "titular", status_pagamento: "contestado" },
      ],
      [
        { valor: 13, contestado: false, estornado: false },
        { valor: 13, contestado: true, estornado: false },
        { valor: 13, contestado: false, estornado: true },
      ],
      13,
    );

    assert.equal(resumo.totalPixArrecadado, 13);
    assert.equal(resumo.totalLocalPrevisto, 13);
    assert.equal(resumo.totalEstornado, 13);
    assert.equal(resumo.quantidadePagosPix, 1);
    assert.equal(resumo.quantidadeLocal, 1);
    assert.equal(resumo.quantidadePendentes, 1);
    assert.equal(resumo.quantidadeContestados, 1);
  });
});
