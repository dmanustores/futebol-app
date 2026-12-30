import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calcularNovaValidadeAssinatura,
  calcularSituacaoPlano,
  CARENCIA_DIAS_POS_VENCIMENTO,
  CICLO_ASSINATURA_DIAS,
  LIMITES_BASIC,
  obterPermissoesPlano,
  PRECOS_PLANOS,
  TRIAL_DIAS_PADRAO,
} from "../../src/domain/planos.ts";

describe("Motor de Planos (Basic / PRO, Trial 15d, Carência 3d e Cortesia)", () => {
  it("mantém valores oficiais de preços, trial, ciclo e carência", () => {
    assert.equal(PRECOS_PLANOS.basic, 19.9);
    assert.equal(PRECOS_PLANOS.pro, 39.9);
    assert.equal(TRIAL_DIAS_PADRAO, 15);
    assert.equal(CICLO_ASSINATURA_DIAS, 30);
    assert.equal(CARENCIA_DIAS_POS_VENCIMENTO, 3);
  });

  it("libera grupo em cortesia sem vencimento e sem bloqueio", () => {
    const sit = calcularSituacaoPlano({
      plano: "pro",
      plano_status: "cortesia",
      trial_ate: null,
      plano_valido_ate: null,
    });

    assert.equal(sit.statusEfetivo, "cortesia");
    assert.equal(sit.planoEfetivo, "pro");
    assert.equal(sit.isentoCobranca, true);
    assert.equal(sit.listaBloqueada, false);
    assert.equal(sit.emCarencia, false);
    assert.equal(sit.diasRestantes, null);
  });

  it("libera PRO completo durante o Trial de 15 dias", () => {
    const agora = new Date("2026-12-30T12:00:00.000Z");
    const trialAte = new Date("2027-01-14T12:00:00.000Z").toISOString();

    const sit = calcularSituacaoPlano(
      {
        plano: "basic",
        plano_status: "trial",
        trial_ate: trialAte,
      },
      agora,
    );

    assert.equal(sit.statusEfetivo, "trial");
    assert.equal(sit.planoEfetivo, "pro");
    assert.equal(sit.emTrial, true);
    assert.equal(sit.listaBloqueada, false);
    assert.equal(sit.diasRestantes, 15);
  });

  it("entra em carência por 3 dias após vencimento e bloqueia lista após o 3º dia", () => {
    const venceuEm = new Date("2026-12-30T12:00:00.000Z").toISOString();

    // 2 dias após o vencimento: ainda em carência, lista liberada
    const dia2Carencia = calcularSituacaoPlano(
      {
        plano: "basic",
        plano_status: "ativo",
        plano_valido_ate: venceuEm,
      },
      new Date("2027-01-01T12:00:00.000Z"),
    );
    assert.equal(dia2Carencia.statusEfetivo, "carencia");
    assert.equal(dia2Carencia.emCarencia, true);
    assert.equal(dia2Carencia.listaBloqueada, false);
    assert.equal(dia2Carencia.diasCarenciaRestantes, 1);

    // 4 dias após o vencimento: lista bloqueada
    const dia4Bloqueado = calcularSituacaoPlano(
      {
        plano: "basic",
        plano_status: "ativo",
        plano_valido_ate: venceuEm,
      },
      new Date("2027-01-03T12:01:00.000Z"),
    );
    assert.equal(dia4Bloqueado.statusEfetivo, "bloqueado");
    assert.equal(dia4Bloqueado.emCarencia, false);
    assert.equal(dia4Bloqueado.listaBloqueada, true);
  });

  it("aplica corretamente as permissões de Basic vs PRO", () => {
    const basic = obterPermissoesPlano("basic");
    assert.equal(basic.jogosIlimitados, true);
    assert.equal(basic.maxConvidadosPorJogo, LIMITES_BASIC.maxConvidadosPorJogo);
    assert.equal(basic.podeAlterarLimiteConvidados, false);
    assert.equal(basic.maxTimes, 3);
    assert.equal(basic.maxSorteiosAutomaticos, 2);
    assert.equal(basic.permiteAjusteManualSorteio, true);
    assert.equal(basic.permiteMontagemManualCompleta, false);
    assert.equal(basic.permiteCaixaMensal, false);
    assert.equal(basic.permiteMensalistas, false);
    assert.equal(basic.permiteMercadoPago, false);
    assert.equal(basic.permiteValidacaoIa, false);
    assert.equal(basic.permitePartidasAoVivo, true);
    assert.equal(basic.permiteGolPorVoz, false);
    assert.equal(basic.permiteHistoricoPartidas, false);
    assert.equal(basic.permiteRankingECarta, false);
    assert.equal(basic.permiteBotWhatsapp, false);
    assert.equal(basic.maxAdms, 1);
    assert.equal(basic.permiteLogs, false);

    const pro = obterPermissoesPlano("pro");
    assert.equal(pro.maxConvidadosPorJogo, null);
    assert.equal(pro.podeAlterarLimiteConvidados, true);
    assert.equal(pro.maxTimes, 4);
    assert.equal(pro.maxSorteiosAutomaticos, 4);
    assert.equal(pro.permiteMontagemManualCompleta, true);
    assert.equal(pro.permiteCaixaMensal, true);
    assert.equal(pro.permiteMensalistas, true);
    assert.equal(pro.permiteMercadoPago, true);
    assert.equal(pro.permiteValidacaoIa, true);
    assert.equal(pro.permiteGolPorVoz, true);
    assert.equal(pro.permiteHistoricoPartidas, true);
    assert.equal(pro.permiteRankingECarta, true);
    assert.equal(pro.permiteBotWhatsapp, true);
    assert.equal(pro.maxAdms, null);
    assert.equal(pro.permiteLogs, true);
  });

  it("soma +30 dias a partir da validade atual se renovar antecipado", () => {
    const agora = new Date("2026-12-30T12:00:00.000Z");
    const validadeAtual = "2027-01-05T12:00:00.000Z";
    const nova = calcularNovaValidadeAssinatura(validadeAtual, 30, agora);
    assert.equal(nova, "2027-02-04T12:00:00.000Z");
  });
});
