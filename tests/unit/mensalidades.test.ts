import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  avaliarElegibilidadeMensalista,
  estaMensalidadeVencida,
} from "../../src/domain/mensalidades.ts";

describe("mensalidades", () => {
  it("identifica vencimento no mês respeitando o fuso horário", () => {
    const dataNoDia10 = new Date("2026-12-10T20:00:00-03:00");
    const dataNoDia11 = new Date("2026-12-11T08:00:00-03:00");

    assert.equal(
      estaMensalidadeVencida(dataNoDia10, 2026, 12, 10, "America/Sao_Paulo"),
      false,
    );
    assert.equal(
      estaMensalidadeVencida(dataNoDia11, 2026, 12, 10, "America/Sao_Paulo"),
      true,
    );
  });

  it("retorna modo avulso quando mensalidade está desativada ou membro é avulso", () => {
    const res1 = avaliarElegibilidadeMensalista({
      mensalidadeAtiva: false,
      tipoCobranca: "mensalista",
      statusMensalidade: "pendente",
      diaVencimento: 10,
      agora: new Date("2026-12-15T12:00:00-03:00"),
      dataJogo: new Date("2026-12-21T19:00:00-03:00"),
    });
    assert.equal(res1.modo, "avulso");

    const res2 = avaliarElegibilidadeMensalista({
      mensalidadeAtiva: true,
      tipoCobranca: "avulso",
      statusMensalidade: "pendente",
      diaVencimento: 10,
      agora: new Date("2026-12-15T12:00:00-03:00"),
      dataJogo: new Date("2026-12-21T19:00:00-03:00"),
    });
    assert.equal(res2.modo, "avulso");
  });

  it("libera mensalista pago ou isento mesmo após o vencimento", () => {
    const pago = avaliarElegibilidadeMensalista({
      mensalidadeAtiva: true,
      tipoCobranca: "mensalista",
      statusMensalidade: "pago",
      diaVencimento: 10,
      agora: new Date("2026-12-20T12:00:00-03:00"),
      dataJogo: new Date("2026-12-21T19:00:00-03:00"),
    });
    assert.equal(pago.modo, "mensalista_liberado");
    assert.equal(pago.mensalidadeEmAbertoNoPrazo, false);

    const isento = avaliarElegibilidadeMensalista({
      mensalidadeAtiva: true,
      tipoCobranca: "mensalista",
      statusMensalidade: "isento",
      diaVencimento: 10,
      agora: new Date("2026-12-20T12:00:00-03:00"),
      dataJogo: new Date("2026-12-21T19:00:00-03:00"),
    });
    assert.equal(isento.modo, "mensalista_liberado");
  });

  it("libera mensalista pendente dentro do prazo com aviso e bloqueia após o vencimento", () => {
    const noPrazo = avaliarElegibilidadeMensalista({
      mensalidadeAtiva: true,
      tipoCobranca: "mensalista",
      statusMensalidade: "pendente",
      diaVencimento: 10,
      agora: new Date("2026-12-08T12:00:00-03:00"),
      dataJogo: new Date("2026-12-14T19:00:00-03:00"),
    });
    assert.equal(noPrazo.modo, "mensalista_liberado");
    assert.equal(noPrazo.mensalidadeEmAbertoNoPrazo, true);

    const vencida = avaliarElegibilidadeMensalista({
      mensalidadeAtiva: true,
      tipoCobranca: "mensalista",
      statusMensalidade: "pendente",
      diaVencimento: 10,
      agora: new Date("2026-12-12T12:00:00-03:00"),
      dataJogo: new Date("2026-12-14T19:00:00-03:00"),
    });
    assert.equal(vencida.modo, "mensalidade_vencida");
  });
});
