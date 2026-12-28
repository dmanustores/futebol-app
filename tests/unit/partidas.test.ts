import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  corHexEhClara,
  extrairCoresColetes,
  obterNomeTime,
} from "../../src/domain/coletes.ts";
import {
  calcularClassificacaoDia,
  calcularRankingJogadores,
  decidirProximaPartida,
  gerarTextoResumoPartidas,
  interpretarComandoVoz,
  partidaEncerrouPorLimiteGols,
  sugerirConfrontoInicial,
} from "../../src/domain/partidas.ts";

describe("Regras de partidas ao vivo, empate e comando de voz", () => {
  it("quando empata na regra 'sai_quem_estava_ganhando', sai o defensor e não contabiliza vitória", () => {
    // Partida 1: Time A venceu Time B (2x1) → Time A fica como defensor contra Time C
    const p1 = decidirProximaPartida({
      timeCasa: "A",
      timeVisitante: "B",
      golsCasa: 2,
      golsVisitante: 1,
      timeDefensor: null,
      regraEmpate: "sai_quem_estava_ganhando",
    });
    assert.equal(p1.vencedor, "A");
    assert.equal(p1.proximoCasa, "A");
    assert.equal(p1.proximoVisitante, "C");
    assert.equal(p1.proximoDefensor, "A");

    // Partida 2: Time A (defensor) empata com Time C (1x1) → Time A sai e Time C fica contra Time B
    const p2 = decidirProximaPartida({
      timeCasa: "A",
      timeVisitante: "C",
      golsCasa: 1,
      golsVisitante: 1,
      timeDefensor: p1.proximoDefensor,
      regraEmpate: "sai_quem_estava_ganhando",
    });
    assert.equal(p2.vencedor, "empate");
    assert.equal(p2.quemSai, "A");
    assert.equal(p2.quemFica, "C");
    assert.equal(p2.proximoCasa, "C");
    assert.equal(p2.proximoVisitante, "B");
  });

  it("classificação do dia não soma ponto de vitória em empate", () => {
    const classif = calcularClassificacaoDia([
      { time_casa: "A", time_visitante: "B", gols_casa: 2, gols_visitante: 0, vencedor: "A" },
      { time_casa: "A", time_visitante: "C", gols_casa: 1, gols_visitante: 1, vencedor: "empate" },
      { time_casa: "C", time_visitante: "B", gols_casa: 2, gols_visitante: 1, vencedor: "C" },
    ]);

    const a = classif.find((x) => x.time === "A")!;
    const b = classif.find((x) => x.time === "B")!;
    const c = classif.find((x) => x.time === "C")!;

    assert.equal(a.vitorias, 1);
    assert.equal(a.empates, 1);
    assert.equal(c.vitorias, 1);
    assert.equal(c.empates, 1);
    assert.equal(b.vitorias, 0);
    assert.equal(b.derrotas, 2);
    // A tem saldo +2, C tem saldo +1 → A fica em 1º
    assert.equal(classif[0].time, "A");
  });

  it("calcula artilharia e assistências ignorando gol contra na artilharia", () => {
    const ranking = calcularRankingJogadores(
      [
        { tipo: "gol", autor_inscricao_id: "i1", assistencia_inscricao_id: "i2" },
        { tipo: "gol", autor_inscricao_id: "i1", assistencia_inscricao_id: null },
        { tipo: "gol_contra", autor_inscricao_id: "i3", assistencia_inscricao_id: null },
      ],
      [
        { inscricaoId: "i1", apelido: "Magoo", time: "A" },
        { inscricaoId: "i2", apelido: "João", time: "A" },
        { inscricaoId: "i3", apelido: "Pedro", time: "B" },
      ],
    );

    assert.equal(ranking.length, 2);
    assert.equal(ranking[0].apelido, "Magoo");
    assert.equal(ranking[0].gols, 2);
    assert.equal(ranking[1].apelido, "João");
    assert.equal(ranking[1].assistencias, 1);
  });

  it("interpreta comando de voz em pt-BR para gol e assistência", () => {
    const jogadores = [
      { inscricaoId: "i1", apelido: "Magoo", time: "A" as const },
      { inscricaoId: "i2", apelido: "João", time: "A" as const },
      { inscricaoId: "i3", apelido: "Carlos", time: "B" as const },
    ];

    const cmd = interpretarComandoVoz(
      "Gol do Magoo assistência do João",
      jogadores,
      "A",
      "B",
    );
    assert.ok(cmd);
    assert.equal(cmd.tipo, "gol");
    assert.equal(cmd.autorInscricaoId, "i1");
    assert.equal(cmd.assistenciaInscricaoId, "i2");
    assert.equal(cmd.timeBeneficiado, "A");

    const contra = interpretarComandoVoz(
      "Gol contra do Carlos",
      jogadores,
      "A",
      "B",
    );
    assert.ok(contra);
    assert.equal(contra.tipo, "gol_contra");
    assert.equal(contra.timeBeneficiado, "A");

    // Tolerância fonética e de transcrição do microfone (ex.: iOS ouvindo "mano" ou "mago" para "Magoo", "rafa" para "Rapha")
    const jogadoresVoz = [
      { inscricaoId: "i1", apelido: "Magoo", time: "A" as const },
      { inscricaoId: "i2", apelido: "Rapha", time: "B" as const },
      { inscricaoId: "i3", apelido: "Chiba", time: "B" as const },
    ];
    const fonetico = interpretarComandoVoz(
      "Gol do rafa",
      jogadoresVoz,
      "A",
      "B",
    );
    assert.equal(fonetico?.autorInscricaoId, "i2");
    assert.equal(fonetico?.timeBeneficiado, "B");

    const aproximado = interpretarComandoVoz(
      "Gol do mano",
      jogadoresVoz,
      "A",
      "B",
    );
    assert.equal(aproximado?.autorInscricaoId, "i1");
    assert.equal(aproximado?.timeBeneficiado, "A");

    // Se houver ambiguidade entre dois nomes igualmente próximos, não chuta
    const ambiguo = interpretarComandoVoz(
      "Gol do mano",
      [
        { inscricaoId: "a1", apelido: "Mago", time: "A" as const },
        { inscricaoId: "a2", apelido: "Manu", time: "B" as const },
      ],
      "A",
      "B",
    );
    assert.equal(ambiguo?.autorInscricaoId, null);
    assert.equal(ambiguo?.timeBeneficiado, null);

    // Numerais por extenso e junção de letra+dígito (ex.: "Gol teste dois" -> "teste2")
    const jogadoresNumerados = [
      { inscricaoId: "t1", apelido: "teste1", time: "A" as const },
      { inscricaoId: "t2", apelido: "teste2", time: "B" as const },
      { inscricaoId: "t10", apelido: "teste10", time: "A" as const },
    ];
    const cmdTesteDois = interpretarComandoVoz(
      "Gol teste dois",
      jogadoresNumerados,
      "A",
      "B",
    );
    assert.equal(cmdTesteDois?.autorInscricaoId, "t2");
    assert.equal(cmdTesteDois?.timeBeneficiado, "B");

    const cmdTesteUm = interpretarComandoVoz(
      "Gol do teste um",
      jogadoresNumerados,
      "A",
      "B",
    );
    assert.equal(cmdTesteUm?.autorInscricaoId, "t1");
    assert.equal(cmdTesteUm?.timeBeneficiado, "A");
  });

  it("fornece as 6 cores de coletes padrão ativas e reconhece no comando de voz e resumo", () => {
    const cores = extrairCoresColetes({});
    assert.deepEqual(
      cores.map((c) => c.nome),
      ["Amarelo", "Vermelho", "Preto", "Azul", "Laranja", "Verde"],
    );
    assert.ok(cores.every((c) => c.ativo));

    assert.equal(corHexEhClara("#eab308"), true);
    assert.equal(corHexEhClara("#18181b"), false);

    const nomesTimes = {
      A: { nome: "Azul", cor_hex: "#2563eb" },
      B: { nome: "Laranja", cor_hex: "#ea580c" },
    };
    assert.equal(obterNomeTime("A", nomesTimes), "Time Azul");
    assert.equal(obterNomeTime("C", nomesTimes), "Time C");

    const cmdCor = interpretarComandoVoz(
      "Gol do time azul",
      [],
      "A",
      "B",
      nomesTimes,
    );
    assert.ok(cmdCor);
    assert.equal(cmdCor.timeBeneficiado, "A");

    const resumo = gerarTextoResumoPartidas({
      grupoNome: "Barber Fut",
      classificacao: [
        {
          time: "A",
          jogos: 1,
          vitorias: 1,
          empates: 0,
          derrotas: 0,
          golsPro: 2,
          golsContra: 0,
          saldo: 2,
        },
      ],
      ranking: [
        {
          inscricaoId: "m1",
          apelido: "Rapha",
          time: "A",
          gols: 2,
          assistencias: 1,
        },
      ],
      totalPartidas: 1,
      nomesTimes,
      fraseAnimacao: "🔥 O resto agora é resenha!",
    });
    assert.ok(resumo.includes("Time Azul: 1V 0E 0D"));
    assert.ok(resumo.includes("🔥 O resto agora é resenha!"));
    assert.equal(resumo.includes("Artilharia e assistências"), false);
  });

  it("sugere Time A x Time B no modo sequencial e sorteia par válido no modo aleatório", () => {
    const seq = sugerirConfrontoInicial("sequencial", "jogo-123");
    assert.deepEqual(seq, { time_casa: "A", time_visitante: "B" });

    const alea1 = sugerirConfrontoInicial("aleatorio", "jogo-abc");
    const alea2 = sugerirConfrontoInicial("aleatorio", "jogo-abc");
    assert.deepEqual(alea1, alea2);
    assert.notEqual(alea1.time_casa, alea1.time_visitante);
  });

  it("rotaciona corretamente confrontos para 2 times (A x B) e 4 times (A, B, C, D)", () => {
    const dec2Times = decidirProximaPartida({
      timeCasa: "A",
      timeVisitante: "B",
      golsCasa: 2,
      golsVisitante: 0,
      timeDefensor: null,
      regraEmpate: "sai_quem_estava_ganhando",
      quantidadeTimes: 2,
    });
    assert.equal(dec2Times.proximoCasa, "A");
    assert.equal(dec2Times.proximoVisitante, "B");

    const dec4TimesJogo1 = decidirProximaPartida({
      timeCasa: "A",
      timeVisitante: "B",
      golsCasa: 2,
      golsVisitante: 1,
      timeDefensor: null,
      regraEmpate: "sai_quem_estava_ganhando",
      quantidadeTimes: 4,
      ultimoQueSaiu: null,
    });
    assert.equal(dec4TimesJogo1.proximoCasa, "A");
    assert.equal(dec4TimesJogo1.proximoVisitante, "C");
    assert.equal(dec4TimesJogo1.quemSai, "B");

    // Na partida 2 (A x C), B acabou de sair -> deve entrar D
    const dec4TimesJogo2 = decidirProximaPartida({
      timeCasa: "A",
      timeVisitante: "C",
      golsCasa: 2,
      golsVisitante: 0,
      timeDefensor: "A",
      regraEmpate: "sai_quem_estava_ganhando",
      quantidadeTimes: 4,
      ultimoQueSaiu: "B",
    });
    assert.equal(dec4TimesJogo2.proximoCasa, "A");
    assert.equal(dec4TimesJogo2.proximoVisitante, "D");
  });

  it("na regra saem_os_dois (4 times), empate tira ambos os times e coloca os 2 de fora", () => {
    const empateAB = decidirProximaPartida({
      timeCasa: "A",
      timeVisitante: "B",
      golsCasa: 1,
      golsVisitante: 1,
      timeDefensor: "A",
      regraEmpate: "saem_os_dois",
      quantidadeTimes: 4,
    });
    assert.equal(empateAB.vencedor, "empate");
    assert.equal(empateAB.saemOsDois, true);
    assert.equal(empateAB.proximoCasa, "C");
    assert.equal(empateAB.proximoVisitante, "D");
    assert.equal(empateAB.proximoDefensor, null);

    const empateBD = decidirProximaPartida({
      timeCasa: "B",
      timeVisitante: "D",
      golsCasa: 0,
      golsVisitante: 0,
      timeDefensor: null,
      regraEmpate: "saem_os_dois",
      quantidadeTimes: 4,
    });
    assert.equal(empateBD.proximoCasa, "A");
    assert.equal(empateBD.proximoVisitante, "C");
  });

  it("identifica corretamente quando a partida encerrou por limite de gols", () => {
    assert.equal(
      partidaEncerrouPorLimiteGols({
        limite_gols: 2,
        gols_casa: 2,
        gols_visitante: 0,
      }),
      true,
    );
    assert.equal(
      partidaEncerrouPorLimiteGols({
        limite_gols: 2,
        gols_casa: 1,
        gols_visitante: 1,
      }),
      false,
    );
    assert.equal(
      partidaEncerrouPorLimiteGols({
        limite_gols: null,
        gols_casa: 3,
        gols_visitante: 0,
      }),
      false,
    );
  });
});
