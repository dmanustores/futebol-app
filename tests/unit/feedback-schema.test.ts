import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  atualizarFeedbackSchema,
  criarFeedbackSchema,
  solicitarUploadPrintFeedbackSchema,
} from "../../src/schemas/feedback.ts";

describe("Schema de feedback dos jogadores", () => {
  it("aceita relato válido com contexto completo", () => {
    const res = criarFeedbackSchema.safeParse({
      tipo: "bug",
      mensagem: "O botão de confirmar vaga não respondeu no celular.",
      grupo_id: "11111111-1111-4111-8111-111111111111",
      rota: "/lista",
      rotas_recentes: ["/inicio", "/lista"],
      viewport: "390x844",
      pwa: true,
    });

    assert.equal(res.success, true);
    if (!res.success) return;
    assert.equal(res.data.tipo, "bug");
    assert.equal(res.data.rota, "/lista");
    assert.deepEqual(res.data.rotas_recentes, ["/inicio", "/lista"]);
    assert.equal(res.data.viewport, "390x844");
    assert.equal(res.data.pwa, true);
  });

  it("recusa mensagem muito curta (< 5 caracteres após trim)", () => {
    const res = criarFeedbackSchema.safeParse({
      tipo: "duvida",
      mensagem: "  oi  ",
    });

    assert.equal(res.success, false);
  });

  it("recusa mensagem acima de 1000 caracteres", () => {
    const res = criarFeedbackSchema.safeParse({
      tipo: "sugestao",
      mensagem: "a".repeat(1001),
    });

    assert.equal(res.success, false);
  });

  it("recusa tipo inválido", () => {
    const res = criarFeedbackSchema.safeParse({
      tipo: "reclamacao",
      mensagem: "Mensagem válida com mais de cinco caracteres.",
    });

    assert.equal(res.success, false);
  });

  it("descarta campos de contexto inválidos sem perder a mensagem", () => {
    const res = criarFeedbackSchema.safeParse({
      tipo: "bug",
      mensagem: "Tela travou ao abrir os times sorteados.",
      grupo_id: "nao-e-uuid",
      rota: "https://site.com/lista?token=123",
      rotas_recentes: [
        "/inicio",
        "https://evil.com",
        "/lista?secret=abc",
        "/times",
      ],
      viewport: "largura-estranha",
      pwa: "sim",
    });

    assert.equal(res.success, true);
    if (!res.success) return;
    assert.equal(res.data.grupo_id, null);
    assert.equal(res.data.rota, null);
    assert.deepEqual(res.data.rotas_recentes, ["/inicio", "/times"]);
    assert.equal(res.data.viewport, null);
    assert.equal(res.data.pwa, null);
  });

  it("valida atualização do superadmin e recusa payload sem campos", () => {
    assert.equal(atualizarFeedbackSchema.safeParse({}).success, false);
    assert.equal(
      atualizarFeedbackSchema.safeParse({ status: "em_analise" }).success,
      true,
    );
    assert.equal(
      atualizarFeedbackSchema.safeParse({ nota_interna: "Reproduzido no iOS" })
        .success,
      true,
    );
  });

  it("aceita print_path válido e descarta caminho inválido sem perder o relato", () => {
    const valido = criarFeedbackSchema.safeParse({
      tipo: "bug",
      mensagem: "Erro visual no card da lista.",
      print_path:
        "feedbacks/11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.jpg",
    });
    assert.equal(valido.success, true);
    if (valido.success) {
      assert.equal(
        valido.data.print_path,
        "feedbacks/11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.jpg",
      );
    }

    const invalido = criarFeedbackSchema.safeParse({
      tipo: "bug",
      mensagem: "Erro visual no card da lista.",
      print_path: "../../etc/passwd",
    });
    assert.equal(invalido.success, true);
    if (invalido.success) {
      assert.equal(invalido.data.print_path, null);
    }

    assert.equal(
      solicitarUploadPrintFeedbackSchema.safeParse({
        contentType: "image/jpeg",
        tamanhoBytes: 150000,
      }).success,
      true,
    );
    assert.equal(
      solicitarUploadPrintFeedbackSchema.safeParse({
        contentType: "application/pdf",
        tamanhoBytes: 150000,
      }).success,
      false,
    );
  });
});
