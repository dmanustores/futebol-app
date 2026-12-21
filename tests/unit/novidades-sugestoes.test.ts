import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  extrairEntregasRecentesStatusMd,
  montarRascunhoNovidadeSelecionada,
  sugerirProximaVersao,
} from "../../src/domain/novidades-sugestoes.ts";

describe("Sugestões de novidades a partir do STATUS.md", () => {
  it("extrai entregas recentes ignorando itens de validação técnica", () => {
    const md = `
## Correções Recentes Consolidadas \`[CONCLUÍDO]\`

- **Formas de pagamento aceitas por grupo:** suporte a Pix, Dinheiro e Cartão.
- **Validação pós-edição:** \`npx tsc --noEmit\` aprovado.
- **Plano semanal do Mural de Avisos:** frases boleiras e novidades em evidência.
`;
    const itens = extrairEntregasRecentesStatusMd(md, 10);
    assert.equal(itens.length, 2);
    assert.equal(itens[0].tituloBruto, "Plano semanal do Mural de Avisos");
    assert.equal(itens[1].tituloBruto, "Formas de pagamento aceitas por grupo");
  });

  it("remove [CONCLUÍDO] do título e captura descrição de sub-bullets indentados", () => {
    const md = `
## Estrutura de Banco e Testes

- **Unificação do Mercado Pago (\`src/components/Card.tsx\`) \`[CONCLUÍDO]\`:**
  - Migration \`0037_mp.sql\` aplicada no banco.
  - Config do Mercado Pago movida para dentro de Pix e formas de pagamento. Validado com \`npx tsc --noEmit\`.
`;
    const itens = extrairEntregasRecentesStatusMd(md, 10);
    assert.equal(itens.length, 1);
    assert.equal(itens[0].tituloBruto, "Unificação do Mercado Pago");
    assert.equal(
      itens[0].resumoBruto,
      "Config do Mercado Pago movida para dentro de Pix e formas de pagamento.",
    );
  });

  it("sugere próxima versão corretamente", () => {
    assert.equal(sugerirProximaVersao(null), "v1.1");
    assert.equal(sugerirProximaVersao("v1.2"), "v1.3");
    assert.equal(sugerirProximaVersao("v2.0.3"), "v2.0.4");
  });

  it("monta rascunho para 1 ou múltiplos itens selecionados com caminho de menu", () => {
    const r1 = montarRascunhoNovidadeSelecionada([
      {
        id: "1",
        tituloUsuario: "Novas formas de pagamento",
        descricaoUsuario: "Agora o grupo pode aceitar Pix, Dinheiro e Cartão.",
        caminhoMenu: "Mais > Gestão > Configurações",
        publicoAlvo: "gestao",
        selecionadoPadrao: true,
      },
    ]);
    assert.equal(r1.titulo, "Novas formas de pagamento");
    assert.ok(r1.mensagem.includes("Mais > Gestão > Configurações"));

    const r2 = montarRascunhoNovidadeSelecionada([
      {
        id: "1",
        tituloUsuario: "Novas formas de pagamento",
        descricaoUsuario: "Escolha entre Pix, Dinheiro e Cartão.",
        caminhoMenu: "Mais > Gestão > Configurações",
        publicoAlvo: "gestao",
        selecionadoPadrao: true,
      },
      {
        id: "2",
        tituloUsuario: "Menu Feedback",
        descricaoUsuario: "Envie sugestões ou relate erros direto no app.",
        caminhoMenu: "Mais > Feedback",
        publicoAlvo: "jogadores",
        selecionadoPadrao: true,
      },
    ]);
    assert.equal(r2.titulo, "Novidades no Peneira FC (2 melhorias)");
    assert.ok(r2.mensagem.includes("• Novas formas de pagamento (Mais > Gestão > Configurações)"));
    assert.ok(r2.mensagem.includes("• Menu Feedback (Mais > Feedback)"));
  });
});
