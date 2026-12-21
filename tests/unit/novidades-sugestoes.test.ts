import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  deduplicarEntregasSimilares,
  extrairEntregasRecentesStatusMd,
  inferirCaminhoMenuLocal,
  montarRascunhoNovidadeSelecionada,
  ordenarProvedoresRotacao,
  simplificarSugestaoParaLeigo,
  sugerirProximaVersao,
} from "../../src/domain/novidades-sugestoes.ts";

describe("Sugestões de novidades a partir do STATUS.md", () => {
  it("extrai entregas recentes ignorando itens técnicos internos", () => {
    const md = `
## Correções Recentes Consolidadas \`[CONCLUÍDO]\`

- **Formas de pagamento aceitas por grupo:** suporte a Pix, Dinheiro e Cartão.
- **Validação pós-edição:** \`npx tsc --noEmit\` aprovado.
- **Hardening fail-closed no webhook Mercado Pago e derivação HMAC:** alterado para falhar fechado.
- **Plano semanal do Mural de Avisos:** frases boleiras e novidades em evidência.
`;
    const itens = extrairEntregasRecentesStatusMd(md, 10);
    assert.equal(itens.length, 2);
    assert.equal(itens[0].tituloBruto, "Plano semanal do Mural de Avisos");
    assert.equal(itens[1].tituloBruto, "Formas de pagamento aceitas por grupo");
  });

  it("remove [CONCLUÍDO] do título, limpa parênteses quebrados e captura sub-bullets", () => {
    const md = `
## Estrutura de Banco e Testes

- **Unificação do Mercado Pago (\`src/components/Card.tsx\`) \`[CONCLUÍDO]\`:**
  - Migration \`0037_mp.sql\` aplicada no banco.
  - Config do Mercado Pago movida para dentro de Pix e formas de pagamento (\`a\`, \`b\`). Validado com \`npx tsc --noEmit\`.
`;
    const itens = extrairEntregasRecentesStatusMd(md, 10);
    assert.equal(itens.length, 1);
    assert.equal(itens[0].tituloBruto, "Unificação do Mercado Pago");
    assert.equal(
      itens[0].resumoBruto,
      "Config do Mercado Pago movida para dentro de Pix e formas de pagamento.",
    );
  });

  it("simplifica jargões técnicos para leigos sem cortar palavras no meio", () => {
    const res = simplificarSugestaoParaLeigo(
      "Redesign da tela offline do PWA e registro global do Service Worker",
      "Atualizado ( com fallback para ) usando card, toggle e badge para deixar o uso offline mais rápido e claro no celular de todos os jogadores.",
    );
    assert.ok(!/PWA|Service Worker/i.test(res.tituloUsuario));
    assert.ok(!/\b(?:card|toggle|badge|fallback|offline)\b/i.test(res.descricaoUsuario));
    assert.ok(!res.descricaoUsuario.includes("( com"));
    assert.ok(res.tituloUsuario.length <= 65);
    assert.ok(res.descricaoUsuario.length <= 125);
  });

  it("agrupa entregas similares mantendo apenas a mais recente", () => {
    const unicas = deduplicarEntregasSimilares([
      {
        id: "1",
        tituloBruto: "Fase 3 — Pix Direto no Mercado Pago",
        resumoBruto: "Pagamento automático com baixa na hora.",
      },
      {
        id: "2",
        tituloBruto: "Fase 3 — Pix Automático Mercado Pago",
        resumoBruto: "Versão anterior.",
      },
      {
        id: "3",
        tituloBruto: "Regras da Partida em Configurações",
        resumoBruto: "Tudo no mesmo lugar.",
      },
    ]);
    assert.equal(unicas.length, 2);
    assert.equal(unicas[0].id, "1");
    assert.equal(unicas[1].id, "3");
  });

  it("infere corretamente o caminho oficial do menu", () => {
    assert.equal(
      inferirCaminhoMenuLocal('Unificação de "Regras da Partida" dentro de Listas').caminhoMenu,
      "Mais > Gestão > Configurações",
    );
    assert.equal(
      inferirCaminhoMenuLocal('Mercado Pago em "Pix e formas de pagamento"').caminhoMenu,
      "Mais > Gestão > Configurações",
    );
    assert.equal(
      inferirCaminhoMenuLocal("Novo Caixa Mensal e mensalidades").caminhoMenu,
      "Mais > Gestão > Financeiro",
    );
  });

  it("rotaciona provedores de IA na ordem econômica sem concentrar no Gemini", () => {
    const disponiveis = ["groq", "openrouter", "gemini"] as const;
    assert.deepEqual(ordenarProvedoresRotacao(disponiveis, 0), [
      "groq",
      "openrouter",
      "gemini",
    ]);
    assert.deepEqual(ordenarProvedoresRotacao(disponiveis, 1), [
      "openrouter",
      "gemini",
      "groq",
    ]);
    assert.deepEqual(ordenarProvedoresRotacao(disponiveis, 2), [
      "gemini",
      "groq",
      "openrouter",
    ]);
  });

  it("sugere próxima versão corretamente", () => {
    assert.equal(sugerirProximaVersao(null), "v1.1");
    assert.equal(sugerirProximaVersao("v1.2"), "v1.3");
    assert.equal(sugerirProximaVersao("v2.0.3"), "v2.0.4");
  });

  it("monta rascunho direto ao ponto para 1 ou múltiplos itens", () => {
    const r1 = montarRascunhoNovidadeSelecionada([
      {
        id: "1",
        tituloUsuario: "Novas formas de pagamento",
        descricaoUsuario: "Agora o grupo aceita Pix, dinheiro e cartão.",
        caminhoMenu: "Mais > Gestão > Configurações",
        publicoAlvo: "gestao",
        selecionadoPadrao: true,
      },
    ]);
    assert.equal(r1.titulo, "Novas formas de pagamento");
    assert.equal(
      r1.mensagem,
      "Mais > Gestão > Configurações: Agora o grupo aceita Pix, dinheiro e cartão.",
    );

    const r2 = montarRascunhoNovidadeSelecionada([
      {
        id: "1",
        tituloUsuario: "Novas formas de pagamento",
        descricaoUsuario: "Escolha entre Pix, dinheiro e cartão.",
        caminhoMenu: "Mais > Gestão > Configurações",
        publicoAlvo: "gestao",
        selecionadoPadrao: true,
      },
      {
        id: "2",
        tituloUsuario: "Menu Feedback",
        descricaoUsuario: "Envie sugestões direto pelo app.",
        caminhoMenu: "Mais > Feedback",
        publicoAlvo: "jogadores",
        selecionadoPadrao: true,
      },
    ]);
    assert.equal(r2.titulo, "Novidades no Peneira FC");
    assert.ok(
      r2.mensagem.includes(
        "• Mais > Gestão > Configurações — Novas formas de pagamento: Escolha entre Pix, dinheiro e cartão.",
      ),
    );
    assert.ok(
      r2.mensagem.includes(
        "• Mais > Feedback — Menu Feedback: Envie sugestões direto pelo app.",
      ),
    );
  });
});
