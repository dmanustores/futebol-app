import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { registrarComprovanteSchema } from "../../src/schemas/pagamentos.ts";

describe("Regressões de segurança — schema de comprovante Pix", () => {
  const payloadBase = {
    codigo_transacao: "E18236120202612022003s0123456789",
    data_hora_pix: "2026-12-02T20:03:00.000Z",
    comprovante_path:
      "11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222/33333333-3333-4333-8333-333333333333/44444444-4444-4444-8444-444444444444.jpg",
  };

  it("aceita caminho válido sem traversal", () => {
    const res = registrarComprovanteSchema.safeParse(payloadBase);
    assert.equal(res.success, true);
  });

  it("bloqueia path traversal (..), barras invertidas e percent-encoding em comprovante_path", () => {
    for (const caminhoMalicioso of [
      "11111111-1111-4111-8111-111111111111/../../../outro/arquivo.jpg",
      "11111111-1111-4111-8111-111111111111\\..\\arquivo.jpg",
      "11111111-1111-4111-8111-111111111111/%2e%2e/arquivo.jpg",
    ]) {
      const res = registrarComprovanteSchema.safeParse({
        ...payloadBase,
        comprovante_path: caminhoMalicioso,
      });
      assert.equal(res.success, false, `Deveria rejeitar: ${caminhoMalicioso}`);
    }
  });
});
