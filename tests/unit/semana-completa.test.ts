import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { calcularRodadaAtual } from "../../src/domain/cronograma.ts";
import {
  decidirTipoInscricao,
  podeJogadorCancelar,
  processarRemocoesEPromocoes,
  type InscricaoDominio,
} from "../../src/domain/inscricao.ts";
import {
  comprovanteDeveSerLimpo,
  podeTrocarFormaPagamento,
} from "../../src/domain/pagamento.ts";
import {
  dentroPrazoPresenca,
  faltaGeraAdvertenciaAutomatica,
} from "../../src/domain/presenca.ts";
import { gerarSorteioAutomatico } from "../../src/domain/sorteio/gerar.ts";
import { validarRegrasDuras } from "../../src/domain/sorteio/validar.ts";

describe("Fluxo completo da semana (sexta a quinta — PRD seção 21)", () => {
  it("percorre abertura na sexta, inscrições, cancelamento às 15:00, remoção às 16:00, sorteio às 16:30, presença até quarta e limpeza na quinta", () => {
    const fuso = "America/Sao_Paulo";
    const configPadrao = {
      dia_jogo: 1,
      hora_jogo: "19:00",
      dia_abertura: 5,
      hora_abertura: "11:00",
      hora_prazo_pagamento: "16:00",
      hora_limite_promocao: "16:20",
      valor: 13,
    };

    // 1. Sexta 04/12/2026 às 10:59 BRT (13:59 UTC): ainda fechada
    const sexta1059 = new Date("2026-12-04T13:59:00.000Z");
    const rodadaAntes = calcularRodadaAtual(sexta1059, configPadrao, fuso);
    assert.equal(rodadaAntes.deveEstarAberto, false);

    // 2. Sexta 04/12/2026 às 11:00 BRT (14:00 UTC): abre automaticamente
    const sexta1100 = new Date("2026-12-04T14:00:00.000Z");
    const rodada = calcularRodadaAtual(sexta1100, configPadrao, fuso);
    assert.equal(rodada.deveEstarAberto, true);
    // Jogo será segunda 07/12/2026 às 19:00 BRT (22:00 UTC)
    assert.equal(rodada.dataHoraJogo.toISOString(), "2026-12-07T22:00:00.000Z");

    // 3. 20 inscrições entram (15 titulares + 5 suplentes) e a 21ª é recusada
    const inscricoes: InscricaoDominio[] = [];
    for (let i = 1; i <= 21; i++) {
      const titularesAtivos = inscricoes.filter(
        (x) => x.situacao === "ativa" && x.tipo === "titular",
      ).length;
      const dec = decidirTipoInscricao({
        titularesAtivos,
        totalAtivos: inscricoes.length,
        comAdvertencia: false,
      });
      if (i <= 20) {
        assert.equal(dec.ok, true);
        if (dec.ok) {
          inscricoes.push({
            id: `i-${i}`,
            membro_id: `m-${i}`,
            tipo: dec.tipo,
            ordem: dec.tipo === "titular" ? i : i - 15,
            situacao: "ativa",
            forma_pagamento: i === 15 ? "pix" : i === 16 ? "dinheiro" : "pix",
            status_pagamento:
              i === 15 ? "pendente" : i === 16 ? "local" : "pago",
            prazo_pagamento:
              dec.tipo === "titular"
                ? rodada.dataHoraPrazoPagamento.toISOString()
                : null,
            promovido_em: null,
            com_advertencia: false,
          });
        }
      } else {
        assert.deepEqual(dec, { ok: false, erro: "lista_lotada" });
      }
    }

    // 4. Segunda 07/12 às 15:00 BRT: titular #14 cancela → com aval do grupo (promoverSuplenteAntesPrazo), suplente #1 (i-16, dinheiro no local) sobe confirmado
    const seg1500 = new Date("2026-12-07T18:00:00.000Z");
    assert.equal(
      podeJogadorCancelar(seg1500, rodada.dataHoraPrazoPagamento),
      true,
    );
    inscricoes[13].situacao = "cancelada";
    const apos1500 = processarRemocoesEPromocoes(inscricoes, {
      agora: seg1500,
      prazoPagamentoPadrao: rodada.dataHoraPrazoPagamento,
      limitePromocao: rodada.dataHoraLimitePromocao,
      promoverSuplenteAntesPrazo: true,
    });
    assert.equal(apos1500.promovidos.length, 1);
    assert.equal(apos1500.promovidos[0].inscricaoId, "i-16");
    assert.equal(apos1500.promovidos[0].jaConfirmadoNoLocal, true);

    // 5. Segunda 07/12 às 16:00 BRT: titular #15 (Pix pendente) é removido e suplente #2 (i-17) sobe
    const seg1600 = new Date("2026-12-07T19:00:00.000Z");
    assert.equal(
      podeJogadorCancelar(seg1600, rodada.dataHoraPrazoPagamento),
      false,
    );
    const apos1600 = processarRemocoesEPromocoes(apos1500.inscricoes, {
      agora: seg1600,
      prazoPagamentoPadrao: rodada.dataHoraPrazoPagamento,
      limitePromocao: rodada.dataHoraLimitePromocao,
    });
    assert.deepEqual(apos1600.removidosNaoPagosIds, ["i-15"]);
    assert.equal(apos1600.promovidos[0].inscricaoId, "i-17");

    // 6. Segunda 16:30 BRT: sorteio automático só libera às 16:30 e respeita R1..R4
    const seg1629 = new Date("2026-12-07T19:29:00.000Z");
    const seg1630 = new Date("2026-12-07T19:30:00.000Z");
    assert.equal(
      calcularRodadaAtual(seg1629, configPadrao, fuso).sorteioAutomaticoLiberado,
      false,
    );
    assert.equal(
      calcularRodadaAtual(seg1630, configPadrao, fuso).sorteioAutomaticoLiberado,
      true,
    );

    // Horário customizado nas configurações do grupo (ex.: 17:00)
    assert.equal(
      calcularRodadaAtual(seg1630, { ...configPadrao, hora_sorteio: "17:00" }, fuso)
        .sorteioAutomaticoLiberado,
      false,
    );
    assert.equal(
      calcularRodadaAtual(
        new Date("2026-12-07T20:00:00.000Z"),
        { ...configPadrao, hora_sorteio: "17:00" },
        fuso,
      ).sorteioAutomaticoLiberado,
      true,
    );

    // Sem hora_limite_promocao explícita, suplentes concorrem até o horário do sorteio (16:30)
    const configSemLimiteExpl = {
      dia_jogo: 1,
      hora_jogo: "19:00",
      dia_abertura: 5,
      hora_abertura: "11:00",
      hora_prazo_pagamento: "16:00",
    };
    const seg1625 = new Date("2026-12-07T19:25:00.000Z");
    const rodadaPadrao1630 = calcularRodadaAtual(seg1625, configSemLimiteExpl, fuso);
    assert.equal(
      rodadaPadrao1630.dataHoraLimitePromocao.toISOString(),
      rodadaPadrao1630.dataHoraSorteio.toISOString(),
    );

    const titularesFinais = apos1600.inscricoes
      .filter((x) => x.situacao === "ativa" && x.tipo === "titular")
      .map((x, idx) => ({
        inscricaoId: x.id,
        membroId: x.membro_id ?? `convidado:${x.id}`,
        apelido: `Jog ${idx + 1}`,
        posicao: idx < 3 ? ("goleiro" as const) : ("linha" as const),
        estrelas: idx < 3 ? null : ((idx % 5) + 1),
      }));
    assert.equal(titularesFinais.length, 15);
    const sorteio = gerarSorteioAutomatico(titularesFinais);
    assert.equal(sorteio.ok, true);
    if (sorteio.ok) {
      assert.equal(validarRegrasDuras(sorteio.alocacoes).valido, true);
    }

    // 7. Quarta 09/12 às 22:00 BRT: dentro do prazo de presença; falta no local gera advertência
    const qua2200 = new Date("2026-12-10T01:00:00.000Z");
    assert.equal(dentroPrazoPresenca(rodada.dataHoraJogo, qua2200, fuso), true);
    assert.equal(faltaGeraAdvertenciaAutomatica("local"), true);
    assert.equal(faltaGeraAdvertenciaAutomatica("pago"), false);

    // 8. Quarta 09/12 às 23:59 BRT: comprovantes devem ser limpos; troca de pagamento já bloqueada
    const qua2359 = new Date("2026-12-10T02:59:00.000Z");
    assert.equal(
      comprovanteDeveSerLimpo(rodada.dataHoraJogo, qua2359, fuso),
      true,
    );
    assert.equal(
      podeTrocarFormaPagamento(
        {
          situacao: "ativa",
          tipo: "titular",
          status_pagamento: "pendente",
          prazo_pagamento: rodada.dataHoraPrazoPagamento.toISOString(),
        },
        qua2359,
        rodada.dataHoraPrazoPagamento,
      ),
      false,
    );

    // 9. Segunda 07/12 às 21:00 BRT (2h após 19:00): mantém jogo atual até 21:00 e vira após 21:00
    const seg2100 = new Date("2026-12-08T00:00:00.000Z");
    assert.equal(
      calcularRodadaAtual(seg2100, configPadrao, fuso).dataHoraJogo.toISOString(),
      "2026-12-07T22:00:00.000Z",
    );
    const seg2101 = new Date("2026-12-08T00:01:00.000Z");
    assert.equal(
      calcularRodadaAtual(seg2101, configPadrao, fuso).dataHoraJogo.toISOString(),
      "2026-12-14T22:00:00.000Z",
    );
  });

  it("respeita dias_abertura_lista configurável (3, 4, 5, 6 e 7 dias antes do jogo)", () => {
    const fuso = "America/Sao_Paulo";
    // Referência: quarta-feira 02/12/2026 12:00 BRT -> próximo jogo é segunda 07/12/2026 19:00 BRT
    const ref = new Date("2026-12-02T15:00:00.000Z");

    const esperados: Array<[number, string]> = [
      [3, "2026-12-04T14:00:00.000Z"], // Sexta 04/12 11:00 BRT
      [4, "2026-12-03T14:00:00.000Z"], // Quinta 03/12 11:00 BRT
      [5, "2026-12-02T14:00:00.000Z"], // Quarta 02/12 11:00 BRT
      [6, "2026-12-01T14:00:00.000Z"], // Terça 01/12 11:00 BRT
      [7, "2026-11-30T14:00:00.000Z"], // Segunda 30/11 11:00 BRT
    ];

    for (const [dias, isoEsperada] of esperados) {
      const rodada = calcularRodadaAtual(
        ref,
        { dia_jogo: 1, hora_jogo: "19:00", dias_abertura_lista: dias },
        fuso,
      );
      assert.equal(
        rodada.dataHoraAbertura.toISOString(),
        isoEsperada,
        `Falhou para dias_abertura_lista=${dias}`,
      );
    }
  });
});
