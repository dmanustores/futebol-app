import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  avaliarAquecimentoOuPreAbertura,
  avaliarAvisoListaCompletaDiaJogo,
  avaliarLembretePagamento,
  avaliarLembreteVagasAbertas,
} from "../../src/domain/lembrete-vagas.ts";

const FUSO = "America/Sao_Paulo";
const JOGO_SEGUNDA_19H = new Date("2026-12-07T19:00:00-03:00");

describe("Regras do lembrete automático de vagas abertas", () => {
  it("bloqueia se não passaram 2h desde a abertura da lista", () => {
    const res = avaliarLembreteVagasAbertas({
      agora: new Date("2026-12-04T10:30:00-03:00"),
      fuso: FUSO,
      statusJogo: "aberto",
      dataHoraJogo: JOGO_SEGUNDA_19H,
      abertoEm: new Date("2026-12-04T09:00:00-03:00"),
      ultimaInscricaoEm: null,
      titularesAtivos: 10,
      maxTitulares: 15,
      ultimoLembreteEnviadoEm: null,
    });
    assert.equal(res.deveEnviar, false);
    assert.equal(res.motivo, "menos_de_2h_abertura");
  });

  it("bloqueia se houve inscrição há menos de 3h", () => {
    const res = avaliarLembreteVagasAbertas({
      agora: new Date("2026-12-04T14:00:00-03:00"),
      fuso: FUSO,
      statusJogo: "aberto",
      dataHoraJogo: JOGO_SEGUNDA_19H,
      abertoEm: new Date("2026-12-04T09:00:00-03:00"),
      ultimaInscricaoEm: new Date("2026-12-04T12:00:00-03:00"),
      titularesAtivos: 12,
      maxTitulares: 15,
      ultimoLembreteEnviadoEm: null,
    });
    assert.equal(res.deveEnviar, false);
    assert.equal(res.motivo, "movimentacao_recente");
  });

  it("dispara na manhã e novamente na tarde quando fica 3h+ sem movimentação e faltam vagas", () => {
    const manha = avaliarLembreteVagasAbertas({
      agora: new Date("2026-12-05T10:00:00-03:00"),
      fuso: FUSO,
      statusJogo: "aberto",
      dataHoraJogo: JOGO_SEGUNDA_19H,
      abertoEm: new Date("2026-12-04T12:00:00-03:00"),
      ultimaInscricaoEm: new Date("2026-12-04T20:00:00-03:00"),
      titularesAtivos: 11,
      maxTitulares: 15,
      ultimoLembreteEnviadoEm: null,
    });
    assert.equal(manha.deveEnviar, true);
    assert.equal(manha.periodo, "manha");
    assert.equal(manha.vagasRestantes, 4);

    // Segundo disparo com menos de 3h desde o último lembrete deve ser bloqueado
    const intervaloCurto = avaliarLembreteVagasAbertas({
      agora: new Date("2026-12-05T11:30:00-03:00"),
      fuso: FUSO,
      statusJogo: "aberto",
      dataHoraJogo: JOGO_SEGUNDA_19H,
      abertoEm: new Date("2026-12-04T12:00:00-03:00"),
      ultimaInscricaoEm: new Date("2026-12-04T20:00:00-03:00"),
      titularesAtivos: 11,
      maxTitulares: 15,
      ultimoLembreteEnviadoEm: new Date("2026-12-05T10:00:00-03:00"),
      enviosHoje: 1,
    });
    assert.equal(intervaloCurto.deveEnviar, false);
    assert.equal(intervaloCurto.motivo, "intervalo_entre_lembretes");

    // Na mesma janela (manhã) ou à tarde, respeitando o intervalo e o limite diário, pode enviar
    const segundoManha = avaliarLembreteVagasAbertas({
      agora: new Date("2026-12-05T11:30:00-03:00"),
      fuso: FUSO,
      statusJogo: "aberto",
      dataHoraJogo: JOGO_SEGUNDA_19H,
      abertoEm: new Date("2026-12-04T12:00:00-03:00"),
      ultimaInscricaoEm: new Date("2026-12-04T20:00:00-03:00"),
      titularesAtivos: 11,
      maxTitulares: 15,
      ultimoLembreteEnviadoEm: new Date("2026-12-05T08:00:00-03:00"),
      enviosHoje: 1,
      config: {
        horas_sem_inscricao: 3,
        max_por_dia: 3,
        enviar_manha: true,
        enviar_tarde: true,
        enviar_noite: false,
      },
    });
    assert.equal(segundoManha.deveEnviar, true);
    assert.equal(segundoManha.periodo, "manha");

    // Atingido max_por_dia (3x), bloqueia novo envio no mesmo dia
    const limiteDiario = avaliarLembreteVagasAbertas({
      agora: new Date("2026-12-05T17:30:00-03:00"),
      fuso: FUSO,
      statusJogo: "aberto",
      dataHoraJogo: JOGO_SEGUNDA_19H,
      abertoEm: new Date("2026-12-04T12:00:00-03:00"),
      ultimaInscricaoEm: new Date("2026-12-04T20:00:00-03:00"),
      titularesAtivos: 11,
      maxTitulares: 15,
      ultimoLembreteEnviadoEm: new Date("2026-12-05T14:00:00-03:00"),
      enviosHoje: 3,
      config: {
        horas_sem_inscricao: 3,
        max_por_dia: 3,
        enviar_manha: true,
        enviar_tarde: true,
        enviar_noite: false,
      },
    });
    assert.equal(limiteDiario.deveEnviar, false);
    assert.equal(limiteDiario.motivo, "limite_diario_atingido");
  });

  it("bloqueia fora do horário (noite/madrugada), após a hora do jogo ou quando a lista está completa", () => {
    const noite = avaliarLembreteVagasAbertas({
      agora: new Date("2026-12-05T21:00:00-03:00"),
      fuso: FUSO,
      statusJogo: "aberto",
      dataHoraJogo: JOGO_SEGUNDA_19H,
      abertoEm: new Date("2026-12-04T12:00:00-03:00"),
      ultimaInscricaoEm: null,
      titularesAtivos: 10,
      maxTitulares: 15,
      ultimoLembreteEnviadoEm: null,
    });
    assert.equal(noite.deveEnviar, false);
    assert.equal(noite.motivo, "fora_horario_permitido");

    const completa = avaliarLembreteVagasAbertas({
      agora: new Date("2026-12-05T15:00:00-03:00"),
      fuso: FUSO,
      statusJogo: "aberto",
      dataHoraJogo: JOGO_SEGUNDA_19H,
      abertoEm: new Date("2026-12-04T12:00:00-03:00"),
      ultimaInscricaoEm: null,
      titularesAtivos: 15,
      maxTitulares: 15,
      ultimoLembreteEnviadoEm: null,
    });
    assert.equal(completa.deveEnviar, false);
    assert.equal(completa.motivo, "lista_completa");

    const aposJogo = avaliarLembreteVagasAbertas({
      agora: new Date("2026-12-07T19:00:00-03:00"),
      fuso: FUSO,
      statusJogo: "aberto",
      dataHoraJogo: JOGO_SEGUNDA_19H,
      abertoEm: new Date("2026-12-04T12:00:00-03:00"),
      ultimaInscricaoEm: null,
      titularesAtivos: 10,
      maxTitulares: 15,
      ultimoLembreteEnviadoEm: null,
    });
    assert.equal(aposJogo.deveEnviar, false);
    assert.equal(aposJogo.motivo, "apos_hora_jogo");
  });

  it("respeita intervalo personalizado (2h/6h) e janelas habilitadas por grupo", () => {
    // Com 2h sem inscrição habilitado no grupo, após 2h15 já dispara
    const duasHoras = avaliarLembreteVagasAbertas({
      agora: new Date("2026-12-05T14:15:00-03:00"),
      fuso: FUSO,
      statusJogo: "aberto",
      dataHoraJogo: JOGO_SEGUNDA_19H,
      abertoEm: new Date("2026-12-04T12:00:00-03:00"),
      ultimaInscricaoEm: new Date("2026-12-05T12:00:00-03:00"),
      titularesAtivos: 11,
      maxTitulares: 15,
      ultimoLembreteEnviadoEm: null,
      config: {
        horas_sem_inscricao: 2,
        enviar_manha: true,
        enviar_tarde: true,
        enviar_noite: false,
      },
    });
    assert.equal(duasHoras.deveEnviar, true);
    assert.equal(duasHoras.periodo, "tarde");

    // Início da noite (19h30) antes de um jogo às 21h só dispara se enviar_noite = true
    const jogo21h = new Date("2026-12-07T21:00:00-03:00");
    const noiteDesligada = avaliarLembreteVagasAbertas({
      agora: new Date("2026-12-05T19:30:00-03:00"),
      fuso: FUSO,
      statusJogo: "aberto",
      dataHoraJogo: jogo21h,
      abertoEm: new Date("2026-12-04T12:00:00-03:00"),
      ultimaInscricaoEm: null,
      titularesAtivos: 10,
      maxTitulares: 15,
      ultimoLembreteEnviadoEm: null,
      config: {
        horas_sem_inscricao: 3,
        enviar_manha: true,
        enviar_tarde: true,
        enviar_noite: false,
      },
    });
    assert.equal(noiteDesligada.deveEnviar, false);
    assert.equal(noiteDesligada.motivo, "fora_horario_permitido");

    const noiteLigada = avaliarLembreteVagasAbertas({
      agora: new Date("2026-12-05T19:30:00-03:00"),
      fuso: FUSO,
      statusJogo: "aberto",
      dataHoraJogo: jogo21h,
      abertoEm: new Date("2026-12-04T12:00:00-03:00"),
      ultimaInscricaoEm: null,
      titularesAtivos: 10,
      maxTitulares: 15,
      ultimoLembreteEnviadoEm: null,
      config: {
        horas_sem_inscricao: 3,
        enviar_manha: true,
        enviar_tarde: true,
        enviar_noite: true,
      },
    });
    assert.equal(noiteLigada.deveEnviar, true);
    assert.equal(noiteLigada.periodo, "noite");
  });
});

describe("Aviso matinal de lista completa no dia do jogo", () => {
  const PRAZO_16H = new Date("2026-12-07T16:00:00-03:00");

  it("dispara na manhã do dia do jogo quando a lista está completa e antes das 16h", () => {
    const res = avaliarAvisoListaCompletaDiaJogo({
      agora: new Date("2026-12-07T08:30:00-03:00"),
      fuso: FUSO,
      statusJogo: "aberto",
      dataHoraJogo: JOGO_SEGUNDA_19H,
      dataHoraPrazoPagamento: PRAZO_16H,
      titularesAtivos: 15,
      maxTitulares: 15,
      ultimoAvisoListaCompletaEm: null,
    });
    assert.equal(res.deveEnviar, true);
  });

  it("não dispara antes do dia do jogo, à tarde ou se já enviou hoje", () => {
    const vespera = avaliarAvisoListaCompletaDiaJogo({
      agora: new Date("2026-12-06T09:00:00-03:00"),
      fuso: FUSO,
      statusJogo: "aberto",
      dataHoraJogo: JOGO_SEGUNDA_19H,
      dataHoraPrazoPagamento: PRAZO_16H,
      titularesAtivos: 15,
      maxTitulares: 15,
      ultimoAvisoListaCompletaEm: null,
    });
    assert.equal(vespera.deveEnviar, false);
    assert.equal(vespera.motivo, "nao_eh_dia_do_jogo");

    const tarde = avaliarAvisoListaCompletaDiaJogo({
      agora: new Date("2026-12-07T14:00:00-03:00"),
      fuso: FUSO,
      statusJogo: "aberto",
      dataHoraJogo: JOGO_SEGUNDA_19H,
      dataHoraPrazoPagamento: PRAZO_16H,
      titularesAtivos: 15,
      maxTitulares: 15,
      ultimoAvisoListaCompletaEm: null,
    });
    assert.equal(tarde.deveEnviar, false);
    assert.equal(tarde.motivo, "fora_janela_manha");

    const repetido = avaliarAvisoListaCompletaDiaJogo({
      agora: new Date("2026-12-07T10:00:00-03:00"),
      fuso: FUSO,
      statusJogo: "aberto",
      dataHoraJogo: JOGO_SEGUNDA_19H,
      dataHoraPrazoPagamento: PRAZO_16H,
      titularesAtivos: 15,
      maxTitulares: 15,
      ultimoAvisoListaCompletaEm: new Date("2026-12-07T08:15:00-03:00"),
    });
    assert.equal(repetido.deveEnviar, false);
    assert.equal(repetido.motivo, "ja_enviado_hoje");
  });

  it("avisa 1x quando a lista completa antes do dia do jogo e pausa até a manhã do jogo", () => {
    const abertoEm = new Date("2026-12-04T11:00:00-03:00");
    const aoCompletarSabado = avaliarAvisoListaCompletaDiaJogo({
      agora: new Date("2026-12-05T15:10:00-03:00"),
      fuso: FUSO,
      statusJogo: "aberto",
      dataHoraJogo: JOGO_SEGUNDA_19H,
      dataHoraPrazoPagamento: PRAZO_16H,
      titularesAtivos: 15,
      maxTitulares: 15,
      ultimoAvisoListaCompletaEm: null,
      abertoEm,
    });
    assert.equal(aoCompletarSabado.deveEnviar, true);

    // No domingo permanece pausado aguardando comandos ou o dia do jogo
    const domingoPausado = avaliarAvisoListaCompletaDiaJogo({
      agora: new Date("2026-12-06T10:00:00-03:00"),
      fuso: FUSO,
      statusJogo: "aberto",
      dataHoraJogo: JOGO_SEGUNDA_19H,
      dataHoraPrazoPagamento: PRAZO_16H,
      titularesAtivos: 15,
      maxTitulares: 15,
      ultimoAvisoListaCompletaEm: new Date("2026-12-05T15:10:00-03:00"),
      abertoEm,
    });
    assert.equal(domingoPausado.deveEnviar, false);
    assert.equal(domingoPausado.motivo, "nao_eh_dia_do_jogo");

    // Na manhã do dia do jogo (segunda) envia o aviso final antes do prazo
    const segundaManha = avaliarAvisoListaCompletaDiaJogo({
      agora: new Date("2026-12-07T08:30:00-03:00"),
      fuso: FUSO,
      statusJogo: "aberto",
      dataHoraJogo: JOGO_SEGUNDA_19H,
      dataHoraPrazoPagamento: PRAZO_16H,
      titularesAtivos: 15,
      maxTitulares: 15,
      ultimoAvisoListaCompletaEm: new Date("2026-12-05T15:10:00-03:00"),
      abertoEm,
    });
    assert.equal(segundaManha.deveEnviar, true);
  });
});

describe("Aquecimento na véspera e pré-abertura da lista", () => {
  const ABERTURA_SEXTA_11H = new Date("2026-12-04T11:00:00-03:00");

  it("dispara aquecimento na quinta-feira e pré-abertura 2h e 1h antes na sexta", () => {
    const quinta = avaliarAquecimentoOuPreAbertura({
      agora: new Date("2026-12-03T10:00:00-03:00"),
      fuso: FUSO,
      statusJogo: "agendado",
      dataHoraAbertura: ABERTURA_SEXTA_11H,
      ultimoAquecimentoEm: null,
      ultimoPreAberturaEm: null,
    });
    assert.equal(quinta.tipo, "aquecimento_vespera");

    // Às 08:00 (3h antes de 11h) ainda aguarda o marco de 2h
    const sexta8h = avaliarAquecimentoOuPreAbertura({
      agora: new Date("2026-12-04T08:00:00-03:00"),
      fuso: FUSO,
      statusJogo: "agendado",
      dataHoraAbertura: ABERTURA_SEXTA_11H,
      ultimoAquecimentoEm: new Date("2026-12-03T10:00:00-03:00"),
      ultimoPreAberturaEm: null,
    });
    assert.equal(sexta8h.tipo, null);
    assert.equal(sexta8h.motivo, "aguardando_marco_2h");

    // Às 09:00 (2h antes) dispara marco de 2h
    const sexta9h = avaliarAquecimentoOuPreAbertura({
      agora: new Date("2026-12-04T09:00:00-03:00"),
      fuso: FUSO,
      statusJogo: "agendado",
      dataHoraAbertura: ABERTURA_SEXTA_11H,
      ultimoAquecimentoEm: new Date("2026-12-03T10:00:00-03:00"),
      ultimoPreAberturaEm: null,
    });
    assert.equal(sexta9h.tipo, "pre_abertura_hoje");
    assert.equal(sexta9h.marcoPreAbertura, "2h");

    // Às 09:30 não repete o marco de 2h
    const sexta9h30 = avaliarAquecimentoOuPreAbertura({
      agora: new Date("2026-12-04T09:30:00-03:00"),
      fuso: FUSO,
      statusJogo: "agendado",
      dataHoraAbertura: ABERTURA_SEXTA_11H,
      ultimoAquecimentoEm: null,
      ultimoPreAberturaEm: new Date("2026-12-04T09:00:00-03:00"),
    });
    assert.equal(sexta9h30.tipo, null);
    assert.equal(sexta9h30.motivo, "pre_abertura_2h_ja_enviada");

    // Às 10:00 (1h antes) dispara marco de 1h mesmo já tendo enviado às 09:00
    const sexta10h = avaliarAquecimentoOuPreAbertura({
      agora: new Date("2026-12-04T10:00:00-03:00"),
      fuso: FUSO,
      statusJogo: "agendado",
      dataHoraAbertura: ABERTURA_SEXTA_11H,
      ultimoAquecimentoEm: null,
      ultimoPreAberturaEm: new Date("2026-12-04T09:00:00-03:00"),
    });
    assert.equal(sexta10h.tipo, "pre_abertura_hoje");
    assert.equal(sexta10h.marcoPreAbertura, "1h");
  });

  it("não repete o marco de 1h e bloqueia após a hora de abertura", () => {
    const repetido1h = avaliarAquecimentoOuPreAbertura({
      agora: new Date("2026-12-04T10:30:00-03:00"),
      fuso: FUSO,
      statusJogo: "agendado",
      dataHoraAbertura: ABERTURA_SEXTA_11H,
      ultimoAquecimentoEm: null,
      ultimoPreAberturaEm: new Date("2026-12-04T10:05:00-03:00"),
    });
    assert.equal(repetido1h.tipo, null);
    assert.equal(repetido1h.motivo, "pre_abertura_1h_ja_enviada");

    const aposAbertura = avaliarAquecimentoOuPreAbertura({
      agora: new Date("2026-12-04T11:05:00-03:00"),
      fuso: FUSO,
      statusJogo: "agendado",
      dataHoraAbertura: ABERTURA_SEXTA_11H,
      ultimoAquecimentoEm: null,
      ultimoPreAberturaEm: null,
    });
    assert.equal(aposAbertura.tipo, null);
    assert.equal(aposAbertura.motivo, "apos_abertura");
  });
});

describe("Regras da cobrança de pendentes (caloteiros)", () => {
  const PRAZO_16H = new Date("2026-12-07T16:00:00-03:00");

  it("dispara nos marcos de 2h e 1h antes do prazo apenas quando há pendentes", () => {
    const antes2h = avaliarLembretePagamento({
      agora: new Date("2026-12-07T13:30:00-03:00"),
      statusJogo: "aberto",
      dataHoraPrazoPagamento: PRAZO_16H,
      quantidadePendentes: 3,
      ultimoLembretePagamentoEm: null,
    });
    assert.equal(antes2h.deveEnviar, false);
    assert.equal(antes2h.motivo, "aguardando_marco_2h");

    const marco2h = avaliarLembretePagamento({
      agora: new Date("2026-12-07T14:05:00-03:00"),
      statusJogo: "aberto",
      dataHoraPrazoPagamento: PRAZO_16H,
      quantidadePendentes: 3,
      ultimoLembretePagamentoEm: null,
    });
    assert.equal(marco2h.deveEnviar, true);
    assert.equal(marco2h.marco, "2h");

    const repetido2h = avaliarLembretePagamento({
      agora: new Date("2026-12-07T14:30:00-03:00"),
      statusJogo: "aberto",
      dataHoraPrazoPagamento: PRAZO_16H,
      quantidadePendentes: 3,
      ultimoLembretePagamentoEm: new Date("2026-12-07T14:05:00-03:00"),
    });
    assert.equal(repetido2h.deveEnviar, false);
    assert.equal(repetido2h.motivo, "lembrete_2h_ja_enviado");

    const marco1h = avaliarLembretePagamento({
      agora: new Date("2026-12-07T15:05:00-03:00"),
      statusJogo: "fechado",
      dataHoraPrazoPagamento: PRAZO_16H,
      quantidadePendentes: 2,
      ultimoLembretePagamentoEm: new Date("2026-12-07T14:05:00-03:00"),
    });
    assert.equal(marco1h.deveEnviar, true);
    assert.equal(marco1h.marco, "1h");

    const semPendentes = avaliarLembretePagamento({
      agora: new Date("2026-12-07T15:10:00-03:00"),
      statusJogo: "aberto",
      dataHoraPrazoPagamento: PRAZO_16H,
      quantidadePendentes: 0,
      ultimoLembretePagamentoEm: null,
    });
    assert.equal(semPendentes.deveEnviar, false);
    assert.equal(semPendentes.motivo, "sem_pendentes");

    const aposPrazo = avaliarLembretePagamento({
      agora: new Date("2026-12-07T16:05:00-03:00"),
      statusJogo: "aberto",
      dataHoraPrazoPagamento: PRAZO_16H,
      quantidadePendentes: 2,
      ultimoLembretePagamentoEm: null,
    });
    assert.equal(aposPrazo.deveEnviar, false);
    assert.equal(aposPrazo.motivo, "apos_prazo_pagamento");
  });
});
