import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calcularValorComTaxaMp,
  extrairValoresReaisPagamentoMp,
  ratearValorEmPartes,
} from "../../src/domain/mercadopago.ts";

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
});
