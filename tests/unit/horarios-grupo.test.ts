import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  extrairConfigCronograma,
  validarRegrasHorariosGrupo,
} from "../../src/domain/cronograma.ts";

describe("Validação cruzada de horários do grupo (Pix, Fechamento, Sorteio e Jogo)", () => {
  it("aceita ordem padrão e separada válida com Pix ativo (Pix < Fechamento <= Sorteio < Jogo)", () => {
    const padrao = validarRegrasHorariosGrupo({
      aceitaPix: true,
      horaPrazoPagamento: "16:00",
      horaFechamentoLista: "16:30",
      horaSorteio: "16:30",
      horaJogo: "19:00",
    });
    assert.equal(padrao.valido, true);
    assert.equal(padrao.erros.length, 0);

    const separado = validarRegrasHorariosGrupo({
      aceitaPix: true,
      horaPrazoPagamento: "15:30",
      horaFechamentoLista: "16:00",
      horaSorteio: "16:30",
      horaJogo: "19:00",
    });
    assert.equal(separado.valido, true);
  });

  it("bloqueia fechamento da lista após o horário do sorteio", () => {
    const res = validarRegrasHorariosGrupo({
      aceitaPix: true,
      horaPrazoPagamento: "16:00",
      horaFechamentoLista: "17:00",
      horaSorteio: "16:30",
      horaJogo: "19:00",
    });
    assert.equal(res.valido, false);
    assert.ok(res.erros.some((e) => e.campo === "hora_fechamento_lista"));
  });

  it("bloqueia limite do Pix igual ou posterior ao fechamento da lista ou sorteio", () => {
    const igualFechamento = validarRegrasHorariosGrupo({
      aceitaPix: true,
      horaPrazoPagamento: "16:20",
      horaFechamentoLista: "16:20",
      horaSorteio: "16:30",
      horaJogo: "19:00",
    });
    assert.equal(igualFechamento.valido, false);
    assert.ok(
      igualFechamento.erros.some((e) => e.campo === "hora_prazo_pagamento"),
    );

    const aposSorteio = validarRegrasHorariosGrupo({
      aceitaPix: true,
      horaPrazoPagamento: "17:00",
      horaFechamentoLista: "16:20",
      horaSorteio: "16:30",
      horaJogo: "19:00",
    });
    assert.equal(aposSorteio.valido, false);
  });

  it("permite ignorar limite do Pix quando Pix não está entre as formas aceitas", () => {
    const semPix = validarRegrasHorariosGrupo({
      aceitaPix: false,
      horaPrazoPagamento: "18:00",
      horaFechamentoLista: "16:20",
      horaSorteio: "16:30",
      horaJogo: "19:00",
    });
    assert.equal(semPix.valido, true);
  });

  it("bloqueia qualquer horário (Pix, fechamento ou sorteio) igual ou posterior à hora do jogo", () => {
    const sorteioNoJogo = validarRegrasHorariosGrupo({
      aceitaPix: true,
      horaPrazoPagamento: "16:00",
      horaFechamentoLista: "16:30",
      horaSorteio: "19:00",
      horaJogo: "19:00",
    });
    assert.equal(sorteioNoJogo.valido, false);
    assert.ok(sorteioNoJogo.erros.some((e) => e.campo === "hora_sorteio"));

    const fechamentoAposJogo = validarRegrasHorariosGrupo({
      aceitaPix: false,
      horaFechamentoLista: "19:30",
      horaSorteio: "20:00",
      horaJogo: "19:00",
    });
    assert.equal(fechamentoAposJogo.valido, false);
    assert.ok(
      fechamentoAposJogo.erros.some((e) => e.campo === "hora_fechamento_lista"),
    );
  });

  it("usa hora_fechamento_lista como fallback de hora_limite_promocao e herda hora_sorteio em grupos legados", () => {
    const legado = extrairConfigCronograma({ hora_sorteio: "17:00" });
    assert.equal(legado.hora_fechamento_lista, "17:00");
    assert.equal(legado.hora_limite_promocao, "17:00");

    const separado = extrairConfigCronograma({
      hora_fechamento_lista: "16:15",
      hora_sorteio: "16:45",
    });
    assert.equal(separado.hora_fechamento_lista, "16:15");
    assert.equal(separado.hora_limite_promocao, "16:15");
    assert.equal(separado.hora_sorteio, "16:45");
  });

  it("valida hora_fim_jogo posterior à hora_jogo e bloqueia quando igual ou anterior", () => {
    const ok = validarRegrasHorariosGrupo({
      aceitaPix: true,
      horaPrazoPagamento: "16:00",
      horaFechamentoLista: "18:50",
      horaSorteio: "18:59",
      horaJogo: "19:00",
      horaFimJogo: "21:30",
    });
    assert.equal(ok.valido, true);

    const invalido = validarRegrasHorariosGrupo({
      aceitaPix: true,
      horaPrazoPagamento: "16:00",
      horaFechamentoLista: "18:50",
      horaSorteio: "18:59",
      horaJogo: "19:00",
      horaFimJogo: "19:00",
    });
    assert.equal(invalido.valido, false);
    assert.ok(invalido.erros.some((e) => e.campo === "hora_fim_jogo"));
  });
});
