import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  avaliarPendenciasMesesCaixa,
  calcularIntervaloMesNoFuso,
  calcularResumoCaixaMes,
  formatarMesReferencia,
  navegarMes,
} from "../../src/domain/caixa.ts";

describe("Regras do caixa mensal", () => {
  it("soma saldo inicial, Pix válidos e entradas manuais e abate saídas corretamente", () => {
    const resumo = calcularResumoCaixaMes({
      saldoInicial: 120.5,
      pagamentosPix: [
        { valor: 25, contestado: false, estornado: false },
        { valor: 25, contestado: false, estornado: false },
        { valor: 25, contestado: true, estornado: false }, // ignorado
        { valor: 25, contestado: false, estornado: true }, // ignorado
      ],
      movimentacoes: [
        { tipo: "entrada", valor: 50 },
        { tipo: "saida", valor: 180 },
        { tipo: "saida", valor: 15.5 },
      ],
    });

    assert.equal(resumo.saldoInicial, 120.5);
    assert.equal(resumo.totalPixMes, 50);
    assert.equal(resumo.quantidadePixMes, 2);
    assert.equal(resumo.totalEntradasManuais, 50);
    assert.equal(resumo.totalEntradas, 100);
    assert.equal(resumo.totalSaidas, 195.5);
    assert.equal(resumo.saldoAtual, 25);
  });

  it("permite saldo negativo quando as saídas superam o caixa", () => {
    const resumo = calcularResumoCaixaMes({
      saldoInicial: 0,
      pagamentosPix: [{ valor: 100, contestado: false, estornado: false }],
      movimentacoes: [{ tipo: "saida", valor: 150 }],
    });

    assert.equal(resumo.saldoAtual, -50);
  });

  it("navega corretamente entre viradas de ano e formata mês de referência", () => {
    assert.deepEqual(navegarMes(2026, 12, 1), { ano: 2027, mes: 1 });
    assert.deepEqual(navegarMes(2026, 1, -1), { ano: 2025, mes: 12 });
    assert.equal(formatarMesReferencia(2026, 12), "Dezembro/2026");
  });

  it("calcula limites UTC exatos do mês no fuso America/Sao_Paulo", () => {
    const { inicioIso, fimIso } = calcularIntervaloMesNoFuso(
      2026,
      12,
      "America/Sao_Paulo",
    );
    // 01/12/2026 00:00 BRT = 03:00 UTC; 01/01/2027 00:00 BRT = 03:00 UTC
    assert.equal(inicioIso, "2026-12-01T03:00:00.000Z");
    assert.equal(fimIso, "2027-01-01T03:00:00.000Z");
  });

  it("detecta mês anterior aberto e mês atual não aberto usando apenas mesesDisponiveis", () => {
    const pendentes = avaliarPendenciasMesesCaixa({
      mesesDisponiveis: [
        { ano: 2026, mes: 11, status: "aberto" },
      ],
      anoAtual: 2026,
      mesAtual: 12,
    });

    assert.deepEqual(pendentes, {
      mesAnteriorAberto: { ano: 2026, mes: 11 },
      mesAtualNaoAberto: { ano: 2026, mes: 12 },
    });

    const emDia = avaliarPendenciasMesesCaixa({
      mesesDisponiveis: [
        { ano: 2026, mes: 11, status: "fechado" },
        { ano: 2026, mes: 12, status: "aberto" },
      ],
      anoAtual: 2026,
      mesAtual: 12,
    });

    assert.deepEqual(emDia, {
      mesAnteriorAberto: null,
      mesAtualNaoAberto: null,
    });
  });

  it("ignora no saldo movimentações anteriores à abertura quando o caixa é aberto no meio do mês", () => {
    const resumo = calcularResumoCaixaMes({
      saldoInicial: 403.22,
      abertoEmIso: "2026-12-18T02:30:08Z", // 17/12 23:30 BRT
      fuso: "America/Sao_Paulo",
      pagamentosPix: [
        {
          valor: 260,
          contestado: false,
          estornado: false,
          dataHora: "2026-12-14T15:00:00Z", // antes da abertura
        },
        {
          valor: 169,
          contestado: false,
          estornado: false,
          dataHora: "2026-12-21T15:00:00Z", // após abertura
        },
      ],
      movimentacoes: [
        {
          tipo: "saida",
          valor: 130,
          data_movimentacao: "2026-12-14",
          hora_movimentacao: "21:00",
          criado_em: "2026-12-18T14:58:53Z", // antes da abertura
        },
        {
          tipo: "saida",
          valor: 130,
          data_movimentacao: "2026-12-21",
          criado_em: "2026-12-22T17:43:23Z", // após abertura
        },
      ],
    });

    assert.equal(resumo.totalPixMes, 169);
    assert.equal(resumo.totalSaidas, 130);
    assert.equal(resumo.saldoAtual, 442.22);
  });
});
