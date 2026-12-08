import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  atualizarErroSistemaSchema,
  criarErroClientSchema,
  listarErrosSistemaQuerySchema,
  normalizarMensagemParaAssinatura,
  normalizarRotaParaAssinatura,
  sanitizarTextoTecnico,
} from "../../src/schemas/erros-sistema.ts";

describe("Schema e sanitização do Radar de Erros", () => {
  it("valida payload completo de erro do navegador", () => {
    const res = criarErroClientSchema.safeParse({
      origem: "react_render",
      nivel: "fatal",
      codigo: "TypeError",
      mensagem: "Cannot read properties of null (reading 'id')",
      detalhe_tecnico: "at ListaJogoClient (ListaJogoClient.tsx:120:5)",
      rota: "/lista",
      rotas_recentes: ["/inicio", "/lista"],
      metodo_http: "get",
      grupo_id: "11111111-1111-4111-8111-111111111111",
      viewport: "390x844",
      pwa: true,
    });

    assert.equal(res.success, true);
    if (!res.success) return;
    assert.equal(res.data.origem, "react_render");
    assert.equal(res.data.nivel, "fatal");
    assert.equal(res.data.metodo_http, "GET");
    assert.equal(res.data.rota, "/lista");
    assert.deepEqual(res.data.rotas_recentes, ["/inicio", "/lista"]);
    assert.equal(res.data.viewport, "390x844");
    assert.equal(res.data.pwa, true);
  });

  it("recusa origem api_500 vinda do cliente", () => {
    const res = criarErroClientSchema.safeParse({
      origem: "api_500",
      mensagem: "Tentativa externa",
    });
    assert.equal(res.success, false);
  });

  it("mascara tokens, JWTs e segredos no detalhe técnico", () => {
    const limpo = sanitizarTextoTecnico(
      "Bearer abc123xyz eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig sb_secret_segredo123 ?token=meusegredo",
    );
    assert.ok(limpo);
    assert.ok(!limpo.includes("abc123xyz"));
    assert.ok(!limpo.includes("eyJhbGciOiJIUzI1NiJ9"));
    assert.ok(!limpo.includes("sb_secret_segredo123"));
    assert.ok(!limpo.includes("meusegredo"));
    assert.ok(limpo.includes("Bearer [OCULTO]"));
    assert.ok(limpo.includes("[JWT_OCULTO]"));
    assert.ok(limpo.includes("[CHAVE_OCULTA]"));
  });

  it("normaliza rotas e mensagens com UUID para agrupar erros equivalentes", () => {
    const r1 = normalizarRotaParaAssinatura(
      "/api/grupos/11111111-1111-4111-8111-111111111111/jogo-atual?incluirLista=1",
    );
    const r2 = normalizarRotaParaAssinatura(
      "/api/grupos/22222222-2222-4222-8222-222222222222/jogo-atual",
    );
    assert.equal(r1, "/api/grupos/:id/jogo-atual");
    assert.equal(r1, r2);

    const m1 = normalizarMensagemParaAssinatura(
      "Erro no jogo 11111111-1111-4111-8111-111111111111 codigo 998877",
    );
    assert.equal(m1, "Erro no jogo :id codigo :n");
  });

  it("valida atualização e filtros do superadmin", () => {
    assert.equal(atualizarErroSistemaSchema.safeParse({}).success, false);
    assert.equal(
      atualizarErroSistemaSchema.safeParse({ status: "ignorado" }).success,
      true,
    );
    assert.equal(
      atualizarErroSistemaSchema.safeParse({ nota_interna: "Corrigido" }).success,
      true,
    );
    assert.equal(
      listarErrosSistemaQuerySchema.safeParse({
        status: "novo",
        origem: "api_500",
      }).success,
      true,
    );
    assert.equal(
      listarErrosSistemaQuerySchema.safeParse({ origem: "desconhecida" }).success,
      false,
    );
  });
});
