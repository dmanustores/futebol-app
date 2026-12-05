import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calcularPrazoPagamentoPromocao,
  decidirTipoInscricao,
  ordenarFilaSuplentes,
  podeJogadorCancelar,
  podePromoverSuplente,
  processarRemocoesEPromocoes,
  type InscricaoDominio,
} from "../../src/domain/inscricao.ts";

const PRAZO_1600 = new Date("2026-12-07T19:00:00.000Z"); // 16:00 em America/Sao_Paulo (-03:00)
const LIMITE_1620 = new Date("2026-12-07T19:20:00.000Z"); // 16:20 em America/Sao_Paulo (-03:00)

function criarInscricao(
  parcial: Partial<InscricaoDominio> & { id: string; ordem: number },
): InscricaoDominio {
  return {
    membro_id: `m-${parcial.id}`,
    tipo: "titular",
    situacao: "ativa",
    forma_pagamento: "pix",
    status_pagamento: "pago",
    prazo_pagamento: PRAZO_1600.toISOString(),
    promovido_em: null,
    com_advertencia: false,
    ...parcial,
  };
}

describe("Regras de cancelamento e promoção de suplentes (PRD seção 21)", () => {
  it("promoção de suplente antes das 16:00 mantém prazo até as 16:00", () => {
    const agora1500 = new Date("2026-12-07T18:00:00.000Z"); // 15:00 BRT
    const prazo = calcularPrazoPagamentoPromocao(agora1500, PRAZO_1600, 10);
    assert.equal(prazo.toISOString(), PRAZO_1600.toISOString());
  });

  it("promoção de suplente a partir das 16:00 concede prazo de 10 minutos", () => {
    const agora1600 = new Date("2026-12-07T19:00:00.000Z"); // 16:00 BRT
    const prazo = calcularPrazoPagamentoPromocao(agora1600, PRAZO_1600, 10);
    assert.equal(prazo.toISOString(), "2026-12-07T19:10:00.000Z"); // 16:10 BRT
  });

  it("ciclo completo de promoções às 16:00, 16:10, 16:20 e bloqueio após 16:20", () => {
    // 14 titulares pagos + 1 titular Pix pendente + 4 suplentes Pix pendente
    const iniciais: InscricaoDominio[] = [
      ...Array.from({ length: 14 }, (_, i) =>
        criarInscricao({ id: `t${i + 1}`, ordem: i + 1, status_pagamento: "pago" }),
      ),
      criarInscricao({
        id: "t15-pendente",
        ordem: 15,
        status_pagamento: "pendente",
      }),
      criarInscricao({
        id: "s1",
        tipo: "suplente",
        ordem: 1,
        status_pagamento: "pendente",
        prazo_pagamento: null,
      }),
      criarInscricao({
        id: "s2",
        tipo: "suplente",
        ordem: 2,
        status_pagamento: "pendente",
        prazo_pagamento: null,
      }),
      criarInscricao({
        id: "s3",
        tipo: "suplente",
        ordem: 3,
        status_pagamento: "pendente",
        prazo_pagamento: null,
      }),
      criarInscricao({
        id: "s4",
        tipo: "suplente",
        ordem: 4,
        status_pagamento: "pendente",
        prazo_pagamento: null,
      }),
    ];

    // 16:00: t15-pendente vai para o último lugar dos suplentes (sem advertência) e promove s1 com prazo 16:10
    const r1600 = processarRemocoesEPromocoes(iniciais, {
      agora: new Date("2026-12-07T19:00:00.000Z"),
      prazoPagamentoPadrao: PRAZO_1600,
      limitePromocao: LIMITE_1620,
    });
    assert.deepEqual(r1600.removidosNaoPagosIds, ["t15-pendente"]);
    assert.equal(r1600.rebaixadosNaoPagos.length, 1);
    assert.equal(r1600.rebaixadosNaoPagos[0].inscricaoId, "t15-pendente");
    const t15Apos = r1600.inscricoes.find((i) => i.id === "t15-pendente");
    assert.equal(t15Apos?.situacao, "ativa");
    assert.equal(t15Apos?.tipo, "suplente");
    assert.equal(t15Apos?.com_advertencia, false);
    assert.equal(t15Apos?.ordem, 5);
    assert.equal(r1600.promovidos.length, 1);
    assert.equal(r1600.promovidos[0].inscricaoId, "s1");
    assert.equal(
      r1600.promovidos[0].novoPrazoPagamento,
      "2026-12-07T19:10:00.000Z",
    );

    // 16:10: s1 não pagou → removido e promove s2 com prazo 16:20
    const r1610 = processarRemocoesEPromocoes(r1600.inscricoes, {
      agora: new Date("2026-12-07T19:10:00.000Z"),
      prazoPagamentoPadrao: PRAZO_1600,
      limitePromocao: LIMITE_1620,
    });
    assert.deepEqual(r1610.removidosNaoPagosIds, ["s1"]);
    assert.equal(r1610.promovidos.length, 1);
    assert.equal(r1610.promovidos[0].inscricaoId, "s2");
    assert.equal(
      r1610.promovidos[0].novoPrazoPagamento,
      "2026-12-07T19:20:00.000Z",
    );

    // 16:20: s2 não pagou → removido e promove s3 (última promoção possível) com prazo 16:30
    const r1620 = processarRemocoesEPromocoes(r1610.inscricoes, {
      agora: new Date("2026-12-07T19:20:00.000Z"),
      prazoPagamentoPadrao: PRAZO_1600,
      limitePromocao: LIMITE_1620,
    });
    assert.deepEqual(r1620.removidosNaoPagosIds, ["s2"]);
    assert.equal(r1620.promovidos.length, 1);
    assert.equal(r1620.promovidos[0].inscricaoId, "s3");
    assert.equal(
      r1620.promovidos[0].novoPrazoPagamento,
      "2026-12-07T19:30:00.000Z",
    );

    // 16:30: s3 não pagou → removido, mas após 16:20 NÃO promove s4 automaticamente
    const r1630 = processarRemocoesEPromocoes(r1620.inscricoes, {
      agora: new Date("2026-12-07T19:30:00.000Z"),
      prazoPagamentoPadrao: PRAZO_1600,
      limitePromocao: LIMITE_1620,
    });
    assert.deepEqual(r1630.removidosNaoPagosIds, ["s3"]);
    assert.equal(r1630.promovidos.length, 0);
    assert.equal(
      podePromoverSuplente(new Date("2026-12-07T19:21:00.000Z"), LIMITE_1620),
      false,
    );
  });

  it("suplente com pagamento no local fica confirmado imediatamente ao ser promovido", () => {
    const iniciais: InscricaoDominio[] = [
      ...Array.from({ length: 14 }, (_, i) =>
        criarInscricao({ id: `t${i + 1}`, ordem: i + 1, status_pagamento: "pago" }),
      ),
      criarInscricao({
        id: "t15-pendente",
        ordem: 15,
        status_pagamento: "pendente",
      }),
      criarInscricao({
        id: "s-local",
        tipo: "suplente",
        ordem: 1,
        forma_pagamento: "dinheiro",
        status_pagamento: "local",
        prazo_pagamento: null,
      }),
    ];

    const r1600 = processarRemocoesEPromocoes(iniciais, {
      agora: new Date("2026-12-07T19:00:00.000Z"),
      prazoPagamentoPadrao: PRAZO_1600,
      limitePromocao: LIMITE_1620,
    });
    assert.equal(r1600.promovidos.length, 1);
    assert.equal(r1600.promovidos[0].jaConfirmadoNoLocal, true);
    assert.equal(r1600.promovidos[0].novoPrazoPagamento, null);

    // 16:15: não deve ser removido porque está confirmado no local
    const r1615 = processarRemocoesEPromocoes(r1600.inscricoes, {
      agora: new Date("2026-12-07T19:15:00.000Z"),
      prazoPagamentoPadrao: PRAZO_1600,
      limitePromocao: LIMITE_1620,
    });
    assert.equal(r1615.removidosNaoPagosIds.length, 0);
  });

  it("advertido entra sempre como suplente e vai para o fim da fila atrás dos sem advertência", () => {
    // Mesmo com apenas 3 titulares, advertido entra como suplente
    const decisao = decidirTipoInscricao({
      titularesAtivos: 3,
      totalAtivos: 3,
      comAdvertencia: true,
    });
    assert.deepEqual(decisao, { ok: true, tipo: "suplente" });

    // Na fila de suplentes, o advertido que se inscreveu primeiro (ordem 1) fica atrás dos demais (ordem 2 e 3)
    const fila = ordenarFilaSuplentes([
      { id: "adv-1", ordem: 1, com_advertencia: true },
      { id: "normal-2", ordem: 2, com_advertencia: false },
      { id: "normal-3", ordem: 3, com_advertencia: false },
      { id: "adv-4", ordem: 4, com_advertencia: true },
    ]);
    assert.deepEqual(
      fila.map((x) => x.id),
      ["normal-2", "normal-3", "adv-1", "adv-4"],
    );
  });

  it("jogador pode cancelar até 16:00 e é bloqueado a partir das 16:00", () => {
    assert.equal(
      podeJogadorCancelar(new Date("2026-12-07T18:59:59.000Z"), PRAZO_1600),
      true,
    );
    assert.equal(
      podeJogadorCancelar(new Date("2026-12-07T19:00:00.000Z"), PRAZO_1600),
      false,
    );
  });

  it("não pagamento move titular para o último lugar dos suplentes sem advertência e não o repromove automaticamente", () => {
    const iniciais: InscricaoDominio[] = [
      criarInscricao({ id: "t1", ordem: 1, status_pagamento: "pago" }),
      criarInscricao({
        id: "t2-nao-pagou",
        ordem: 2,
        status_pagamento: "pendente",
      }),
      criarInscricao({
        id: "s-adv",
        tipo: "suplente",
        ordem: 1,
        status_pagamento: "pendente",
        prazo_pagamento: null,
        com_advertencia: true,
      }),
    ];

    const r1600 = processarRemocoesEPromocoes(iniciais, {
      agora: new Date("2026-12-07T19:00:00.000Z"),
      prazoPagamentoPadrao: PRAZO_1600,
      limitePromocao: LIMITE_1620,
    });

    assert.deepEqual(r1600.removidosNaoPagosIds, ["t2-nao-pagou"]);
    const movido = r1600.inscricoes.find((i) => i.id === "t2-nao-pagou");
    assert.equal(movido?.situacao, "ativa");
    assert.equal(movido?.tipo, "suplente");
    assert.equal(movido?.com_advertencia, false);

    // s-adv sobe para titular, e t2-nao-pagou não volta a ser promovido mesmo com menos de 15 titulares
    assert.equal(r1600.promovidos.length, 1);
    assert.equal(r1600.promovidos[0].inscricaoId, "s-adv");

    // Na rodada seguinte (16:05), t2-nao-pagou continua na lista de suplentes sem ser repromovido
    const r1605 = processarRemocoesEPromocoes(r1600.inscricoes, {
      agora: new Date("2026-12-07T19:05:00.000Z"),
      prazoPagamentoPadrao: PRAZO_1600,
      limitePromocao: LIMITE_1620,
    });
    assert.equal(r1605.promovidos.length, 0);

    // Na ordenação da fila de suplentes, quem foi rebaixado por não pagamento fica em último lugar
    const fila = ordenarFilaSuplentes([
      {
        id: "rebaixado",
        ordem: 1,
        com_advertencia: false,
        prazo_pagamento: PRAZO_1600.toISOString(),
        status_pagamento: "pendente",
      },
      {
        id: "adv",
        ordem: 2,
        com_advertencia: true,
        prazo_pagamento: null,
        status_pagamento: "pendente",
      },
      {
        id: "normal",
        ordem: 3,
        com_advertencia: false,
        prazo_pagamento: null,
        status_pagamento: "pendente",
      },
    ]);
    assert.deepEqual(
      fila.map((x) => x.id),
      ["normal", "adv", "rebaixado"],
    );
  });

  it("convidado fica atrás dos membros na fila de suplentes e só sobe para titular a partir das 16:00 com prazo Pix", () => {
    const fila = ordenarFilaSuplentes([
      {
        id: "convidado-1",
        ordem: 1,
        com_advertencia: false,
        eh_convidado: true,
        prazo_pagamento: null,
        status_pagamento: "pendente",
      },
      {
        id: "membro-adv",
        ordem: 2,
        com_advertencia: true,
        eh_convidado: false,
        prazo_pagamento: null,
        status_pagamento: "pendente",
      },
      {
        id: "membro-normal",
        ordem: 3,
        com_advertencia: false,
        eh_convidado: false,
        prazo_pagamento: null,
        status_pagamento: "pendente",
      },
      {
        id: "rebaixado",
        ordem: 4,
        com_advertencia: false,
        eh_convidado: false,
        prazo_pagamento: PRAZO_1600.toISOString(),
        status_pagamento: "pendente",
      },
    ]);
    assert.deepEqual(
      fila.map((x) => x.id),
      ["membro-normal", "membro-adv", "convidado-1", "rebaixado"],
    );

    // Antes das 16:00 (15:00): mesmo com < 15 titulares, convidado permanece na fila de suplentes
    const iniciais: InscricaoDominio[] = [
      criarInscricao({ id: "t1", ordem: 1, status_pagamento: "pago" }),
      criarInscricao({
        id: "conv-1",
        membro_id: null,
        eh_convidado: true,
        tipo: "suplente",
        ordem: 1,
        forma_pagamento: "pix",
        status_pagamento: "pendente",
        prazo_pagamento: null,
      }),
    ];

    const r1500 = processarRemocoesEPromocoes(iniciais, {
      agora: new Date("2026-12-07T18:00:00.000Z"),
      prazoPagamentoPadrao: PRAZO_1600,
      limitePromocao: LIMITE_1620,
    });
    assert.equal(r1500.promovidos.length, 0);

    // Às 16:00: com vaga disponível, convidado sobe para titular com prazo de 10 min para Pix
    const r1600 = processarRemocoesEPromocoes(r1500.inscricoes, {
      agora: new Date("2026-12-07T19:00:00.000Z"),
      prazoPagamentoPadrao: PRAZO_1600,
      limitePromocao: LIMITE_1620,
    });
    assert.equal(r1600.promovidos.length, 1);
    assert.equal(r1600.promovidos[0].inscricaoId, "conv-1");
    assert.equal(r1600.promovidos[0].jaConfirmadoNoLocal, false);
    assert.equal(
      r1600.promovidos[0].novoPrazoPagamento,
      "2026-12-07T19:10:00.000Z",
    );
  });

  it("suplente só sobe antes das 16:00 com aval de ADM/Fiscal (promoverSuplenteAntesPrazo)", () => {
    const iniciais: InscricaoDominio[] = [
      criarInscricao({ id: "t1", ordem: 1, status_pagamento: "pago" }),
      criarInscricao({
        id: "sup-membro",
        tipo: "suplente",
        ordem: 1,
        status_pagamento: "pendente",
        prazo_pagamento: null,
      }),
    ];

    // Sem aval (padrão false): às 15:00 não promove o suplente, deixando vaga para membros
    const rSemAval = processarRemocoesEPromocoes(iniciais, {
      agora: new Date("2026-12-07T18:00:00.000Z"),
      prazoPagamentoPadrao: PRAZO_1600,
      limitePromocao: LIMITE_1620,
      promoverSuplenteAntesPrazo: false,
    });
    assert.equal(rSemAval.promovidos.length, 0);

    // Com aval do ADM/Fiscal (true): às 15:00 promove o membro suplente
    const rComAval = processarRemocoesEPromocoes(iniciais, {
      agora: new Date("2026-12-07T18:00:00.000Z"),
      prazoPagamentoPadrao: PRAZO_1600,
      limitePromocao: LIMITE_1620,
      promoverSuplenteAntesPrazo: true,
    });
    assert.equal(rComAval.promovidos.length, 1);
    assert.equal(rComAval.promovidos[0].inscricaoId, "sup-membro");
  });
});
