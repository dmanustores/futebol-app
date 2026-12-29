import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, it } from "node:test";
import {
  calcularValorComTaxaMp,
  extrairValoresReaisPagamentoMp,
  pagamentoMpCorrespondeACobranca,
  ratearValorEmPartes,
} from "../../src/domain/mercadopago.ts";
import {
  derivarChaveHmacMp,
  verificarAssinaturaWebhookMp,
} from "../../src/lib/mercadopago-assinatura.ts";

describe("mercadopago", () => {
  it("calcula absorção e repasse da taxa Pix MP corretamente", () => {
    const abs = calcularValorComTaxaMp(13, "absorver", 0.0099);
    assert.equal(abs.valorCobrado, 13);
    assert.equal(abs.taxaEstimada, 0.13);
    assert.equal(abs.valorLiquidoEstimado, 12.87);

    const rep = calcularValorComTaxaMp(13, "repassar", 0.0099);
    assert.equal(rep.valorBase, 13);
    assert.equal(rep.valorCobrado, 13.13);
    assert.equal(rep.taxaEstimada, 0.13);
    assert.equal(rep.valorLiquidoEstimado, 13);
  });

  it("extrai valores reais de bruto, taxa e líquido da resposta MP", () => {
    const res = extrairValoresReaisPagamentoMp({
      transaction_amount: 26,
      fee_details: [{ amount: 0.26 }],
      transaction_details: { net_received_amount: 25.74 },
    });
    assert.equal(res.valorBruto, 26);
    assert.equal(res.taxaMp, 0.26);
    assert.equal(res.valorLiquido, 25.74);
  });

  it("rateia centavos sem perda no Pix conjunto", () => {
    const partes = ratearValorEmPartes(25.75, 2);
    assert.deepEqual(partes, [12.87, 12.88]);
    assert.equal(partes[0] + partes[1], 25.75);
  });

  it("falha fechada (fail-closed) no webhook MP quando secret está ausente ou vazio", () => {
    const dataId = "123456789";
    const xRequestId = "req-abc";
    const ts = "1700000000";
    const sig = createHmac("sha256", "segredo-teste")
      .update(`id:${dataId};request-id:${xRequestId};ts:${ts};`)
      .digest("hex");
    const xSignature = `ts=${ts},v1=${sig}`;

    assert.equal(
      verificarAssinaturaWebhookMp({
        secret: undefined,
        xSignature,
        xRequestId,
        dataId,
      }),
      false,
    );
    assert.equal(
      verificarAssinaturaWebhookMp({
        secret: "",
        xSignature,
        xRequestId,
        dataId,
      }),
      false,
    );
    assert.equal(
      verificarAssinaturaWebhookMp({
        secret: "   ",
        xSignature,
        xRequestId,
        dataId,
      }),
      false,
    );
  });

  it("rejeita webhook MP com cabeçalhos ausentes ou assinatura adulterada", () => {
    const secret = "segredo-teste";
    const dataId = "123456789";
    const xRequestId = "req-abc";
    const ts = "1700000000";
    const sig = createHmac("sha256", secret)
      .update(`id:${dataId};request-id:${xRequestId};ts:${ts};`)
      .digest("hex");

    assert.equal(
      verificarAssinaturaWebhookMp({
        secret,
        xSignature: null,
        xRequestId,
        dataId,
      }),
      false,
    );
    assert.equal(
      verificarAssinaturaWebhookMp({
        secret,
        xSignature: `ts=${ts},v1=${sig}`,
        xRequestId: null,
        dataId,
      }),
      false,
    );
    assert.equal(
      verificarAssinaturaWebhookMp({
        secret,
        xSignature: `ts=${ts},v1=${sig}`,
        xRequestId,
        dataId: "999999999",
      }),
      false,
    );
    assert.equal(
      verificarAssinaturaWebhookMp({
        secret,
        xSignature: `ts=${ts},v1=deadbeef`,
        xRequestId,
        dataId,
      }),
      false,
    );
  });

  it("aceita webhook MP com assinatura HMAC-SHA256 válida", () => {
    const secret = "segredo-teste";
    const dataId = "123456789";
    const xRequestId = "req-abc";
    const ts = "1700000000";
    const sig = createHmac("sha256", secret)
      .update(`id:${dataId};request-id:${xRequestId};ts:${ts};`)
      .digest("hex");

    assert.equal(
      verificarAssinaturaWebhookMp({
        secret,
        xSignature: `ts=${ts},v1=${sig}`,
        xRequestId,
        dataId,
      }),
      true,
    );
  });

  it("deriva chave HMAC de 32 bytes determinística e distinta do segredo bruto", () => {
    const segredo = "segredo-base-123456";
    const k1 = derivarChaveHmacMp(segredo);
    const k2 = derivarChaveHmacMp(segredo);
    assert.equal(k1.length, 32);
    assert.equal(k1.equals(k2), true);
    assert.equal(k1.equals(Buffer.from(segredo, "utf8")), false);
  });

  it("valida correspondência de valor e external_reference na baixa MP", () => {
    assert.equal(
      pagamentoMpCorrespondeACobranca({
        valorBruto: 13,
        valorCobradoEsperado: 13,
        externalReferenceMp: "insc_123",
        externalReferenceEsperada: "insc_123",
      }),
      true,
    );
    assert.equal(
      pagamentoMpCorrespondeACobranca({
        valorBruto: 10,
        valorCobradoEsperado: 13,
        externalReferenceMp: "insc_123",
        externalReferenceEsperada: "insc_123",
      }),
      false,
    );
    assert.equal(
      pagamentoMpCorrespondeACobranca({
        valorBruto: 13,
        valorCobradoEsperado: 13,
        externalReferenceMp: "insc_outra",
        externalReferenceEsperada: "insc_123",
      }),
      false,
    );
  });
});
