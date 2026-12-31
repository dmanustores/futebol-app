import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  classificarCategoriaEntrega,
  converterDataHoraFusoParaIso,
  deduplicarEntregasSimilares,
  extrairEntregasRecentesStatusMd,
  inferirCaminhoMenuLocal,
  montarPublicacoesNovidadeSelecionada,
  montarRascunhoNovidadeSelecionada,
  montarResumoSistemaSemJargao,
  ordenarProvedoresRotacao,
  simplificarSugestaoParaLeigo,
  sugerirProximaVersao,
  sugerirTextoPushNovidade,
} from "../../src/domain/novidades-sugestoes.ts";

describe("Sugestões de novidades a partir do STATUS.md", () => {
  it("separa entregas entre uso e sistema descartando apenas ruído de pipeline", () => {
    const md = `
## Correções Recentes Consolidadas \`[CONCLUÍDO]\`

- **Formas de pagamento aceitas por grupo:** suporte a Pix, Dinheiro e Cartão.
- **Validação pós-edição:** \`npx tsc --noEmit\` aprovado.
- **Hardening fail-closed no webhook Mercado Pago e derivação HMAC:** alterado para falhar fechado.
- **Ilha flutuante retrátil ("Liquid Glass") na barra inferior mobile:** barra arredondada que recolhe ao rolar.
- **Blindagem de erros nas rotas de Partidas:** adicionado try/catch no backend.
- **Modo 2 Goleiros Fixos (\`FIXO\`), troca de lados e controle de Ranking da rodada:** sugestão automática para 2 goleiros em 3+ times.
`;
    const itens = extrairEntregasRecentesStatusMd(md, 28);
    assert.equal(itens.length, 5);
    assert.equal(itens[0].categoriaSugerida, "uso");
    assert.match(itens[0].tituloBruto, /Modo 2 Goleiros Fixos/i);
    assert.equal(itens[1].categoriaSugerida, "sistema");
    assert.equal(itens[1].areaSistema, "Partidas");
    assert.equal(itens[2].categoriaSugerida, "uso");
    assert.match(itens[2].tituloBruto, /Ilha flutuante/i);
    assert.equal(itens[3].categoriaSugerida, "sistema");
    assert.equal(itens[3].areaSistema, "Pagamentos");
    assert.equal(itens[4].categoriaSugerida, "uso");
  });

  it("remove [CONCLUÍDO] do título, limpa parênteses quebrados e captura sub-bullets", () => {
    const md = `
## Estrutura de Banco e Testes

- **Unificação do Mercado Pago (\`src/components/Card.tsx\`) \`[CONCLUÍDO]\`:**
  - Migration \`0037_mp.sql\` aplicada no banco.
  - Config do Mercado Pago movida para dentro de Pix e formas de pagamento (\`a\`, \`b\`). Validado com \`npx tsc --noEmit\`.
`;
    const itens = extrairEntregasRecentesStatusMd(md, 28);
    assert.equal(itens.length, 1);
    assert.equal(itens[0].tituloBruto, "Unificação do Mercado Pago");
    assert.equal(
      itens[0].resumoBruto,
      "Config do Mercado Pago movida para dentro de Pix e formas de pagamento.",
    );
  });

  it("classifica corretamente entregas reais de uso e de sistema", () => {
    assert.equal(
      classificarCategoriaEntrega("Ilha flutuante retrátil na barra inferior mobile"),
      "uso",
    );
    assert.equal(
      classificarCategoriaEntrega("Modo 2 Goleiros Fixos, troca de lados e controle de Ranking"),
      "uso",
    );
    assert.equal(
      classificarCategoriaEntrega("Varredura completa das 124 rotas e compactação real de ordem"),
      "sistema",
    );
    assert.equal(
      classificarCategoriaEntrega("Leitura de mensagens temporárias (ephemeralMessage) nos comandos do bot"),
      "sistema",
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
    assert.ok(!res.descricaoUsuario.endsWith("..."));
    assert.ok(!res.descricaoUsuario.endsWith("…"));
    assert.ok(/[.!?]$/.test(res.descricaoUsuario));
    assert.ok(res.tituloUsuario.length <= 65);
    assert.ok(res.descricaoUsuario.length <= 145);

    const barra = simplificarSugestaoParaLeigo(
      'Ilha flutuante retrátil ("Liquid Glass") na barra inferior mobile',
      "Transformada a barra inferior mobile em ilha flutuante retrátil.",
    );
    assert.match(barra.tituloUsuario, /barra de menus flutuante/i);
    assert.ok(!/liquid glass/i.test(barra.tituloUsuario));
  });

  it("agrupa entregas similares mantendo apenas a mais recente", () => {
    const unicas = deduplicarEntregasSimilares([
      {
        id: "1",
        tituloBruto: "Fase 3 — Pix Direto no Mercado Pago",
        resumoBruto: "Pagamento automático com baixa na hora.",
        categoriaSugerida: "uso",
        areaSistema: "Pagamentos",
      },
      {
        id: "2",
        tituloBruto: "Fase 3 — Pix Automático Mercado Pago",
        resumoBruto: "Versão anterior.",
        categoriaSugerida: "uso",
        areaSistema: "Pagamentos",
      },
      {
        id: "3",
        tituloBruto: "Regras da Partida em Configurações",
        resumoBruto: "Tudo no mesmo lugar.",
        categoriaSugerida: "uso",
        areaSistema: "Partidas",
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
    assert.equal(
      inferirCaminhoMenuLocal("Ilha flutuante na barra inferior mobile").caminhoMenu,
      "Início",
    );
    assert.equal(
      inferirCaminhoMenuLocal("Modo 2 Goleiros Fixos").caminhoMenu,
      "Partidas",
    );
  });

  it("condensa itens de sistema em resumo amigável sem termos técnicos", () => {
    const um = montarResumoSistemaSemJargao([
      {
        id: "s1",
        tituloUsuario: "Blindagem nas rotas de Partidas",
        descricaoUsuario: "Adicionado try/catch e migration incremental.",
        caminhoMenu: "Partidas",
        publicoAlvo: "jogadores",
        categoria: "sistema",
        areaSistema: "Partidas",
        selecionadoPadrao: false,
      },
    ]);
    assert.ok(um);
    assert.equal(um.categoria, "sistema");
    assert.match(um.mensagem, /Partidas/);
    assert.ok(!/try\/catch|migration|rotas|hmac|rls|sql/i.test(um.mensagem));

    const varios = montarResumoSistemaSemJargao([
      {
        id: "s1",
        tituloUsuario: "Blindagem de Partidas",
        descricaoUsuario: "Erro do banco corrigido.",
        caminhoMenu: "Partidas",
        publicoAlvo: "jogadores",
        categoria: "sistema",
        areaSistema: "Partidas",
        selecionadoPadrao: false,
      },
      {
        id: "s2",
        tituloUsuario: "Varredura 124 rotas",
        descricaoUsuario: "Compactação real de ordem e Pix.",
        caminhoMenu: "Lista",
        publicoAlvo: "jogadores",
        categoria: "sistema",
        areaSistema: "Lista",
        selecionadoPadrao: false,
      },
      {
        id: "s3",
        tituloUsuario: "Hardening webhook",
        descricaoUsuario: "Fail-closed.",
        caminhoMenu: "Mais > Gestão > Configurações",
        publicoAlvo: "gestao",
        categoria: "sistema",
        areaSistema: "Pagamentos",
        selecionadoPadrao: false,
      },
    ]);
    assert.ok(varios);
    assert.match(varios.mensagem, /Partidas, Lista e Pagamentos/);
    assert.ok(!/124|rotas|webhook|hmac|fail-closed|hardening|migration/i.test(varios.mensagem));
  });

  it("quebra automaticamente em mais publicações quando fica extenso ou mistura uso e sistema", () => {
    const publicacoes = montarPublicacoesNovidadeSelecionada([
      {
        id: "u1",
        tituloUsuario: "Nova barra de menus flutuante",
        descricaoUsuario: "A barra de navegação no celular agora fica flutuando e recolhe ao rolar a página para dar mais espaço.",
        caminhoMenu: "Início",
        publicoAlvo: "jogadores",
        categoria: "uso",
        selecionadoPadrao: true,
      },
      {
        id: "u2",
        tituloUsuario: "Modo 2 Goleiros Fixos",
        descricaoUsuario: "Quando houver 2 goleiros em rodadas de 3 ou mais times, eles ficam fixos e você escolhe a regra do ranking.",
        caminhoMenu: "Partidas",
        publicoAlvo: "jogadores",
        categoria: "uso",
        selecionadoPadrao: true,
      },
      {
        id: "u3",
        tituloUsuario: "Pix automático Mercado Pago",
        descricaoUsuario: "Quando ativado no grupo, substitui o envio manual de comprovante com baixa automática na hora do pagamento.",
        caminhoMenu: "Minha inscrição",
        publicoAlvo: "jogadores",
        categoria: "uso",
        selecionadoPadrao: true,
      },
      {
        id: "u4",
        tituloUsuario: "Novo visual sem internet",
        descricaoUsuario: "Tela de falta de internet atualizada seguindo o tema claro ou escuro do aplicativo com botão de reconectar.",
        caminhoMenu: "Início",
        publicoAlvo: "jogadores",
        categoria: "uso",
        selecionadoPadrao: true,
      },
      {
        id: "s1",
        tituloUsuario: "Blindagem nas rotas de Partidas",
        descricaoUsuario: "Ajuste interno.",
        caminhoMenu: "Partidas",
        publicoAlvo: "jogadores",
        categoria: "sistema",
        areaSistema: "Partidas",
        selecionadoPadrao: false,
      },
    ]);

    assert.equal(publicacoes.length, 3);
    assert.equal(publicacoes[0].categoria, "uso");
    assert.match(publicacoes[0].titulo, /Parte 1\/2/);
    assert.equal(publicacoes[1].categoria, "uso");
    assert.equal(publicacoes[2].categoria, "sistema");
    assert.match(publicacoes[2].titulo, /segurança e estabilidade/i);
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
        categoria: "uso",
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
        categoria: "uso",
        selecionadoPadrao: true,
      },
      {
        id: "2",
        tituloUsuario: "Menu Feedback",
        descricaoUsuario: "Envie sugestões direto pelo app.",
        caminhoMenu: "Mais > Feedback",
        publicoAlvo: "jogadores",
        categoria: "uso",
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

  it("gera sugestão curta de Web Push sem flood para 1 ou várias publicações", () => {
    const push1 = sugerirTextoPushNovidade([
      {
        titulo: "Nova barra de menus flutuante",
        mensagem:
          "Início: A barra de navegação no celular agora fica flutuando e recolhe ao rolar a página para dar mais espaço na tela.",
      },
    ]);
    assert.ok(push1.titulo.startsWith("✨ "));
    assert.ok(push1.titulo.length <= 60);
    assert.ok(push1.mensagem.length <= 130);
    assert.ok(!push1.mensagem.includes("...") && !push1.mensagem.includes("…"));

    const pushVarios = sugerirTextoPushNovidade([
      { titulo: "Novidades (Parte 1/2)", mensagem: "Item A\nItem B" },
      { titulo: "Novidades (Parte 2/2)", mensagem: "Item C" },
      { titulo: "Melhorias de segurança", mensagem: "Estabilidade." },
    ]);
    assert.equal(pushVarios.titulo, "✨ 3 novidades fresquinhas no app!");
    assert.match(pushVarios.mensagem, /Toque para conferir!/);
    assert.ok(!pushVarios.mensagem.includes("...") && !pushVarios.mensagem.includes("…"));
  });

  it("converte data e hora local de Brasília para ISO UTC corretamente", () => {
    const iso = converterDataHoraFusoParaIso("2026-12-31", "09:30");
    assert.equal(iso, "2026-12-31T12:30:00.000Z");
    assert.equal(converterDataHoraFusoParaIso("2026-12-31", "99:00"), null);
    assert.equal(converterDataHoraFusoParaIso("31/12/2026", "09:30"), null);
  });
});
