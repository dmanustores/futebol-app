import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { calcularRodadaAtual } from "../../src/domain/cronograma.ts";
import { filtrarAvisosMural } from "../../src/domain/mural.ts";

const FUSO = "America/Sao_Paulo";
const CONFIG_PADRAO = {
  dia_jogo: 1, // segunda
  hora_jogo: "19:00",
  dia_abertura: 5, // sexta
  hora_abertura: "11:00",
};

describe("Filtro do mural de avisos por ciclo e dia do jogo", () => {
  it("mantém lista_aberta e lembrete_vagas antes do dia do jogo e oculta avisos da semana passada", () => {
    const agora = new Date("2026-12-06T15:00:00-03:00"); // domingo
    const rodada = calcularRodadaAtual(agora, CONFIG_PADRAO, FUSO);

    const avisos = [
      {
        id: "1",
        tipo: "lista_aberta",
        texto: "Lista aberta!",
        criado_em: "2026-12-04T11:01:00-03:00",
      },
      {
        id: "2",
        tipo: "lembrete_vagas",
        texto: "Falta gente!",
        criado_em: "2026-12-05T14:00:00-03:00",
      },
      {
        id: "antigo",
        tipo: "lista_aberta",
        texto: "Lista da semana passada",
        criado_em: "2026-11-27T11:01:00-03:00",
      },
    ];

    const filtrados = filtrarAvisosMural(avisos, {
      agora,
      fuso: FUSO,
      rodada,
      statusJogoAtual: "aberto",
    });

    assert.deepEqual(
      filtrados.map((a) => a.id),
      ["1", "2"],
    );
  });

  it("oculta lista_aberta e lembrete_vagas no dia do jogo, mantendo avisos do dia", () => {
    const agora = new Date("2026-12-07T09:00:00-03:00"); // segunda (dia do jogo)
    const rodada = calcularRodadaAtual(agora, CONFIG_PADRAO, FUSO);

    const avisos = [
      {
        id: "1",
        tipo: "lista_aberta",
        texto: "Lista aberta!",
        criado_em: "2026-12-04T11:01:00-03:00",
      },
      {
        id: "2",
        tipo: "lembrete_vagas",
        texto: "Falta gente!",
        criado_em: "2026-12-06T18:00:00-03:00",
      },
      {
        id: "3",
        tipo: "times_confirmados",
        texto: "Times confirmados!",
        criado_em: "2026-12-07T16:40:00-03:00",
      },
      {
        id: "4",
        tipo: "suplente_promovido",
        texto: "Suplente promovido!",
        criado_em: "2026-12-07T14:00:00-03:00",
      },
    ];

    const filtrados = filtrarAvisosMural(avisos, {
      agora,
      fuso: FUSO,
      rodada,
      statusJogoAtual: "aberto",
    });

    assert.deepEqual(
      filtrados.map((a) => a.id),
      ["3", "4"],
    );
  });

  it("oculta avisos pré-jogo quando o jogo já foi encerrado", () => {
    const agora = new Date("2026-12-07T20:30:00-03:00");
    const rodada = calcularRodadaAtual(agora, CONFIG_PADRAO, FUSO);

    const avisos = [
      {
        id: "3",
        tipo: "times_confirmados",
        texto: "Times confirmados!",
        criado_em: "2026-12-07T16:40:00-03:00",
      },
      {
        id: "5",
        tipo: "partidas_resumo",
        texto: "Resumo das partidas!",
        criado_em: "2026-12-07T20:25:00-03:00",
      },
    ];

    const filtrados = filtrarAvisosMural(avisos, {
      agora,
      fuso: FUSO,
      rodada,
      statusJogoAtual: "encerrado",
    });

    assert.deepEqual(
      filtrados.map((a) => a.id),
      ["5"],
    );
  });

  it("substitui lembrete_vagas repetidos mantendo apenas o mais recente e oculta aquecimento após abertura", () => {
    const agora = new Date("2026-12-05T16:00:00-03:00"); // sábado
    const rodada = calcularRodadaAtual(agora, CONFIG_PADRAO, FUSO);

    const avisos = [
      {
        id: "lembrete-novo",
        tipo: "lembrete_vagas",
        texto: "Faltam 2 vagas!",
        criado_em: "2026-12-05T14:00:00-03:00",
      },
      {
        id: "lembrete-velho",
        tipo: "lembrete_vagas",
        texto: "Faltam 4 vagas!",
        criado_em: "2026-12-04T15:00:00-03:00",
      },
      {
        id: "aquec",
        tipo: "aquecimento_vespera",
        texto: "Amanhã abre!",
        criado_em: "2026-12-03T10:00:00-03:00",
      },
      {
        id: "aberta",
        tipo: "lista_aberta",
        texto: "Lista aberta!",
        criado_em: "2026-12-04T11:01:00-03:00",
      },
    ];

    const filtrados = filtrarAvisosMural(avisos, {
      agora,
      fuso: FUSO,
      rodada,
      statusJogoAtual: "aberto",
    });

    assert.deepEqual(
      filtrados.map((a) => a.id),
      ["lembrete-novo", "aberta"],
    );
  });

  it("mantém partidas_resumo na terça (até 36h) e deixa quarta clean (> 36h)", () => {
    const resumo = {
      id: "resumo",
      tipo: "partidas_resumo",
      texto: "Time A campeão!",
      criado_em: "2026-12-07T21:30:00-03:00",
    };

    const terca = new Date("2026-12-08T12:00:00-03:00");
    const rodadaTerca = calcularRodadaAtual(terca, CONFIG_PADRAO, FUSO);
    const naTerca = filtrarAvisosMural([resumo], {
      agora: terca,
      fuso: FUSO,
      rodada: rodadaTerca,
      statusJogoAtual: null,
    });
    assert.deepEqual(
      naTerca.map((a) => a.id),
      ["resumo"],
    );

    const quartaNoite = new Date("2026-12-09T12:00:00-03:00");
    const rodadaQuarta = calcularRodadaAtual(quartaNoite, CONFIG_PADRAO, FUSO);
    const naQuarta = filtrarAvisosMural([resumo], {
      agora: quartaNoite,
      fuso: FUSO,
      rodada: rodadaQuarta,
      statusJogoAtual: null,
    });
    assert.deepEqual(naQuarta, []);
  });

  it("oculta lista_completa_dia_jogo após sorteio confirmado e oculta sorteio após o dia do jogo", () => {
    const agoraJogo = new Date("2026-12-07T17:00:00-03:00");
    const rodada = calcularRodadaAtual(agoraJogo, CONFIG_PADRAO, FUSO);

    const avisos = [
      {
        id: "completa",
        tipo: "lista_completa_dia_jogo",
        texto: "Casa cheia!",
        criado_em: "2026-12-07T09:00:00-03:00",
      },
      {
        id: "times",
        tipo: "times_confirmados",
        texto: "Times sorteados!",
        criado_em: "2026-12-07T16:35:00-03:00",
      },
    ];

    const duranteDiaSorteado = filtrarAvisosMural(avisos, {
      agora: agoraJogo,
      fuso: FUSO,
      rodada,
      statusJogoAtual: "sorteado",
    });
    assert.deepEqual(
      duranteDiaSorteado.map((a) => a.id),
      ["times"],
    );

    const aposJogo = new Date("2026-12-07T22:00:00-03:00");
    const depoisDoJogo = filtrarAvisosMural(avisos, {
      agora: aposJogo,
      fuso: FUSO,
      rodada,
      statusJogoAtual: "sorteado",
    });
    assert.deepEqual(depoisDoJogo, []);
  });

  it("oculta avisos pré-jogo da semana anterior mesmo com dias_abertura_lista=7 ou mudança de dia do jogo", () => {
    // Cenário 1: abertura 7 dias antes (segunda 11h para segunda seguinte)
    const config7Dias = {
      dia_jogo: 1,
      hora_jogo: "19:00",
      dias_abertura_lista: 7,
      hora_abertura: "11:00",
    };
    const tercaPosJogo = new Date("2026-12-08T10:00:00-03:00");
    const rodada7Dias = calcularRodadaAtual(tercaPosJogo, config7Dias, FUSO);

    const avisosSemanaPassada = [
      {
        id: "times-passado",
        tipo: "times_confirmados",
        texto: "Times sorteados!",
        criado_em: "2026-12-07T16:35:00-03:00",
      },
    ];
    assert.deepEqual(
      filtrarAvisosMural(avisosSemanaPassada, {
        agora: tercaPosJogo,
        fuso: FUSO,
        rodada: rodada7Dias,
        statusJogoAtual: "aberto",
      }),
      [],
    );

    // Cenário 2: grupo mudou de domingo (13/12 encerrado) para quinta (17/12 aberto)
    const configQuinta = {
      dia_jogo: 4,
      hora_jogo: "19:00",
      dias_abertura_lista: 3,
      hora_abertura: "11:00",
    };
    const quintaManha = new Date("2026-12-17T09:00:00-03:00");
    const rodadaQuinta = calcularRodadaAtual(quintaManha, configQuinta, FUSO);

    const avisosDomingo = [
      {
        id: "times-domingo",
        tipo: "times_confirmados",
        texto: "Times de domingo!",
        criado_em: "2026-12-13T18:47:00-03:00",
      },
      {
        id: "lista-quinta",
        tipo: "lista_aberta",
        texto: "Lista de quinta!",
        criado_em: "2026-12-14T11:01:00-03:00",
      },
    ];
    assert.deepEqual(
      filtrarAvisosMural(avisosDomingo, {
        agora: quintaManha,
        fuso: FUSO,
        rodada: rodadaQuinta,
        statusJogoAtual: "aberto",
        ultimoJogoEncerradoDataHora: "2026-12-13T22:00:00.000Z", // 13/12 19:00 BRT
      }),
      [],
    );
  });
});
