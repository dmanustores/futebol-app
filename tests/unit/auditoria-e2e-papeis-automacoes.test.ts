import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  avaliarAquecimentoOuPreAbertura,
  avaliarAvisoListaCompletaDiaJogo,
  avaliarLembretePagamento,
  avaliarLembreteVagasAbertas,
} from "../../src/domain/lembrete-vagas.ts";
import {
  processarRemocoesEPromocoes,
  type InscricaoDominio,
} from "../../src/domain/inscricao.ts";
import {
  ehStatusPagamentoConfirmadoNaPromocao,
  ehStatusPagamentoRegular,
  podeTrocarFormaPagamento,
} from "../../src/domain/pagamento.ts";
import {
  calcularClassificacaoDia,
  decidirProximaPartida,
  obterProximoDesafiante,
} from "../../src/domain/partidas.ts";
import {
  aplicarCascataHierarquia,
  aplicarPresetFiscal,
  criarPermissoesPadrao,
  resolverPermissoesGrupo,
  temAcessoTelaConfiguracoes,
  temAcessoTelaFinanceiro,
  temAcessoTelaMembros,
  temAcessoTelaPresenca,
  temAcessoTelaSorteio,
  temAlgumaPermissaoGestao,
  temPermissaoGestao,
  temVisibilidadeJogador,
} from "../../src/domain/permissoes.ts";
import { obterTimesAtivos } from "../../src/domain/sorteio/tipos.ts";
import { calcularEstatisticasRodadaJogo } from "../../src/domain/estatisticas.ts";
import { mascararTelefoneDigitacao } from "../../src/lib/telefone.ts";

function ler(rel: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
}

describe("Auditoria E2E — Matriz de papéis e isolamento multi-grupo", () => {
  it("valida JOGADOR, FISCAL (3 presets), ADM, SUPERADMIN e modoJogadorSimulado", () => {
    const padrao = criarPermissoesPadrao();

    const jogador = {
      isSuperadmin: false,
      papelAdm: false,
      papelFiscal: false,
      permissoes: padrao,
    };
    assert.equal(temAlgumaPermissaoGestao(jogador), false);
    assert.equal(temAcessoTelaConfiguracoes(jogador), false);
    assert.equal(temAcessoTelaFinanceiro(jogador), false);
    assert.equal(temAcessoTelaMembros(jogador), false);
    assert.equal(temAcessoTelaPresenca(jogador), false);
    assert.equal(temAcessoTelaSorteio(jogador), false);
    assert.equal(temVisibilidadeJogador(jogador, "jog.ranking"), true);

    // Fiscal com preset "so_campo"
    const permsSoCampo = {
      ...padrao,
      fiscal: aplicarPresetFiscal(padrao.adm, "so_campo"),
    };
    const fiscalCampo = {
      isSuperadmin: false,
      papelAdm: false,
      papelFiscal: true,
      permissoes: permsSoCampo,
    };
    assert.equal(temAlgumaPermissaoGestao(fiscalCampo), true);
    assert.equal(temAcessoTelaSorteio(fiscalCampo), true);
    assert.equal(temAcessoTelaConfiguracoes(fiscalCampo), true); // cfg.convidados
    assert.equal(temAcessoTelaFinanceiro(fiscalCampo), false);
    assert.equal(temAcessoTelaMembros(fiscalCampo), false);
    assert.equal(temAcessoTelaPresenca(fiscalCampo), false);

    // Fiscal com preset "somente_leitura"
    const permsLeitura = {
      ...padrao,
      fiscal: aplicarPresetFiscal(padrao.adm, "somente_leitura"),
    };
    const fiscalLeitura = {
      isSuperadmin: false,
      papelAdm: false,
      papelFiscal: true,
      permissoes: permsLeitura,
    };
    assert.equal(temAcessoTelaFinanceiro(fiscalLeitura), true);
    assert.equal(temPermissaoGestao(fiscalLeitura, "tela.logs"), true);
    assert.equal(temPermissaoGestao(fiscalLeitura, "fin.aprovar_pix"), false);
    assert.equal(temPermissaoGestao(fiscalLeitura, "lista.controle"), false);
    assert.equal(temAcessoTelaSorteio(fiscalLeitura), false);

    // Cascata: ADM desativa sort.ver_estrelas e tenta manter no Fiscal -> Fiscal perde acesso
    const aposCascata = aplicarCascataHierarquia(
      padrao,
      { adm: { "sort.ver_estrelas": false }, fiscal: { "sort.ver_estrelas": true } },
      "superadmin",
    );
    const fiscalSemEstrelas = {
      isSuperadmin: false,
      papelAdm: false,
      papelFiscal: true,
      permissoes: aposCascata,
    };
    assert.equal(temPermissaoGestao(fiscalSemEstrelas, "sort.ver_estrelas"), false);

    // Superadmin em modo jogador não herda nenhum privilégio de gestão
    const superNoModoJogador = {
      isSuperadmin: true,
      modoJogadorSimulado: true,
      papelAdm: true,
      papelFiscal: true,
      permissoes: padrao,
    };
    assert.equal(temAlgumaPermissaoGestao(superNoModoJogador), false);
    assert.equal(temPermissaoGestao(superNoModoJogador, "fin.caixa"), false);
    assert.equal(temAcessoTelaConfiguracoes(superNoModoJogador), false);

    // Mesmo usuário em dois grupos: ADM no grupo A, Jogador comum no grupo B
    const permsGrupoA = resolverPermissoesGrupo({
      jogador: { "jog.ranking": false },
    });
    const ctxGrupoA = {
      isSuperadmin: false,
      papelAdm: true,
      papelFiscal: false,
      permissoes: permsGrupoA,
    };
    const ctxGrupoB = {
      isSuperadmin: false,
      papelAdm: false,
      papelFiscal: false,
      permissoes: permsGrupoA,
    };
    assert.equal(temAlgumaPermissaoGestao(ctxGrupoA), true);
    assert.equal(temVisibilidadeJogador(ctxGrupoA, "jog.ranking"), true);
    assert.equal(temAlgumaPermissaoGestao(ctxGrupoB), false);
    assert.equal(temVisibilidadeJogador(ctxGrupoB, "jog.ranking"), false);
  });

  it("garante sincronização de menus e /gestao por grupo ativo", () => {
    const appNav = ler("src/components/AppNav.tsx");
    const gestaoHub = ler("app/(app)/gestao/page.tsx");
    const inicioPage = ler("app/(app)/inicio/page.tsx");

    assert.match(appNav, /podeGestaoEfetivo/);
    assert.match(appNav, /temAlgumaPermissaoGestao/);
    assert.match(appNav, /totalPendentesVisivel/);
    assert.match(gestaoHub, /grupoAtivo/);
    assert.match(gestaoHub, /Neste grupo seu acesso é de Jogador/);
    assert.match(inicioPage, /InicioHeroClient/);
  });
});

describe("Auditoria E2E — Fluxos de Mensalista e Crédito", () => {
  it("considera pago, local e mensalista como regulares no sorteio e confirmados na promoção", () => {
    assert.equal(ehStatusPagamentoRegular("pago"), true);
    assert.equal(ehStatusPagamentoRegular("local"), true);
    assert.equal(ehStatusPagamentoRegular("mensalista"), true);
    assert.equal(ehStatusPagamentoRegular("pendente"), false);
    assert.equal(ehStatusPagamentoRegular("contestado"), false);
    assert.equal(ehStatusPagamentoRegular(null), false);

    assert.equal(ehStatusPagamentoConfirmadoNaPromocao("pago"), true);
    assert.equal(ehStatusPagamentoConfirmadoNaPromocao("local"), true);
    assert.equal(ehStatusPagamentoConfirmadoNaPromocao("mensalista"), true);
    assert.equal(ehStatusPagamentoConfirmadoNaPromocao("pendente"), false);
    assert.equal(ehStatusPagamentoConfirmadoNaPromocao("contestado"), false);
  });

  it("bloqueia troca de forma de pagamento para mensalista", () => {
    const bloqueado = podeTrocarFormaPagamento(
      {
        situacao: "ativa",
        tipo: "titular",
        status_pagamento: "mensalista",
        prazo_pagamento: null,
      },
      new Date("2026-12-27T12:00:00Z"),
      new Date("2026-12-28T19:00:00Z"),
    );
    assert.equal(bloqueado, false);

    const rotaForma = ler("app/api/inscricoes/[inscricaoId]/forma-pagamento/route.ts");
    assert.match(rotaForma, /inscricao_mensalista/);
  });

  it("não gera prazo Pix de 10 min ao promover suplente mensalista ou já pago (ex.: crédito)", () => {
    const agora = new Date("2026-12-28T19:05:00Z"); // 16:05 BRT (após prazo 16:00)
    const prazoPadrao = new Date("2026-12-28T19:00:00Z");
    const limitePromocao = new Date("2026-12-28T19:30:00Z");

    const inscricoes: InscricaoDominio[] = [
      {
        id: "t1",
        membro_id: "m1",
        tipo: "titular",
        ordem: 1,
        situacao: "ativa",
        forma_pagamento: "pix",
        status_pagamento: "pendente",
        prazo_pagamento: prazoPadrao.toISOString(),
        promovido_em: null,
        com_advertencia: false,
      },
      {
        id: "t2",
        membro_id: "m2",
        tipo: "titular",
        ordem: 2,
        situacao: "ativa",
        forma_pagamento: "pix",
        status_pagamento: "pendente",
        prazo_pagamento: prazoPadrao.toISOString(),
        promovido_em: null,
        com_advertencia: false,
      },
      {
        id: "s-mensalista",
        membro_id: "m3",
        tipo: "suplente",
        ordem: 1,
        situacao: "ativa",
        forma_pagamento: "pix",
        status_pagamento: "mensalista",
        prazo_pagamento: null,
        promovido_em: null,
        com_advertencia: false,
      },
      {
        id: "s-credito",
        membro_id: "m4",
        tipo: "suplente",
        ordem: 2,
        situacao: "ativa",
        forma_pagamento: "pix",
        status_pagamento: "pago",
        prazo_pagamento: null,
        promovido_em: null,
        com_advertencia: false,
      },
    ];

    const res = processarRemocoesEPromocoes(inscricoes, {
      agora,
      prazoPagamentoPadrao: prazoPadrao,
      limitePromocao,
      maxTitulares: 2,
    });

    assert.equal(res.rebaixadosNaoPagos.length, 2);
    assert.equal(res.promovidos.length, 2);
    for (const p of res.promovidos) {
      assert.equal(p.jaConfirmadoNoLocal, true);
      assert.equal(p.pagamentoLocal, false);
      assert.equal(p.novoPrazoPagamento, null);
    }
  });

  it("valida cobertura de mensalista em sorteio, histórico, lista, perfil, presença e bot", () => {
    const arquivosSorteio = [
      "src/server/sorteio.ts",
      "app/api/jogos/[jogoId]/sorteios/rascunho/route.ts",
      "app/api/jogos/[jogoId]/sorteios/automatico/route.ts",
      "app/api/jogos/[jogoId]/sorteio-atual/route.ts",
      "src/components/SorteioGestaoClient.tsx",
    ];
    for (const arq of arquivosSorteio) {
      assert.match(ler(arq), /ehStatusPagamentoRegular/, `${arq} deve usar ehStatusPagamentoRegular`);
    }

    assert.match(ler("src/components/HistoricoClient.tsx"), /mensalista:\s*\{\s*texto:\s*"Mensalista"/);
    assert.match(ler("app/api/grupos/[grupoId]/historico/route.ts"), /"mensalista"/);
    assert.match(ler("src/components/ListaJogoClient.tsx"), /Mensalista ✓/);
    assert.match(ler("src/components/ListaJogoClient.tsx"), /item\.status_pagamento !== "mensalista"/);
    assert.match(ler("src/components/PerfilGrupoDadosClient.tsx"), /status === "mensalista"/);
    assert.match(ler("src/components/PresencaGestaoClient.tsx"), /t\.status_pagamento === "mensalista"/);
    assert.match(ler("bot/src/comandos.mjs"), /statusPagamento === "mensalista"/);
  });
});

describe("Auditoria E2E — 2, 3 e 4 times (Time D) e Goleiros Fixos", () => {
  it("rotaciona e classifica corretamente 2 times e 4 times com empate saem_os_dois", () => {
    assert.deepEqual([...obterTimesAtivos(2)], ["A", "B"]);
    assert.deepEqual([...obterTimesAtivos(3)], ["A", "B", "C"]);
    assert.deepEqual([...obterTimesAtivos(4)], ["A", "B", "C", "D"]);

    // 2 times: A x B -> sempre B ou A desafiante
    assert.equal(obterProximoDesafiante("A", "B", 2, null, "B"), "B");

    // 4 times com empate saem_os_dois: A x B empatam -> entram C x D
    const empate4 = decidirProximaPartida({
      timeCasa: "A",
      timeVisitante: "B",
      golsCasa: 1,
      golsVisitante: 1,
      timeDefensor: "A",
      regraEmpate: "saem_os_dois",
      quantidadeTimes: 4,
    });
    assert.equal(empate4.vencedor, "empate");
    assert.equal(empate4.saemOsDois, true);
    assert.equal(empate4.proximoCasa, "C");
    assert.equal(empate4.proximoVisitante, "D");

    const classif2 = calcularClassificacaoDia(
      [
        { time_casa: "A", time_visitante: "B", gols_casa: 3, gols_visitante: 1, vencedor: "A" },
      ],
      2,
    );
    assert.equal(classif2.length, 2);

    const classif4 = calcularClassificacaoDia(
      [
        { time_casa: "A", time_visitante: "B", gols_casa: 1, gols_visitante: 1, vencedor: "empate" },
        { time_casa: "C", time_visitante: "D", gols_casa: 0, gols_visitante: 2, vencedor: "D" },
      ],
      4,
    );
    assert.equal(classif4.length, 4);
    assert.equal(classif4[0].time, "D");
    assert.equal(classif4[0].vitorias, 1);

    // Verifica que validação de coletes, encerrar-dia e histórico suportam Time D / quantidadeTimes
    assert.match(ler("app/api/jogos/[jogoId]/partidas/route.ts"), /obterTimesAtivos/);
    assert.match(ler("app/api/jogos/[jogoId]/partidas/encerrar-dia/route.ts"), /\["A", "B", "C", "D"\]/);
    assert.match(ler("src/components/PartidasClient.tsx"), /ultima\.vencedor === "D"/);
    assert.match(
      ler("app/api/grupos/[grupoId]/historico/route.ts"),
      /calcularClassificacaoDia\(partidas, limites\.quantidadeTimes\)/,
    );
  });

  it("consolida gols sofridos corretamente para goleiros FIXO", () => {
    const linhas = calcularEstatisticasRodadaJogo({
      rankingModo: "normal",
      alocacoes: [
        { inscricaoId: "i-gk1", membroId: "m-gk1", time: "FIXO", papel: "goleiro" },
        { inscricaoId: "i-gk2", membroId: "m-gk2", time: "FIXO", papel: "goleiro" },
        { inscricaoId: "i-a1", membroId: "m-a1", time: "A", papel: "linha" },
      ],
      partidasEncerradas: [
        {
          timeCasa: "A",
          timeVisitante: "B",
          golsCasa: 2,
          golsVisitante: 1,
          vencedor: "A",
          goleiroCasaInscricaoId: "i-gk1",
          goleiroVisitanteInscricaoId: "i-gk2",
        },
      ],
      eventos: [],
    });

    const gk1 = linhas.find((l) => l.membroId === "m-gk1");
    const gk2 = linhas.find((l) => l.membroId === "m-gk2");
    assert.equal(gk1?.partidas, 1);
    assert.equal(gk1?.golsSofridos, 1);
    assert.equal(gk2?.partidas, 1);
    assert.equal(gk2?.golsSofridos, 2);
  });
});

describe("Auditoria E2E — Automações programadas, CSRF e webhooks", () => {
  it("valida pré-abertura, lembrete de vagas, pausa com lista completa e cobrança de pagamento", () => {
    const fuso = "America/Sao_Paulo";
    const abertura = new Date("2026-12-25T14:00:00Z"); // Sex 11:00 BRT

    const pre2h = avaliarAquecimentoOuPreAbertura({
      agora: new Date("2026-12-25T12:05:00Z"), // 09:05 BRT
      fuso,
      statusJogo: "agendado",
      dataHoraAbertura: abertura,
      ultimoAquecimentoEm: new Date("2026-12-24T22:00:00Z"),
      ultimoPreAberturaEm: null,
    });
    assert.equal(pre2h.tipo, "pre_abertura_hoje");
    assert.equal(pre2h.marcoPreAbertura, "2h");

    const vagas = avaliarLembreteVagasAbertas({
      agora: new Date("2026-12-26T17:00:00Z"), // Sáb 14:00 BRT
      fuso,
      statusJogo: "aberto",
      dataHoraJogo: new Date("2026-12-28T22:00:00Z"),
      abertoEm: abertura,
      ultimaInscricaoEm: new Date("2026-12-26T13:00:00Z"),
      titularesAtivos: 10,
      maxTitulares: 15,
      ultimoLembreteEnviadoEm: null,
      enviosHoje: 0,
    });
    assert.equal(vagas.deveEnviar, true);
    assert.equal(vagas.vagasRestantes, 5);

    const completa = avaliarAvisoListaCompletaDiaJogo({
      agora: new Date("2026-12-28T13:00:00Z"), // Seg 10:00 BRT
      fuso,
      statusJogo: "aberto",
      dataHoraJogo: new Date("2026-12-28T22:00:00Z"),
      dataHoraPrazoPagamento: new Date("2026-12-28T19:00:00Z"),
      titularesAtivos: 15,
      maxTitulares: 15,
      ultimoAvisoListaCompletaEm: null,
      abertoEm: abertura,
    });
    assert.equal(completa.deveEnviar, true);

    const cobranca = avaliarLembretePagamento({
      agora: new Date("2026-12-28T18:05:00Z"), // Seg 15:05 BRT (1h antes das 16:00)
      statusJogo: "aberto",
      dataHoraPrazoPagamento: new Date("2026-12-28T19:00:00Z"),
      quantidadePendentes: 3,
      ultimoLembretePagamentoEm: null,
    });
    assert.equal(cobranca.deveEnviar, true);
  });

  it("isenta /api/tick e /api/webhooks/mercadopago do CSRF mantendo try/catch nas rotas críticas", () => {
    const proxy = ler("proxy.ts");
    assert.match(proxy, /"\/api\/tick"/);
    assert.match(proxy, /"\/api\/webhooks\/mercadopago"/);

    const rotasNovasBlindadas = [
      "app/api/webhooks/mercadopago/route.ts",
      "app/api/pagamentos/mp/status/route.ts",
      "app/api/grupos/[grupoId]/jogo-atual/route.ts",
      "app/api/jogos/[jogoId]/sorteio-atual/route.ts",
      "app/api/grupos/[grupoId]/config/route.ts",
      "app/api/grupos/[grupoId]/permissoes/route.ts",
    ];
    for (const rota of rotasNovasBlindadas) {
      const c = ler(rota);
      assert.match(c, /\btry\s*\{/, `${rota} deve ter try/catch`);
      assert.match(c, /jsonErro\("erro_interno",\s*500/, `${rota} deve retornar jsonErro 500`);
    }
  });

  it("normaliza máscara de telefone com DDI +55 sem truncar dígitos", () => {
    assert.equal(mascararTelefoneDigitacao("+5514999998888"), "(14) 99999-8888");
    assert.equal(mascararTelefoneDigitacao("5514999998888"), "(14) 99999-8888");
  });
});
