import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  resolverStatusFinanceiroDesistente,
  selecionarDesistentesLista,
} from "../../src/domain/desistencias.ts";

describe("Desistências e saídas da lista", () => {
  it("deduplica múltiplas desistências do mesmo membro mantendo a mais recente e ocultando quem voltou para ativa", () => {
    const inscricoes = [
      {
        id: "i-ativo",
        membro_id: "m-voltou",
        eh_convidado: false,
        tipo: "titular",
        situacao: "ativa",
        criado_em: "2026-12-21T16:00:00Z",
      },
      {
        id: "i-voltou-antes",
        membro_id: "m-voltou",
        eh_convidado: false,
        tipo: "titular",
        situacao: "cancelada",
        criado_em: "2026-12-21T12:00:00Z",
      },
      {
        id: "i-dainesi-1",
        membro_id: "m-dainesi",
        eh_convidado: false,
        tipo: "titular",
        situacao: "cancelada",
        criado_em: "2026-12-21T11:00:00Z",
      },
      {
        id: "i-dainesi-2",
        membro_id: "m-dainesi",
        eh_convidado: false,
        tipo: "titular",
        situacao: "cancelada",
        criado_em: "2026-12-21T13:00:00Z",
      },
      {
        id: "i-rafa",
        membro_id: "m-rafa",
        eh_convidado: false,
        tipo: "titular",
        situacao: "cancelada",
        criado_em: "2026-12-21T10:00:00Z",
      },
      {
        id: "i-conv",
        membro_id: "m-hospedeiro",
        eh_convidado: true,
        tipo: "suplente",
        situacao: "removida_adm",
        criado_em: "2026-12-21T14:00:00Z",
      },
      {
        id: "i-nao-pago",
        membro_id: "m-naopago",
        eh_convidado: false,
        tipo: "titular",
        situacao: "removida_nao_pago",
        criado_em: "2026-12-21T09:00:00Z",
      },
    ];

    const logsSaida = new Map<string, string>([
      ["i-dainesi-1", "2026-12-21T11:30:00Z"],
      ["i-dainesi-2", "2026-12-21T14:00:00Z"],
      ["i-rafa", "2026-12-21T18:50:21Z"],
      ["i-conv", "2026-12-21T15:00:00Z"],
    ]);

    const res = selecionarDesistentesLista(inscricoes, logsSaida);

    assert.equal(res.length, 3);
    assert.deepEqual(
      res.map((r) => r.id),
      ["i-rafa", "i-conv", "i-dainesi-2"],
    );
    assert.equal(res[0].saiu_em, "2026-12-21T18:50:21Z");
    assert.equal(res[1].situacao, "removida_adm");
  });

  it("identifica crédito gerado e pix estornado mesmo quando a inscrição saiu por desistência", () => {
    assert.deepEqual(
      resolverStatusFinanceiroDesistente(
        { situacao: "cancelada", status_pagamento: "pago" },
        {
          pixEstornado: true,
          pixAtivo: false,
          creditoGerado: true,
          creditoStatus: "disponivel",
        },
      ),
      {
        pix_estornado: true,
        credito_gerado: true,
        credito_status: "disponivel",
      },
    );

    assert.deepEqual(
      resolverStatusFinanceiroDesistente(
        { situacao: "cancelada", status_pagamento: "pago" },
        {
          pixEstornado: true,
          pixAtivo: false,
          creditoGerado: false,
          creditoStatus: null,
        },
      ),
      {
        pix_estornado: true,
        credito_gerado: false,
        credito_status: null,
      },
    );

    assert.deepEqual(
      resolverStatusFinanceiroDesistente({
        situacao: "removida_adm",
        status_pagamento: "pago",
        pago_com_credito: true,
      }),
      {
        pix_estornado: false,
        credito_gerado: false,
        credito_status: null,
      },
    );
  });
});
