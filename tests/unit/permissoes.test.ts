import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  aplicarCascataHierarquia,
  criarPermissoesPadrao,
  resolverPermissoesGrupo,
  temPermissaoGestao,
  temVisibilidadeJogador,
} from "../../src/domain/permissoes.ts";

describe("Domínio de Permissões e Acessos", () => {
  it("retorna padrões esperados quando config.permissoes não existe", () => {
    const perms = resolverPermissoesGrupo(undefined);
    assert.equal(perms.adm["cfg.dados"], true);
    assert.equal(perms.adm["fin.contestar_estornar"], true);
    assert.equal(perms.fiscal["cfg.dados"], false);
    assert.equal(perms.fiscal["cfg.convidados"], true);
    assert.equal(perms.fiscal["sort.gerar"], true);
    assert.equal(perms.jogador["jog.ranking"], true);
    // Garante que a regra de estrelas para jogador não existe
    assert.equal("jog.estrelas_times" in perms.jogador, false);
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
        fiscal: { "fin.contestar_estornar": true, "lista.promover": false },
      },
      "adm",
    );

    assert.equal(tentativaAdm.adm["fin.contestar_estornar"], false);
    assert.equal(tentativaAdm.fiscal["fin.contestar_estornar"], false);
    assert.equal(tentativaAdm.fiscal["lista.promover"], false);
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
        fiscal: { "cfg.dados": true }, // Fiscal não pode alterar regras de Fiscal
        jogador: { "jog.ranking": false },
      },
      "fiscal",
    );

    assert.equal(editadoPorFiscal.fiscal["cfg.dados"], false);
    assert.equal(editadoPorFiscal.jogador["jog.ranking"], false);
  });

  it("respeita modoJogadorSimulado e cascata em temPermissaoGestao / temVisibilidadeJogador", () => {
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
});
