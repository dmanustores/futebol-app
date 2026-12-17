import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  classificarCategoriaLog,
  ehLogSistemaOuSuperadmin,
} from "../../src/domain/logs.ts";

describe("Classificação de logs do grupo vs sistema/Superadmin", () => {
  it("classifica ações exclusivas de Superadmin e rotinas automáticas como sistema", () => {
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
    assert.equal(
      ehLogSistemaOuSuperadmin({
        acao: "comprovante_limpo_quarta",
        entidade: "pagamentos",
      }),
      true,
    );
    assert.equal(
      ehLogSistemaOuSuperadmin({
        acao: "lista_aberta_automaticamente",
        entidade: "jogos",
      }),
      true,
    );
  });

  it("mantém ações de jogador, ADM e fiscal do grupo no log operacional", () => {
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

  it("separa corretamente em usuario, adm e sistema", () => {
    assert.equal(
      classificarCategoriaLog({
        acao: "comprovante_enviado",
        entidade: "pagamentos",
      }),
      "usuario",
    );
    assert.equal(
      classificarCategoriaLog({
        acao: "inscricao_cancelada",
        entidade: "inscricoes",
      }),
      "usuario",
    );
    assert.equal(
      classificarCategoriaLog({
        acao: "pix_analise_ok",
        entidade: "pagamentos_pix_fluxo",
      }),
      "usuario",
    );
    assert.equal(
      classificarCategoriaLog({
        acao: "sorteio_confirmado",
        entidade: "sorteios",
      }),
      "adm",
    );
    assert.equal(
      classificarCategoriaLog({
        acao: "estrelas_atualizadas",
        entidade: "membros",
      }),
      "adm",
    );
    assert.equal(
      classificarCategoriaLog({
        acao: "comprovante_limpo_quarta",
        entidade: "pagamentos",
      }),
      "sistema",
    );
  });
});
