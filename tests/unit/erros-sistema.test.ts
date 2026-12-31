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
import { montarDetalheTecnicoErroNavegador } from "../../src/lib/radar-erros-cliente.ts";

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

  it("preserva árvore de componentes e linha do arquivo além das 10 primeiras linhas na captura do navegador", () => {
    const stackHidratacao = [
      "Error: Hydration failed because the server rendered HTML didn't match the client.",
      "",
      "- A server/client branch `if (typeof window !== 'undefined')`.",
      "- Variable input such as `Date.now()`.",
      "- Date formatting in a user's locale.",
      "- External changing data.",
      "- Invalid HTML tag nesting.",
      "",
      "It can also happen if the client has a browser extension installed.",
      "",
      "https://react.dev/link/hydration-mismatch",
      "  <InnerLayoutRouter url=\"/gestao\">",
      "    <SegmentViewNode>",
      "      <GestaoHubPage>",
      "        at GestaoHubPage (app/(app)/gestao/page.tsx:42:11)",
    ].join("\n");

    const detalhe = montarDetalheTecnicoErroNavegador({
      mensagem: "Uncaught Error: Hydration failed",
      stack: stackHidratacao,
      filename: "http://localhost:3000/_next/static/chunks/react-dom.js",
      lineno: 3142,
      colno: 56,
    });

    assert.ok(detalhe);
    assert.ok(detalhe.includes("<SegmentViewNode>"));
    assert.ok(detalhe.includes("<GestaoHubPage>"));
    assert.ok(detalhe.includes("at GestaoHubPage (app/(app)/gestao/page.tsx:42:11)"));
    assert.ok(
      detalhe.endsWith(
        "Arquivo: http://localhost:3000/_next/static/chunks/react-dom.js:3142:56",
      ),
    );
  });

  it("inclui continuação de mensagem longa quando a stack não a contém e respeita o limite de 4000 caracteres", () => {
    const mensagemLonga = `${"A".repeat(950)}<SegmentViewNode><GestaoHubPage>`;
    const stackGigante = Array.from({ length: 40 }, (_, i) => `at fn${i} (${"x".repeat(120)})`).join("\n");

    const detalheSemStack = montarDetalheTecnicoErroNavegador({
      mensagem: mensagemLonga,
      stack: null,
      filename: "http://localhost:3000/app.js",
      lineno: 10,
      colno: 2,
    });
    assert.ok(detalheSemStack);
    assert.ok(detalheSemStack.includes("Mensagem completa:"));
    assert.ok(detalheSemStack.includes("<SegmentViewNode><GestaoHubPage>"));
    assert.ok(detalheSemStack.endsWith("Arquivo: http://localhost:3000/app.js:10:2"));

    const detalheTruncado = montarDetalheTecnicoErroNavegador({
      mensagem: mensagemLonga,
      stack: stackGigante,
      filename: "http://localhost:3000/app.js",
      lineno: 99,
      colno: 1,
    });
    assert.ok(detalheTruncado);
    assert.ok(detalheTruncado.length <= 4000);
    assert.ok(detalheTruncado.endsWith("Arquivo: http://localhost:3000/app.js:99:1"));
  });
});
