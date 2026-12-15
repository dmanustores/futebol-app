import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CANAL_PRIVACIDADE_TELEFONE,
  CONTROLADOR_LGPD,
  VERSAO_TERMO_LGPD,
  montarPacoteExportacaoLgpd,
  nomeArquivoExportacaoLgpd,
  verificarTermoAtualizado,
} from "../../src/domain/lgpd.ts";

describe("Domínio LGPD (termo, DSAR e metadados)", () => {
  it("identifica corretamente termo não aceito, legado, desatualizado e atualizado", () => {
    assert.deepEqual(verificarTermoAtualizado(null, null), {
      aceito: false,
      versaoAtualizada: false,
    });

    assert.deepEqual(
      verificarTermoAtualizado("2026-01-10T10:00:00.000Z", null),
      {
        aceito: true,
        versaoAtualizada: false,
      },
    );

    assert.deepEqual(
      verificarTermoAtualizado("2026-01-10T10:00:00.000Z", "2026-01-v1"),
      {
        aceito: true,
        versaoAtualizada: false,
      },
    );

    assert.deepEqual(
      verificarTermoAtualizado("2026-12-15T12:00:00.000Z", VERSAO_TERMO_LGPD),
      {
        aceito: true,
        versaoAtualizada: true,
      },
    );
  });

  it("monta pacote DSAR completo sem vazar campos sensíveis ou internos", () => {
    const entradaComExtras = {
      geradoEm: "2026-12-15T14:30:00.000Z",
      usuario: {
        id: "user-1",
        nome: "João Silva",
        telefone: "14999990000",
        email: "joao@exemplo.com",
        status: "ativo",
        aceitou_termo_em: "2026-12-15T14:00:00.000Z",
        termo_versao: VERSAO_TERMO_LGPD,
        google_vinculado: true,
        criado_em: "2026-10-01T10:00:00.000Z",
        senha_hash: "$2b$10$segredo",
        google_id: "google-sub-123",
        token_hash: "sha256-segredo",
      } as never,
      vinculos: [
        {
          id: "mem-1",
          grupo_id: "grp-1",
          grupo_nome: "Pelada de Quinta",
          apelido: "Joãozera",
          posicao: "linha",
          status: "ativo",
          mostrar_no_ranking: true,
          numero_camisa: 10,
          criado_em: "2026-10-01T10:00:00.000Z",
        },
      ],
      inscricoes: [
        {
          id: "ins-1",
          jogo_id: "jog-1",
          grupo_nome: "Pelada de Quinta",
          data_jogo: "2026-12-17T22:00:00.000Z",
          status_jogo: "aberto",
          tipo: "titular",
          situacao: "ativa",
          forma_pagamento: "pix",
          status_pagamento: "pago",
          presenca: null,
          criado_em: "2026-12-14T11:00:00.000Z",
        },
      ],
      pagamentos: [
        {
          id: "pag-1",
          inscricao_id: "ins-1",
          valor: 25,
          codigo_transacao: "E12345678202612141100abcdef12345",
          data_hora_pix: "2026-12-14T11:02:00.000Z",
          contestado: false,
          estornado: false,
          criado_em: "2026-12-14T11:02:10.000Z",
          comprovante_path: "comprovantes/privado.png",
        } as never,
      ],
      creditos: [],
      estatisticas: [],
      feedbacks: [
        {
          id: "fb-1",
          tipo: "sugestao",
          mensagem: "Gostei da tela nova",
          status: "novo",
          criado_em: "2026-12-10T10:00:00.000Z",
          print_path: "feedbacks/user-1/print.jpg",
        } as never,
      ],
      dispositivosPushAtivos: 2,
    };

    const pacote = montarPacoteExportacaoLgpd(entradaComExtras);
    const serializado = JSON.stringify(pacote);

    assert.equal(pacote.metadados.controlador, CONTROLADOR_LGPD);
    assert.equal(pacote.metadados.canal_privacidade, CANAL_PRIVACIDADE_TELEFONE);
    assert.equal(pacote.metadados.versao_termo_atual, VERSAO_TERMO_LGPD);
    assert.equal(pacote.titular.google_vinculado, true);
    assert.equal(pacote.notificacoes_push.dispositivos_ativos, 2);

    assert.equal(serializado.includes("senha_hash"), false);
    assert.equal(serializado.includes("google-sub-123"), false);
    assert.equal(serializado.includes("token_hash"), false);
    assert.equal(serializado.includes("comprovante_path"), false);
    assert.equal(serializado.includes("print_path"), false);
  });

  it("formata corretamente o nome do arquivo JSON de exportação", () => {
    const dt = new Date("2026-12-15T14:00:00.000Z");
    assert.equal(
      nomeArquivoExportacaoLgpd(dt),
      "peneira-fc-meus-dados-2026-12-15.json",
    );
  });
});
