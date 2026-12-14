import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ehLogSistemaOuSuperadmin } from "../../src/domain/logs.ts";

describe("Classificação de logs do grupo vs sistema/Superadmin", () => {
  it("classifica ações exclusivas de Superadmin e sistema no card de atualizações do sistema", () => {
    assert.equal(
      ehLogSistemaOuSuperadmin({
        acao: "erro_sistema_atualizado",
        entidade: "erros_sistema",
      }),
      true,
    );
    assert.equal(
      ehLogSistemaOuSuperadmin({
        acao: "feedback_atualizado",
        entidade: "feedbacks",
      }),
      true,
    );
    assert.equal(
      ehLogSistemaOuSuperadmin({
        acao: "plano_grupo_alterado",
        entidade: "grupos",
      }),
      true,
    );
    assert.equal(
      ehLogSistemaOuSuperadmin({
        acao: "dados_usuario_atualizados_superadmin",
        entidade: "usuarios",
      }),
      true,
    );
    assert.equal(
      ehLogSistemaOuSuperadmin({
        acao: "retencao_90_dias_executada",
        entidade: "jogos",
      }),
      true,
    );
    assert.equal(
      ehLogSistemaOuSuperadmin({
        acao: "partida_reaberta",
        entidade: "jogos",
      }),
      true,
    );
  });

  it("mantém ações de jogador, ADM e fiscal do grupo no log normal", () => {
    assert.equal(
      ehLogSistemaOuSuperadmin({
        acao: "comprovante_enviado",
        entidade: "pagamentos",
      }),
      false,
    );
    assert.equal(
      ehLogSistemaOuSuperadmin({
        acao: "sorteio_confirmado",
        entidade: "sorteios",
      }),
      false,
    );
    assert.equal(
      ehLogSistemaOuSuperadmin({
        acao: "inscricao_cancelada",
        entidade: "inscricoes",
      }),
      false,
    );
    assert.equal(
      ehLogSistemaOuSuperadmin({
        acao: "grupo_atualizado",
        entidade: "grupos",
      }),
      false,
    );
  });
});
