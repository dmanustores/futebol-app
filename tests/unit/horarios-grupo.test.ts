import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  avaliarFechamentoAutomaticoLista,
  deveExibirPrazoPixNaLista,
  extrairConfigCronograma,
  sugerirAjusteHorariosGrupo,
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

describe("Sugestão automática para ajuste simultâneo de horários conflitantes", () => {
  it("não sugere ajuste quando os horários já são válidos", () => {
    const res = sugerirAjusteHorariosGrupo({
      aceitaPix: true,
      horaPrazoPagamento: "16:00",
      horaFechamentoLista: "16:30",
      horaSorteio: "16:30",
      horaJogo: "19:00",
      horaJogoAnterior: "19:00",
      referencia: "dados",
    });
    assert.equal(res.precisaAjuste, false);
    assert.equal(res.impossivelMesmoDia, false);
    assert.equal(res.camposAlterados.length, 0);
  });

  it("ajusta sorteio, fechamento e limite do Pix mantendo os intervalos ao antecipar o jogo (19:00 → 15:00)", () => {
    const res = sugerirAjusteHorariosGrupo({
      aceitaPix: true,
      horaPrazoPagamento: "16:00",
      horaFechamentoLista: "16:30",
      horaSorteio: "16:30",
      horaJogo: "15:00",
      horaJogoAnterior: "19:00",
      referencia: "dados",
    });
    assert.equal(res.precisaAjuste, true);
    assert.equal(res.impossivelMesmoDia, false);
    assert.deepEqual(res.valoresSugeridos, {
      hora_prazo_pagamento: "12:00",
      hora_fechamento_lista: "12:30",
      hora_sorteio: "12:30",
      hora_jogo: "15:00",
      hora_fim_jogo: "",
    });
    assert.deepEqual(
      res.camposAlterados.map((c) => c.campo),
      ["hora_prazo_pagamento", "hora_fechamento_lista", "hora_sorteio"],
    );
  });

  it("não inclui limite do Pix quando Pix está desativado", () => {
    const res = sugerirAjusteHorariosGrupo({
      aceitaPix: false,
      horaPrazoPagamento: "16:00",
      horaFechamentoLista: "16:30",
      horaSorteio: "16:30",
      horaJogo: "15:00",
      horaJogoAnterior: "19:00",
      referencia: "dados",
    });
    assert.equal(res.precisaAjuste, true);
    assert.equal(res.valoresSugeridos.hora_sorteio, "12:30");
    assert.equal(res.valoresSugeridos.hora_fechamento_lista, "12:30");
    assert.ok(
      !res.camposAlterados.some((c) => c.campo === "hora_prazo_pagamento"),
    );
  });

  it("ajusta corretamente para jogos de madrugada sem ultrapassar 00:00 e bloqueia apenas 00:00", () => {
    const madrugada = sugerirAjusteHorariosGrupo({
      aceitaPix: true,
      horaPrazoPagamento: "16:00",
      horaFechamentoLista: "16:30",
      horaSorteio: "16:30",
      horaJogo: "01:30",
      horaJogoAnterior: "19:00",
      referencia: "dados",
    });
    assert.equal(madrugada.impossivelMesmoDia, false);
    const check = validarRegrasHorariosGrupo({
      aceitaPix: true,
      horaPrazoPagamento: madrugada.valoresSugeridos.hora_prazo_pagamento,
      horaFechamentoLista: madrugada.valoresSugeridos.hora_fechamento_lista,
      horaSorteio: madrugada.valoresSugeridos.hora_sorteio,
      horaJogo: madrugada.valoresSugeridos.hora_jogo,
    });
    assert.equal(check.valido, true);

    const meiaNoite = sugerirAjusteHorariosGrupo({
      aceitaPix: true,
      horaPrazoPagamento: "16:00",
      horaFechamentoLista: "16:30",
      horaSorteio: "16:30",
      horaJogo: "00:00",
      referencia: "dados",
    });
    assert.equal(meiaNoite.precisaAjuste, true);
    assert.equal(meiaNoite.impossivelMesmoDia, true);
  });

  it("ajusta hora_fim_jogo quando término explícito fica menor ou igual ao novo início", () => {
    const res = sugerirAjusteHorariosGrupo({
      aceitaPix: true,
      horaPrazoPagamento: "16:00",
      horaFechamentoLista: "16:30",
      horaSorteio: "16:30",
      horaJogo: "21:30",
      horaJogoAnterior: "19:00",
      horaFimJogo: "21:00",
      horaFimJogoAnterior: "21:00",
      referencia: "dados",
    });
    assert.equal(res.precisaAjuste, true);
    assert.equal(res.impossivelMesmoDia, false);
    assert.equal(res.valoresSugeridos.hora_fim_jogo, "23:30");

    const viraDia = sugerirAjusteHorariosGrupo({
      aceitaPix: true,
      horaPrazoPagamento: "16:00",
      horaFechamentoLista: "16:30",
      horaSorteio: "16:30",
      horaJogo: "23:00",
      horaJogoAnterior: "19:00",
      horaFimJogo: "21:00",
      horaFimJogoAnterior: "21:00",
      referencia: "dados",
    });
    assert.equal(viraDia.impossivelMesmoDia, false);
    assert.equal(viraDia.valoresSugeridos.hora_fim_jogo, "");
  });

  it("ajusta limites dependentes ao editar na seção de lista ou financeiro", () => {
    const listaAntecipada = sugerirAjusteHorariosGrupo({
      aceitaPix: true,
      horaPrazoPagamento: "16:00",
      horaFechamentoLista: "15:00",
      horaSorteio: "15:00",
      horaJogo: "19:00",
      referencia: "lista",
    });
    assert.equal(listaAntecipada.impossivelMesmoDia, false);
    assert.equal(listaAntecipada.valoresSugeridos.hora_prazo_pagamento, "14:30");

    const pixAdiado = sugerirAjusteHorariosGrupo({
      aceitaPix: true,
      horaPrazoPagamento: "17:00",
      horaFechamentoLista: "16:30",
      horaSorteio: "16:30",
      horaJogo: "19:00",
      referencia: "financeiro",
    });
    assert.equal(pixAdiado.impossivelMesmoDia, false);
    assert.equal(pixAdiado.valoresSugeridos.hora_fechamento_lista, "17:30");
    assert.equal(pixAdiado.valoresSugeridos.hora_sorteio, "17:30");
    assert.equal(pixAdiado.valoresSugeridos.hora_jogo, "19:00");

    const pixAposJogo = sugerirAjusteHorariosGrupo({
      aceitaPix: true,
      horaPrazoPagamento: "19:00",
      horaFechamentoLista: "16:30",
      horaSorteio: "16:30",
      horaJogo: "19:00",
      horaJogoAnterior: "19:00",
      referencia: "financeiro",
    });
    assert.equal(pixAposJogo.impossivelMesmoDia, false);
    assert.equal(pixAposJogo.valoresSugeridos.hora_fechamento_lista, "19:30");
    assert.equal(pixAposJogo.valoresSugeridos.hora_sorteio, "19:30");
    assert.equal(pixAposJogo.valoresSugeridos.hora_jogo, "22:00");
  });
});

describe("Regras de fechamento automático vs reabertura manual e exibição do Pix na lista", () => {
  it("fecha no novo horário configurado mesmo se já houve fechamento automático em horário anterior", () => {
    const fechamentoAnterior = new Date("2026-12-27T17:38:00Z"); // 14:38 BRT
    const novoPrazo = new Date("2026-12-27T21:40:00Z"); // 18:40 BRT
    const agora = new Date("2026-12-27T21:41:00Z"); // 18:41 BRT

    const res = avaliarFechamentoAutomaticoLista({
      agora,
      statusJogo: "aberto",
      dataHoraFechamentoLista: novoPrazo,
      ultimoFechamentoAutoEm: fechamentoAnterior,
      ultimaReaberturaManualEm: null,
    });
    assert.equal(res.deveFecharAutomaticamente, true);
    assert.equal(res.requerFechamentoManualPorReabertura, false);
  });

  it("não refecha automaticamente após reabertura manual pós-prazo e sinaliza fechamento manual", () => {
    const prazo = new Date("2026-12-27T21:40:00Z");
    const reaberturaPosPrazo = new Date("2026-12-27T21:45:00Z");
    const agora = new Date("2026-12-27T21:50:00Z");

    const res = avaliarFechamentoAutomaticoLista({
      agora,
      statusJogo: "aberto",
      dataHoraFechamentoLista: prazo,
      ultimoFechamentoAutoEm: new Date("2026-12-27T21:40:05Z"),
      ultimaReaberturaManualEm: reaberturaPosPrazo,
    });
    assert.equal(res.deveFecharAutomaticamente, false);
    assert.equal(res.requerFechamentoManualPorReabertura, true);
  });

  it("exibe prazo de Pix na lista apenas quando o grupo aceita Pix e o jogo não está agendado", () => {
    assert.equal(
      deveExibirPrazoPixNaLista({ statusJogo: "aberto", aceitaPix: true }),
      true,
    );
    assert.equal(
      deveExibirPrazoPixNaLista({ statusJogo: "aberto", aceitaPix: false }),
      false,
    );
    assert.equal(
      deveExibirPrazoPixNaLista({ statusJogo: "agendado", aceitaPix: true }),
      false,
    );
  });
});
