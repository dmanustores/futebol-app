import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { perfilRankingSchema } from "../../src/schemas/perfil.ts";

describe("Schema de preferências de ranking e camisa no perfil", () => {
  it("aceita atualização de mostrarNoRanking e numeroCamisa válido", () => {
    const res = perfilRankingSchema.safeParse({
      grupoId: "11111111-1111-4111-8111-111111111111",
      mostrarNoRanking: false,
      numeroCamisa: 10,
    });
    assert.equal(res.success, true);
  });

  it("aceita limpar numeroCamisa com null", () => {
    const res = perfilRankingSchema.safeParse({
      grupoId: "11111111-1111-4111-8111-111111111111",
      numeroCamisa: null,
    });
    assert.equal(res.success, true);
  });

  it("recusa camisa fora de 1..99 ou payload vazio", () => {
    const fora = perfilRankingSchema.safeParse({
      grupoId: "11111111-1111-4111-8111-111111111111",
      numeroCamisa: 100,
    });
    assert.equal(fora.success, false);

    const vazio = perfilRankingSchema.safeParse({
      grupoId: "11111111-1111-4111-8111-111111111111",
    });
    assert.equal(vazio.success, false);
  });
});
