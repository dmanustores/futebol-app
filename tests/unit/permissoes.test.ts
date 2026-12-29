import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  aplicarCascataHierarquia,
  aplicarPresetFiscal,
  criarPermissoesPadrao,
  formatarResponsaveisPermissao,
  obterVisibilidadePapeisPermissao,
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
import { sanitizarAvaliacaoPorPermissao } from "../../src/domain/sorteio/tipos.ts";

describe("Domínio de Permissões e Acessos", () => {
  it("retorna padrões esperados quando config.permissoes não existe", () => {
    const perms = resolverPermissoesGrupo(undefined);
    assert.equal(perms.adm["cfg.grupo"], true);
    assert.equal(perms.adm["grupo.convidar"], true);
    assert.equal(perms.adm["fin.contestar_estornar"], true);
    assert.equal(perms.fiscal["cfg.grupo"], false);
    assert.equal(perms.fiscal["grupo.convidar"], true);
    assert.equal(perms.fiscal["cfg.convidados"], true);
    assert.equal(perms.fiscal["sorteio.gerenciar"], true);
    assert.equal(perms.fiscal["lista.controle"], true);
    assert.equal(perms.fiscal["lista.inscritos"], false);
    assert.equal(perms.jogador["jog.ranking"], true);
    // Garante que a regra de estrelas para jogador não existe
    assert.equal("jog.estrelas_times" in perms.jogador, false);
  });

  it("migra chaves legadas salvas no banco sem perder configuração existente", () => {
    const legado = resolverPermissoesGrupo({
      fiscal: {
        "tela.pendentes": false,
        "pend.gerenciar": true,
        "tela.sorteio": true,
        "sort.gerar": false,
        "sort.extras_confirmar": false,
        "col.editar": false,
        "col.excluir": false,
        "cfg.dados": true,
        "lista.liberar": false,
        "lista.fechar": false,
        "lista.promover": false,
      },
    });
    assert.equal(legado.fiscal["pend.gerenciar"], false);
    assert.equal(legado.fiscal["sorteio.gerenciar"], false);
    assert.equal(legado.fiscal["col.gerenciar"], false);
    assert.equal(legado.fiscal["cfg.grupo"], true);
    assert.equal(legado.fiscal["lista.controle"], false);
  });

  it("aplica cascata: ADM não pode habilitar no Fiscal algo desativado no ADM pelo Superadmin", () => {
    const base = criarPermissoesPadrao();
    const aposSuperadmin = aplicarCascataHierarquia(
      base,
      { adm: { "fin.contestar_estornar": false } },
      "superadmin",
    );
    assert.equal(aposSuperadmin.adm["fin.contestar_estornar"], false);

    const tentativaAdm = aplicarCascataHierarquia(
      aposSuperadmin,
      {
        adm: { "fin.contestar_estornar": true }, // ADM não pode alterar ADM
        fiscal: { "fin.contestar_estornar": true, "lista.controle": false },
      },
      "adm",
    );

    assert.equal(tentativaAdm.adm["fin.contestar_estornar"], false);
    assert.equal(tentativaAdm.fiscal["fin.contestar_estornar"], false);
    assert.equal(tentativaAdm.fiscal["lista.controle"], false);
  });

  it("permite Fiscal editar apenas visibilidade do Jogador quando cfg.editar_jogador está ativo", () => {
    const base = criarPermissoesPadrao();
    const bloqueado = aplicarCascataHierarquia(
      base,
      { jogador: { "jog.ranking": false } },
      "fiscal",
    );
    assert.equal(bloqueado.jogador["jog.ranking"], true);

    const liberadoParaFiscal = aplicarCascataHierarquia(
      base,
      { fiscal: { "cfg.editar_jogador": true } },
      "adm",
    );
    const editadoPorFiscal = aplicarCascataHierarquia(
      liberadoParaFiscal,
      {
        fiscal: { "cfg.grupo": true }, // Fiscal não pode alterar regras de Fiscal
        jogador: { "jog.ranking": false },
      },
      "fiscal",
    );

    assert.equal(editadoPorFiscal.fiscal["cfg.grupo"], false);
    assert.equal(editadoPorFiscal.jogador["jog.ranking"], false);
  });

  it("aplica perfis rápidos do Fiscal respeitando o teto do ADM", () => {
    const adm = criarPermissoesPadrao().adm;
    adm["part.operar"] = false;
    const soCampo = aplicarPresetFiscal(adm, "so_campo");
    assert.equal(soCampo["lista.controle"], true);
    assert.equal(soCampo["sorteio.gerenciar"], true);
    assert.equal(soCampo["part.operar"], false);
    assert.equal(soCampo["tela.financeiro"], false);

    const leitura = aplicarPresetFiscal(adm, "somente_leitura");
    assert.equal(leitura["tela.financeiro"], true);
    assert.equal(leitura["tela.logs"], true);
    assert.equal(leitura["lista.controle"], false);
  });

  it("respeita modoJogadorSimulado, temAlgumaPermissaoGestao e cascata", () => {
    const perms = criarPermissoesPadrao();
    perms.adm["fin.caixa"] = false;
    perms.fiscal["fin.caixa"] = true; // mesmo se fiscal tiver true salvo, cascata com adm=false bloqueia
    perms.jogador["jog.ranking"] = false;

    assert.equal(
      temPermissaoGestao(
        { isSuperadmin: true, permissoes: perms },
        "fin.caixa",
      ),
      true,
    );

    assert.equal(
      temPermissaoGestao(
        { isSuperadmin: true, modoJogadorSimulado: true, permissoes: perms },
        "fin.caixa",
      ),
      false,
    );

    assert.equal(
      temPermissaoGestao(
        { papelFiscal: true, permissoes: perms },
        "fin.caixa",
      ),
      false,
    );

    assert.equal(
      temAlgumaPermissaoGestao({ papelFiscal: true, permissoes: perms }),
      true,
    );
    const fiscalZero = aplicarPresetFiscal(perms.adm, "somente_leitura");
    fiscalZero["tela.financeiro"] = false;
    fiscalZero["tela.logs"] = false;
    assert.equal(
      temAlgumaPermissaoGestao({
        papelFiscal: true,
        permissoes: { ...perms, fiscal: fiscalZero },
      }),
      false,
    );

    assert.equal(
      temVisibilidadeJogador({ permissoes: perms }, "jog.ranking"),
      false,
    );

    assert.equal(
      temVisibilidadeJogador(
        { papelAdm: true, permissoes: perms },
        "jog.ranking",
      ),
      true,
    );

    assert.equal(
      temVisibilidadeJogador(
        { isSuperadmin: true, modoJogadorSimulado: true, permissoes: perms },
        "jog.ranking",
      ),
      false,
    );
  });

  it("oculta estrelas e distribuição quando sort.ver_estrelas está desligado para Fiscal", () => {
    const perms = aplicarCascataHierarquia(
      criarPermissoesPadrao(),
      { fiscal: { "sort.ver_estrelas": false } },
      "adm",
    );

    assert.equal(
      temPermissaoGestao({ papelFiscal: true, permissoes: perms }, "sort.ver_estrelas"),
      false,
    );
    assert.equal(
      temPermissaoGestao({ papelAdm: true, permissoes: perms }, "sort.ver_estrelas"),
      true,
    );

    const avaliacao = {
      sorteio: { id: "s1", penalidade_total: 42 },
      alocacoes: [
        { inscricaoId: "i1", estrelas: 5 },
        { inscricaoId: "i2", estrelas: 3 },
      ],
      penalidades: {
        total: 42,
        detalhes: [{ codigo: "E4", descricao: "Diferença", pontos: 25 }],
        somaPorTime: { A: 14, B: 10, C: 12, D: 0 },
      },
    };

    const oculta = sanitizarAvaliacaoPorPermissao(avaliacao, false);
    assert.equal(oculta.penalidades, null);
    assert.equal(oculta.sorteio?.penalidade_total, 0);
    assert.deepEqual(
      oculta.alocacoes.map((a) => a.estrelas),
      [null, null],
    );

    const visivel = sanitizarAvaliacaoPorPermissao(avaliacao, true);
    assert.equal(visivel.penalidades?.total, 42);
    assert.equal(visivel.alocacoes[0].estrelas, 5);
  });

  it("omite Fiscal das mensagens do sorteio quando sortear não está liberado para Fiscal", () => {
    const padrao = criarPermissoesPadrao();
    const visComFiscal = obterVisibilidadePapeisPermissao(padrao, "sorteio.gerenciar");
    assert.deepEqual(visComFiscal, { adm: true, fiscal: true });
    assert.equal(formatarResponsaveisPermissao(visComFiscal), "ADM ou Fiscal");
    assert.equal(
      formatarResponsaveisPermissao(visComFiscal, { fiscalMaiusculo: true }),
      "ADM ou FISCAL",
    );

    const semFiscal = aplicarCascataHierarquia(
      padrao,
      { fiscal: { "sorteio.gerenciar": false } },
      "adm",
    );
    const visSemFiscal = obterVisibilidadePapeisPermissao(
      semFiscal,
      "sorteio.gerenciar",
    );
    assert.deepEqual(visSemFiscal, { adm: true, fiscal: false });
    assert.equal(formatarResponsaveisPermissao(visSemFiscal), "ADM");
    assert.equal(
      formatarResponsaveisPermissao(visSemFiscal, { fiscalMaiusculo: true }),
      "ADM",
    );
  });

  it("separa mem.estrelas de mem.editar e mem.admin e migra grupos legados", () => {
    const padrao = criarPermissoesPadrao();
    assert.equal(padrao.adm["mem.estrelas"], true);
    assert.equal(padrao.fiscal["mem.estrelas"], false);
    assert.equal(padrao.fiscal["mem.editar"], false);
    assert.equal(padrao.fiscal["mem.admin"], false);

    // ADM pode liberar apenas mem.estrelas para o Fiscal sem liberar dados cadastrais nem reset de senha
    const soEstrelas = aplicarCascataHierarquia(
      padrao,
      { fiscal: { "mem.estrelas": true } },
      "adm",
    );
    assert.equal(
      temPermissaoGestao({ papelFiscal: true, permissoes: soEstrelas }, "mem.estrelas"),
      true,
    );
    assert.equal(
      temPermissaoGestao({ papelFiscal: true, permissoes: soEstrelas }, "mem.editar"),
      false,
    );
    assert.equal(
      temPermissaoGestao({ papelFiscal: true, permissoes: soEstrelas }, "mem.admin"),
      false,
    );
    // Mesmo com tela.membros desligado, ter mem.estrelas libera o acesso ao menu/tela de Membros
    assert.equal(
      temAcessoTelaMembros({ papelFiscal: true, permissoes: soEstrelas }),
      true,
    );
    assert.equal(
      temAcessoTelaMembros({ papelFiscal: true, permissoes: padrao }),
      false,
    );

    // Migração legada: grupo antigo com mem.editar=true sem mem.estrelas explícito herda mem.estrelas=true
    const legado = resolverPermissoesGrupo({
      fiscal: { "mem.editar": true },
    });
    assert.equal(legado.fiscal["mem.estrelas"], true);
    assert.equal(legado.fiscal["mem.editar"], true);
  });

  it("libera acesso à tela correspondente sempre que qualquer sub-permissão estiver ativa", () => {
    const padrao = criarPermissoesPadrao();
    const fiscalZero = aplicarPresetFiscal(padrao.adm, "somente_leitura");
    fiscalZero["tela.financeiro"] = false;
    fiscalZero["tela.logs"] = false;
    const baseZero = { ...padrao, fiscal: fiscalZero };

    // Sem nenhuma permissão, Fiscal não acessa nenhuma das telas
    assert.equal(temAcessoTelaFinanceiro({ papelFiscal: true, permissoes: baseZero }), false);
    assert.equal(temAcessoTelaPresenca({ papelFiscal: true, permissoes: baseZero }), false);
    assert.equal(temAcessoTelaSorteio({ papelFiscal: true, permissoes: baseZero }), false);
    assert.equal(temAcessoTelaConfiguracoes({ papelFiscal: true, permissoes: baseZero }), false);

    // Apenas fin.caixa libera acesso ao menu/tela Financeiro
    const soCaixa = { ...baseZero, fiscal: { ...fiscalZero, "fin.caixa": true } };
    assert.equal(temAcessoTelaFinanceiro({ papelFiscal: true, permissoes: soCaixa }), true);

    // Apenas mem.advertencias libera acesso ao menu/tela Presença
    const soAdv = { ...baseZero, fiscal: { ...fiscalZero, "mem.advertencias": true } };
    assert.equal(temAcessoTelaPresenca({ papelFiscal: true, permissoes: soAdv }), true);

    // Apenas col.gerenciar ou sort.estrelas_jogo libera acesso ao menu/tela Sorteio
    const soColetes = { ...baseZero, fiscal: { ...fiscalZero, "col.gerenciar": true } };
    assert.equal(temAcessoTelaSorteio({ papelFiscal: true, permissoes: soColetes }), true);
    const soEstrelasJogo = { ...baseZero, fiscal: { ...fiscalZero, "sort.estrelas_jogo": true } };
    assert.equal(temAcessoTelaSorteio({ papelFiscal: true, permissoes: soEstrelasJogo }), true);

    // Apenas cfg.convidados libera acesso ao menu/tela Configurações
    const soConvidados = { ...baseZero, fiscal: { ...fiscalZero, "cfg.convidados": true } };
    assert.equal(temAcessoTelaConfiguracoes({ papelFiscal: true, permissoes: soConvidados }), true);

    // ADM sempre pode acessar Configurações (aba Permissões), mas nunca no modo jogador simulado
    assert.equal(temAcessoTelaConfiguracoes({ papelAdm: true, permissoes: baseZero }), true);
    assert.equal(
      temAcessoTelaConfiguracoes({
        papelAdm: true,
        modoJogadorSimulado: true,
        permissoes: baseZero,
      }),
      false,
    );
  });
});
