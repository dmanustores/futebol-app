import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { podeIniciarSorteioAutomatico } from "../../src/domain/cronograma.ts";
import {
  avaliarSugestaoGoleirosFixos,
  gerarSorteioAutomatico,
} from "../../src/domain/sorteio/gerar.ts";
import { alocacaoPatchSchema } from "../../src/schemas/sorteio.ts";
import { calcularPenalidades } from "../../src/domain/sorteio/penalidades.ts";
import {
  avaliarAlertaRepeticao,
  calcularIndiceRepeticao,
} from "../../src/domain/sorteio/repeticao.ts";
import {
  calcularCotaSorteiosAutomaticos,
  CONFIG_SORTEIO_PADRAO,
  extrairConfigSorteio,
  type AlocacaoSorteio,
  type JogadorSorteio,
} from "../../src/domain/sorteio/tipos.ts";
import { validarRegrasDuras } from "../../src/domain/sorteio/validar.ts";

function criarTitulares(
  qtdGoleiros: number,
  estrelasLinha: number[],
): JogadorSorteio[] {
  const lista: JogadorSorteio[] = [];
  for (let i = 0; i < qtdGoleiros; i++) {
    lista.push({
      inscricaoId: `g-${i + 1}`,
      membroId: `mg-${i + 1}`,
      apelido: `Goleiro ${i + 1}`,
      posicao: "goleiro",
      estrelas: null,
    });
  }
  for (let i = 0; i < estrelasLinha.length; i++) {
    lista.push({
      inscricaoId: `l-${i + 1}`,
      membroId: `ml-${i + 1}`,
      apelido: `Linha ${i + 1}`,
      posicao: "linha",
      estrelas: estrelasLinha[i],
    });
  }
  return lista;
}

describe("Regras de sorteio e índice de repetição (PRD seção 21)", () => {
  it("gera sorteio automático válido também com 0, 1, 2 ou 4 goleiros (sem bloqueio por quantidade de goleiros)", () => {
    for (const qtdG of [0, 1, 2, 4]) {
      const estrelas = Array.from({ length: 15 - qtdG }, (_, i) => (i % 5) + 1);
      const res = gerarSorteioAutomatico(criarTitulares(qtdG, estrelas));
      assert.equal(res.ok, true, `Deveria gerar com ${qtdG} goleiro(s)`);
      if (res.ok) {
        assert.equal(res.alocacoes.length, 15);
        const val = validarRegrasDuras(res.alocacoes);
        assert.equal(
          val.valido,
          true,
          `Violou regras duras com ${qtdG} goleiro(s): ${JSON.stringify(val.violacoes)}`,
        );
        for (const t of ["A", "B", "C"] as const) {
          const porTime: AlocacaoSorteio[] = res.alocacoes.filter(
            (a) => a.time === t,
          );
          assert.equal(porTime.length, 5);
          assert.ok(porTime.filter((a) => a.papel === "goleiro").length <= 1);
        }
        const goleirosAlocados = res.alocacoes.filter((a) => a.papel === "goleiro").length;
        assert.equal(goleirosAlocados, Math.min(3, qtdG));
      }
    }
  });

  it("1.000 sorteios automáticos gerados nunca violam as regras duras R1 a R4", () => {
    const perfis = [
      [5, 5, 5, 4, 4, 4, 3, 3, 3, 2, 2, 1],
      [5, 5, 5, 5, 4, 4, 3, 3, 2, 2, 1, 1], // 4 jogadores de 5 estrelas!
      [5, 4, 4, 4, 3, 3, 3, 3, 2, 2, 2, 1],
      [5, 5, 4, 4, 4, 3, 3, 2, 2, 2, 1, 1],
    ];

    for (let i = 0; i < 1000; i++) {
      const titulares = criarTitulares(3, perfis[i % perfis.length]);
      const res = gerarSorteioAutomatico(titulares);
      assert.equal(res.ok, true, `Falhou na iteração ${i}`);
      if (res.ok) {
        const val = validarRegrasDuras(res.alocacoes);
        assert.equal(
          val.valido,
          true,
          `Violou regras duras na iteração ${i}: ${JSON.stringify(val.violacoes)}`,
        );
      }
    }
  });

  it("valida R4 corretamente para <= 3 e > 3 jogadores de 5 estrelas", () => {
    // 2 jogadores 5★ no Time A (com apenas 2 no total) → viola R4
    const invalido: AlocacaoSorteio[] = [
      { inscricaoId: "g1", membroId: "mg1", time: "A", papel: "goleiro", estrelas: null },
      { inscricaoId: "g2", membroId: "mg2", time: "B", papel: "goleiro", estrelas: null },
      { inscricaoId: "g3", membroId: "mg3", time: "C", papel: "goleiro", estrelas: null },
      { inscricaoId: "l1", membroId: "ml1", time: "A", papel: "linha", estrelas: 5 },
      { inscricaoId: "l2", membroId: "ml2", time: "A", papel: "linha", estrelas: 5 },
      { inscricaoId: "l3", membroId: "ml3", time: "A", papel: "linha", estrelas: 3 },
      { inscricaoId: "l4", membroId: "ml4", time: "A", papel: "linha", estrelas: 2 },
      { inscricaoId: "l5", membroId: "ml5", time: "B", papel: "linha", estrelas: 4 },
      { inscricaoId: "l6", membroId: "ml6", time: "B", papel: "linha", estrelas: 3 },
      { inscricaoId: "l7", membroId: "ml7", time: "B", papel: "linha", estrelas: 3 },
      { inscricaoId: "l8", membroId: "ml8", time: "B", papel: "linha", estrelas: 2 },
      { inscricaoId: "l9", membroId: "ml9", time: "C", papel: "linha", estrelas: 4 },
      { inscricaoId: "l10", membroId: "ml10", time: "C", papel: "linha", estrelas: 3 },
      { inscricaoId: "l11", membroId: "ml11", time: "C", papel: "linha", estrelas: 3 },
      { inscricaoId: "l12", membroId: "ml12", time: "C", papel: "linha", estrelas: 2 },
    ];
    const v1 = validarRegrasDuras(invalido);
    assert.equal(v1.valido, false);
    assert.ok(v1.violacoes.some((v) => v.codigo === "R4"));

    // Com 4 jogadores 5★ distribuídos 2-1-1 → diferença máxima 1 → válido!
    const valido4Cinco = invalido.map((a) =>
      a.inscricaoId === "l5" || a.inscricaoId === "l9"
        ? { ...a, estrelas: 5 }
        : a,
    );
    const v2 = validarRegrasDuras(valido4Cinco);
    assert.equal(v2.valido, true);
  });

  it("calcula penalidades E1 a E5 corretamente", () => {
    const alocacoes: AlocacaoSorteio[] = [
      { inscricaoId: "g1", membroId: "mg1", time: "A", papel: "goleiro", estrelas: null },
      { inscricaoId: "g2", membroId: "mg2", time: "B", papel: "goleiro", estrelas: null },
      { inscricaoId: "g3", membroId: "mg3", time: "C", papel: "goleiro", estrelas: null },
      // Time A muito forte: 5 + 4 + 4 + 3 = 16 (dispara E1, E3 e E4)
      { inscricaoId: "l1", membroId: "ml1", time: "A", papel: "linha", estrelas: 5 },
      { inscricaoId: "l2", membroId: "ml2", time: "A", papel: "linha", estrelas: 4 },
      { inscricaoId: "l3", membroId: "ml3", time: "A", papel: "linha", estrelas: 4 },
      { inscricaoId: "l4", membroId: "ml4", time: "A", papel: "linha", estrelas: 3 },
      // Time B médio: 3 + 3 + 2 + 2 = 10
      { inscricaoId: "l5", membroId: "ml5", time: "B", papel: "linha", estrelas: 3 },
      { inscricaoId: "l6", membroId: "ml6", time: "B", papel: "linha", estrelas: 3 },
      { inscricaoId: "l7", membroId: "ml7", time: "B", papel: "linha", estrelas: 2 },
      { inscricaoId: "l8", membroId: "ml8", time: "B", papel: "linha", estrelas: 2 },
      // Time C fraco: 2 + 2 + 1 + 1 = 6
      { inscricaoId: "l9", membroId: "ml9", time: "C", papel: "linha", estrelas: 2 },
      { inscricaoId: "l10", membroId: "ml10", time: "C", papel: "linha", estrelas: 2 },
      { inscricaoId: "l11", membroId: "ml11", time: "C", papel: "linha", estrelas: 1 },
      { inscricaoId: "l12", membroId: "ml12", time: "C", papel: "linha", estrelas: 1 },
    ];

    const pen = calcularPenalidades(alocacoes, 75);
    assert.equal(pen.somaPorTime.A, 16);
    assert.equal(pen.somaPorTime.B, 10);
    assert.equal(pen.somaPorTime.C, 6);
    assert.ok(pen.detalhes.some((d) => d.codigo === "E1"));
    assert.ok(pen.detalhes.some((d) => d.codigo === "E3"));
    assert.ok(pen.detalhes.some((d) => d.codigo === "E4"));
    assert.ok(pen.detalhes.some((d) => d.codigo === "E5"));
  });

  it("calcula índice de repetição independente do nome do time e gera alertas amarelo/vermelho", () => {
    const anterior = [
      { membroId: "m1", time: "A" as const },
      { membroId: "m2", time: "A" as const },
      { membroId: "m3", time: "B" as const },
      { membroId: "m4", time: "B" as const },
    ];
    // Mesmo grupo, mas trocou Time A por Time C → 100% repetido
    const atual = [
      { membroId: "m1", time: "C" as const },
      { membroId: "m2", time: "C" as const },
      { membroId: "m3", time: "A" as const },
      { membroId: "m4", time: "A" as const },
    ];

    assert.equal(calcularIndiceRepeticao(atual, anterior).indicePercentual, 100);
    // Sem pares de referência → 0%
    assert.equal(calcularIndiceRepeticao(atual, []).indicePercentual, 0);

    // Alertas
    assert.equal(avaliarAlertaRepeticao(40, 20, 60).nivel, "nenhum");
    const amarelo = avaliarAlertaRepeticao(65, 30, 60);
    assert.equal(amarelo.nivel, "amarelo");
    assert.equal(amarelo.exigeJustificativa, false);

    const vermelho = avaliarAlertaRepeticao(65, 70, 60);
    assert.equal(vermelho.nivel, "vermelho");
    assert.equal(vermelho.exigeJustificativa, true);
  });

  it("respeita configuração de 1 goleiro + 5 na linha (6 por time / 18 titulares)", () => {
    const config = extrairConfigSorteio({ jogadores_linha_por_time: 5 });
    assert.equal(config.jogadoresLinhaPorTime, 5);

    // 15 titulares deve falhar quando o grupo exige 18
    const insuf = gerarSorteioAutomatico(
      criarTitulares(3, [5, 5, 5, 4, 4, 4, 3, 3, 3, 2, 2, 1]),
      [],
      config,
    );
    assert.equal(insuf.ok, false);
    if (!insuf.ok) {
      assert.equal(insuf.codigo, "titulares_insuficientes");
    }

    // 18 titulares (3 goleiros + 15 de linha) gera 3 times de 6 jogadores
    const titulares18 = criarTitulares(
      3,
      [5, 5, 5, 4, 4, 4, 3, 3, 3, 3, 2, 2, 2, 1, 1],
    );
    const res = gerarSorteioAutomatico(titulares18, [], config);
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.alocacoes.length, 18);
      const val = validarRegrasDuras(res.alocacoes, { jogadoresPorTime: 6 });
      assert.equal(val.valido, true);
      for (const letra of ["A", "B", "C"] as const) {
        assert.equal(
          res.alocacoes.filter((a) => a.time === letra).length,
          6,
        );
      }
    }
  });

  it("bloqueia sorteio quando convidado de linha ainda não tem estrelas definidas", () => {
    const titulares = criarTitulares(
      3,
      [5, 5, 5, 4, 4, 4, 3, 3, 3, 2, 2, 1],
    );
    titulares[titulares.length - 1] = {
      ...titulares[titulares.length - 1],
      ehConvidado: true,
      estrelas: null,
    };

    const bloqueado = gerarSorteioAutomatico(titulares, [], CONFIG_SORTEIO_PADRAO);
    assert.equal(bloqueado.ok, false);
    if (!bloqueado.ok) {
      assert.equal(bloqueado.codigo, "estrelas_ausentes");
    }

    // Após ADM ou Fiscal definir estrelas do convidado, libera o sorteio
    titulares[titulares.length - 1].estrelas = 3;
    const liberado = gerarSorteioAutomatico(titulares, [], CONFIG_SORTEIO_PADRAO);
    assert.equal(liberado.ok, true);
  });

  it("compensa 5★ e 4★ com 1★/2★ em vez de empilhar 5,4,3,2 e mantém diferença mínima de soma", () => {
    const casos: Array<{ perfil: number[]; maxDiff: number; maxPen: number }> = [
      { perfil: [5, 4, 4, 4, 3, 3, 3, 3, 2, 2, 1, 1], maxDiff: 1, maxPen: 12 },
      { perfil: [5, 4, 4, 3, 3, 3, 2, 2, 2, 1, 1, 1], maxDiff: 1, maxPen: 0 },
      { perfil: [5, 5, 4, 4, 3, 3, 2, 2, 2, 1, 1, 1], maxDiff: 2, maxPen: 0 },
      { perfil: [5, 5, 5, 4, 4, 3, 3, 2, 2, 1, 1, 1], maxDiff: 2, maxPen: 0 },
    ];

    for (const { perfil, maxDiff, maxPen } of casos) {
      const titulares = criarTitulares(3, perfil);
      for (let rodada = 0; rodada < 20; rodada++) {
        const res = gerarSorteioAutomatico(titulares, [], CONFIG_SORTEIO_PADRAO);
        assert.equal(res.ok, true);
        if (!res.ok) continue;

        const pen = calcularPenalidades(res.alocacoes);
        assert.ok(
          pen.total <= maxPen,
          `Penalidade esperada <= ${maxPen}, obteve ${pen.total}: ${JSON.stringify(pen.detalhes)}`,
        );
        assert.ok(
          pen.diferencaSoma <= maxDiff,
          `Diferença de soma esperada <= ${maxDiff}, obteve ${pen.diferencaSoma}: ${JSON.stringify(pen.niveisPorTime)}`,
        );

        for (const t of ["A", "B", "C"] as const) {
          const niveis = pen.niveisPorTime[t];
          assert.notDeepEqual(
            niveis,
            [5, 4, 3, 2],
            `Não deve montar time [5,4,3,2] quando existem jogadores 1★: ${JSON.stringify(pen.niveisPorTime)}`,
          );
          const qtd5 = niveis.filter((n) => n === 5).length;
          assert.ok(qtd5 <= 1, `Time ${t} recebeu ${qtd5} jogadores 5★`);
        }
      }
    }
  });

  it("controla cota de 2 + 2 sorteios automáticos antes de exigir montagem manual", () => {
    const c0 = calcularCotaSorteiosAutomaticos(0, false);
    assert.equal(c0.podeSortearAutomatico, true);
    assert.equal(c0.limiteAtual, 2);

    const c2Bloqueado = calcularCotaSorteiosAutomaticos(2, false);
    assert.equal(c2Bloqueado.podeSortearAutomatico, false);
    assert.equal(c2Bloqueado.atingiuLimiteInicial, true);
    assert.equal(c2Bloqueado.atingiuLimiteMaximo, false);

    // Após optar por +2 sorteios automáticos
    const c2Liberado = calcularCotaSorteiosAutomaticos(2, true);
    assert.equal(c2Liberado.podeSortearAutomatico, true);
    assert.equal(c2Liberado.limiteAtual, 4);
    assert.equal(c2Liberado.restantes, 2);

    const c4Bloqueado = calcularCotaSorteiosAutomaticos(4, true);
    assert.equal(c4Bloqueado.podeSortearAutomatico, false);
    assert.equal(c4Bloqueado.atingiuLimiteMaximo, true);
    assert.equal(c4Bloqueado.restantes, 0);
  });

  it("permite antecipar sorteio entre 16:00 e 16:30 quando lista está completa, paga e sem suplentes", () => {
    const prazo16 = new Date("2026-12-07T19:00:00Z"); // 16:00 BRT
    const sorteio1630 = new Date("2026-12-07T19:30:00Z"); // 16:30 BRT

    // 15:50 -> antes das 16:00 bloqueia sempre
    const antes16 = podeIniciarSorteioAutomatico({
      agora: new Date("2026-12-07T18:50:00Z"),
      dataHoraPrazoPagamento: prazo16,
      dataHoraSorteio: sorteio1630,
      titularesAtivos: 15,
      vagasTitulares: 15,
      titularesIrregulares: 0,
      suplentesElegiveis: 0,
    });
    assert.equal(antes16.liberado, false);
    assert.equal(antes16.motivoBloqueio, "antes_prazo_pagamento");

    // 16:05 -> lista completa, todos pagos, 0 suplentes -> libera antecipado!
    const antecipado = podeIniciarSorteioAutomatico({
      agora: new Date("2026-12-07T19:05:00Z"),
      dataHoraPrazoPagamento: prazo16,
      dataHoraSorteio: sorteio1630,
      titularesAtivos: 15,
      vagasTitulares: 15,
      titularesIrregulares: 0,
      suplentesElegiveis: 0,
    });
    assert.equal(antecipado.liberado, true);
    assert.equal(antecipado.antecipado, true);

    // 16:05 -> com suplente na fila -> aguarda 16:30
    const comSuplente = podeIniciarSorteioAutomatico({
      agora: new Date("2026-12-07T19:05:00Z"),
      dataHoraPrazoPagamento: prazo16,
      dataHoraSorteio: sorteio1630,
      titularesAtivos: 15,
      vagasTitulares: 15,
      titularesIrregulares: 0,
      suplentesElegiveis: 1,
    });
    assert.equal(comSuplente.liberado, false);
    assert.equal(comSuplente.motivoBloqueio, "suplentes_na_fila");

    // 16:05 -> com pagamento pendente -> aguarda regularizar ou 16:30
    const comPendencia = podeIniciarSorteioAutomatico({
      agora: new Date("2026-12-07T19:05:00Z"),
      dataHoraPrazoPagamento: prazo16,
      dataHoraSorteio: sorteio1630,
      titularesAtivos: 15,
      vagasTitulares: 15,
      titularesIrregulares: 2,
      suplentesElegiveis: 0,
    });
    assert.equal(comPendencia.liberado, false);
    assert.equal(comPendencia.motivoBloqueio, "pagamento_pendente");

    // 16:30 -> horário padrão libera sempre
    const horarioPadrao = podeIniciarSorteioAutomatico({
      agora: new Date("2026-12-07T19:30:00Z"),
      dataHoraPrazoPagamento: prazo16,
      dataHoraSorteio: sorteio1630,
      titularesAtivos: 15,
      vagasTitulares: 15,
      titularesIrregulares: 0,
      suplentesElegiveis: 2,
    });
    assert.equal(horarioPadrao.liberado, true);
    assert.equal(horarioPadrao.antecipado, false);

    // Sem Pix (pago na hora) e lista completa/regular -> libera mesmo antes das 16:00
    const semPixAntes16 = podeIniciarSorteioAutomatico({
      agora: new Date("2026-12-07T18:50:00Z"),
      aceitaPix: false,
      dataHoraPrazoPagamento: prazo16,
      dataHoraSorteio: sorteio1630,
      titularesAtivos: 15,
      vagasTitulares: 15,
      titularesIrregulares: 0,
      suplentesElegiveis: 0,
    });
    assert.equal(semPixAntes16.liberado, true);
    assert.equal(semPixAntes16.antecipado, true);
  });

  it("valida schema de troca 1x1 direta entre jogadores de times diferentes", () => {
    const idA = "11111111-1111-4111-8111-111111111111";
    const idB = "22222222-2222-4222-8222-222222222222";

    const okTroca = alocacaoPatchSchema.safeParse({
      acao: "trocar",
      inscricaoIdA: idA,
      inscricaoIdB: idB,
    });
    assert.equal(okTroca.success, true);

    const mesmaPessoa = alocacaoPatchSchema.safeParse({
      acao: "trocar",
      inscricaoIdA: idA,
      inscricaoIdB: idA,
    });
    assert.equal(mesmaPessoa.success, false);
  });

  it("gera sorteio válido e equilibrado para 2 times (A, B) e 4 times (A, B, C, D)", () => {
    const titulares2Times = criarTitulares(2, [5, 4, 4, 3, 3, 2, 2, 1]);
    const res2 = gerarSorteioAutomatico(titulares2Times, [], {
      ...CONFIG_SORTEIO_PADRAO,
      quantidadeTimes: 2,
    });
    assert.equal(res2.ok, true);
    if (res2.ok) {
      const val2 = validarRegrasDuras(res2.alocacoes, {
        jogadoresPorTime: 5,
        quantidadeTimes: 2,
      });
      assert.equal(val2.valido, true);
      assert.equal(res2.alocacoes.filter((a) => a.time === "A").length, 5);
      assert.equal(res2.alocacoes.filter((a) => a.time === "B").length, 5);
      assert.equal(res2.alocacoes.filter((a) => a.time === "C" || a.time === "D").length, 0);
    }

    const titulares4Times = criarTitulares(
      4,
      [5, 5, 4, 4, 4, 4, 3, 3, 3, 3, 2, 2, 2, 2, 1, 1],
    );
    const res4 = gerarSorteioAutomatico(titulares4Times, [], {
      ...CONFIG_SORTEIO_PADRAO,
      quantidadeTimes: 4,
    });
    assert.equal(res4.ok, true);
    if (res4.ok) {
      const val4 = validarRegrasDuras(res4.alocacoes, {
        jogadoresPorTime: 5,
        quantidadeTimes: 4,
      });
      assert.equal(val4.valido, true);
      for (const t of ["A", "B", "C", "D"] as const) {
        assert.equal(res4.alocacoes.filter((a) => a.time === t).length, 5);
      }
    }
  });

  it("gera sorteio automático equilibrado com lista incompleta (18/20 em 4 times = 5, 5, 4, 4)", () => {
    const titulares18 = criarTitulares(
      2,
      [5, 5, 4, 4, 4, 4, 3, 3, 3, 3, 2, 2, 2, 2, 1, 1],
    ); // 2 goleiros + 16 linha = 18
    const res = gerarSorteioAutomatico(
      titulares18,
      [],
      { ...CONFIG_SORTEIO_PADRAO, quantidadeTimes: 4 },
      { permitirIncompleto: true },
    );
    assert.equal(res.ok, true);
    if (res.ok) {
      const val = validarRegrasDuras(res.alocacoes, {
        jogadoresPorTime: 5,
        quantidadeTimes: 4,
        permitirIncompleto: true,
      });
      assert.equal(val.valido, true);
      const tamanhos = (["A", "B", "C", "D"] as const)
        .map((t) => res.alocacoes.filter((a) => a.time === t).length)
        .sort((x, y) => y - x);
      assert.deepEqual(tamanhos, [5, 5, 4, 4]);
    }
  });

  it("detecta elegibilidade para modo 2 goleiros fixos (ex.: 14 atletas = 2 gol + 12 linha)", () => {
    const lista14 = criarTitulares(2, [5, 5, 4, 4, 3, 3, 3, 2, 2, 2, 1, 1]);
    const sug14 = avaliarSugestaoGoleirosFixos(lista14, CONFIG_SORTEIO_PADRAO);
    assert.equal(sug14.elegivel, true);
    assert.equal(sug14.listaCompletaParaFixos, true);
    assert.equal(sug14.totalTitularesNecessario, 14);

    const lista12 = criarTitulares(2, [5, 4, 4, 3, 3, 3, 2, 2, 1, 1]);
    const sug12 = avaliarSugestaoGoleirosFixos(lista12, CONFIG_SORTEIO_PADRAO);
    assert.equal(sug12.elegivel, true);
    assert.equal(sug12.listaCompletaParaFixos, false);

    const lista1Gol = criarTitulares(1, [5, 4, 4, 3, 3, 3, 2, 2, 2, 1, 1, 1]);
    const sug1Gol = avaliarSugestaoGoleirosFixos(lista1Gol, CONFIG_SORTEIO_PADRAO);
    assert.equal(sug1Gol.elegivel, false);

    const sug2Times = avaliarSugestaoGoleirosFixos(lista14, {
      ...CONFIG_SORTEIO_PADRAO,
      quantidadeTimes: 2,
    });
    assert.equal(sug2Times.elegivel, false);
  });

  it("sorteia apenas linha em 3x4 quando goleirosFixos=true e valida regras duras", () => {
    const lista14 = criarTitulares(2, [5, 5, 4, 4, 4, 3, 3, 3, 2, 2, 1, 1]);
    const res = gerarSorteioAutomatico(lista14, [], CONFIG_SORTEIO_PADRAO, {
      goleirosFixos: true,
    });
    assert.equal(res.ok, true);
    if (res.ok) {
      const alocacoes: AlocacaoSorteio[] = res.alocacoes;
      const fixos = alocacoes.filter((a) => a.time === "FIXO");
      assert.equal(fixos.length, 2);
      assert.ok(fixos.every((g) => g.papel === "goleiro"));

      for (const t of ["A", "B", "C"] as const) {
        const jogs = alocacoes.filter((a) => a.time === t);
        assert.equal(jogs.length, 4);
        assert.ok(jogs.every((j) => j.papel === "linha"));
      }

      const val = validarRegrasDuras(alocacoes, {
        jogadoresPorTime: 5,
        jogadoresLinhaPorTime: 4,
        quantidadeTimes: 3,
        goleirosFixos: true,
      });
      assert.equal(val.valido, true);
    }

    const erroMenosGoleiros = validarRegrasDuras(
      [
        {
          inscricaoId: "g-1",
          membroId: "mg-1",
          time: "FIXO",
          papel: "goleiro",
          estrelas: null,
        },
      ],
      {
        jogadoresPorTime: 5,
        jogadoresLinhaPorTime: 4,
        quantidadeTimes: 3,
        goleirosFixos: true,
        permitirIncompleto: true,
      },
    );
    assert.equal(erroMenosGoleiros.valido, false);
  });
});
