import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { obterMembroDestinoCredito } from "../../src/domain/pagamento.ts";
import {
  estornarPagamentoSchema,
  gerarCreditoPosEstornoSchema,
} from "../../src/schemas/pagamentos.ts";

describe("Estorno com crédito na remoção pelo ADM e pós-estorno", () => {
  it("resolve o membro destino do crédito para titular e convidado", () => {
    assert.equal(
      obterMembroDestinoCredito({
        eh_convidado: false,
        membro_id: "mem-1",
        convidado_por_membro_id: null,
      }),
      "mem-1",
    );

    assert.equal(
      obterMembroDestinoCredito({
        eh_convidado: true,
        membro_id: null,
        convidado_por_membro_id: "mem-responsavel",
      }),
      "mem-responsavel",
    );

    assert.equal(
      obterMembroDestinoCredito({
        eh_convidado: true,
        membro_id: null,
        convidado_por_membro_id: null,
      }),
      null,
    );
  });

  it("valida schemas de estorno e conversão pós-estorno em crédito", () => {
    assert.equal(
      estornarPagamentoSchema.safeParse({
        motivo: "Remoção da lista pelo ADM",
        gerar_credito: true,
      }).success,
      true,
    );

    assert.equal(
      gerarCreditoPosEstornoSchema.safeParse({
        motivo: "Crédito combinado com o jogador",
      }).success,
      true,
    );

    assert.equal(
      gerarCreditoPosEstornoSchema.safeParse({
        motivo: "ab",
      }).success,
      false,
    );

    assert.equal(gerarCreditoPosEstornoSchema.safeParse({}).success, true);
  });

  it("rotas de remoção pelo ADM e gerar-credito aplicam permissão financeira e idempotência", () => {
    const removerAdm = fs.readFileSync(
      path.resolve(
        process.cwd(),
        "app/api/jogos/[jogoId]/inscricoes/[inscricaoId]/route.ts",
      ),
      "utf8",
    );
    assert.match(removerAdm, /gerarCredito/);
    assert.match(removerAdm, /concederCreditoEstornoInscricao/);
    assert.match(removerAdm, /fin\.contestar_estornar/);

    const gerarCredito = fs.readFileSync(
      path.resolve(
        process.cwd(),
        "app/api/pagamentos/[pagamentoId]/gerar-credito/route.ts",
      ),
      "utf8",
    );
    assert.match(gerarCredito, /fin\.contestar_estornar/);
    assert.match(gerarCredito, /concederCreditoEstornoInscricao/);
    assert.match(gerarCredito, /nao_estornado/);
    assert.match(gerarCredito, /credito_ja_existente/);
  });
});
