import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  avaliarIdentificacaoPagador,
  chavePixCompativel,
  interpretarTextoComprovantePix,
  normalizarCodigoPix,
  validarAssinaturaArquivoComprovante,
  validarCodigoPixE2E,
  validarJanelaTemporalPix,
} from "../../src/domain/pix.ts";

describe("Validação de Pix (padrão BACEN E2EID e integridade de arquivo)", () => {
  it("aceita código E2EID válido de 32 caracteres e extrai ISPB e data UTC", () => {
    const res = validarCodigoPixE2E("E18236120202612022003s0123456789");
    assert.equal(res.valido, true);
    if (res.valido) {
      assert.equal(res.ispb, "18236120");
      assert.equal(res.dataUtc.toISOString(), "2026-12-02T20:03:00.000Z");
    }
  });

  it("normaliza espaços e 'e' minúsculo inicial no código E2EID", () => {
    const norm = normalizarCodigoPix(" e18236120 202612022003 s0123456789 ");
    assert.equal(norm, "E18236120202612022003s0123456789");
    assert.equal(validarCodigoPixE2E(norm).valido, true);
  });

  it("rejeita texto livre, códigos curtos, sem prefixo E ou com data inexistente", () => {
    assert.equal(validarCodigoPixE2E("1234").valido, false);
    assert.equal(validarCodigoPixE2E("paguei ontem").valido, false);
    // Prefixo errado
    assert.equal(
      validarCodigoPixE2E("X18236120202612022003s0123456789").valido,
      false,
    );
    // Data impossível (31 de fevereiro)
    assert.equal(
      validarCodigoPixE2E("E18236120202602312003s0123456789").valido,
      false,
    );
    // Hora inválida (25:00)
    assert.equal(
      validarCodigoPixE2E("E18236120202612022503s0123456789").valido,
      false,
    );
  });

  it("valida coerência da janela temporal entre data informada, E2EID e jogo", () => {
    const agora = new Date("2026-12-02T20:10:00.000Z");
    const jogo = new Date("2026-12-07T22:00:00.000Z");
    const dataE2E = new Date("2026-12-02T20:03:00.000Z");

    // Coerente
    assert.equal(
      validarJanelaTemporalPix({
        dataInformada: new Date("2026-12-02T20:03:00.000Z"),
        dataE2EUtc: dataE2E,
        dataHoraJogo: jogo,
        agora,
      }).valido,
      true,
    );

    // Data informada no futuro (com E2EID válido): aceita corrigindo pela data oficial e gera alertaAdm
    const resFuturo = validarJanelaTemporalPix({
      dataInformada: new Date("2026-12-03T20:00:00.000Z"),
      dataE2EUtc: dataE2E,
      dataHoraJogo: jogo,
      agora,
    });
    assert.equal(resFuturo.valido, true);
    assert.equal(resFuturo.dataCorrigidaUtc?.toISOString(), dataE2E.toISOString());
    assert.ok(resFuturo.alertaAdm?.includes("futuro"));

    // Data informada diverge mais de 24h do E2EID válido: aceita corrigindo pela data oficial e gera alertaAdm
    const resDivergente = validarJanelaTemporalPix({
      dataInformada: new Date("2026-11-30T10:00:00.000Z"),
      dataE2EUtc: dataE2E,
      dataHoraJogo: jogo,
      agora,
    });
    assert.equal(resDivergente.valido, true);
    assert.equal(resDivergente.dataCorrigidaUtc?.toISOString(), dataE2E.toISOString());
    assert.ok(resDivergente.alertaAdm?.includes("divergiu"));

    // E2EID no futuro continua bloqueado
    assert.equal(
      validarJanelaTemporalPix({
        dataInformada: new Date("2026-12-02T20:03:00.000Z"),
        dataE2EUtc: new Date("2026-12-03T20:00:00.000Z"),
        dataHoraJogo: jogo,
        agora,
      }).valido,
      false,
    );

    // E2EID muito antigo (mais de 21 dias) continua bloqueado
    assert.equal(
      validarJanelaTemporalPix({
        dataInformada: new Date("2026-10-01T10:00:00.000Z"),
        dataE2EUtc: new Date("2026-10-01T10:00:00.000Z"),
        dataHoraJogo: jogo,
        agora,
      }).valido,
      false,
    );
  });

  it("valida magic bytes de JPEG, PNG e PDF e rejeita arquivos falsificados", () => {
    const jpegValido = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
    const pngValido = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
    const pdfValido = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
    const textoRenomeado = new TextEncoder().encode("nao sou uma imagem");

    assert.equal(
      validarAssinaturaArquivoComprovante(jpegValido, "image/jpeg"),
      true,
    );
    assert.equal(
      validarAssinaturaArquivoComprovante(pngValido, "image/png"),
      true,
    );
    assert.equal(
      validarAssinaturaArquivoComprovante(pdfValido, "application/pdf"),
      true,
    );
    assert.equal(
      validarAssinaturaArquivoComprovante(textoRenomeado, "image/jpeg"),
      false,
    );
    assert.equal(
      validarAssinaturaArquivoComprovante(jpegValido, "application/pdf"),
      false,
    );
  });

  it("compara chave Pix do grupo com a extraída do comprovante sem falso negativo", () => {
    const chaveGrupo = "c57d0fdc-72eb-4777-b2e0-1eddbfc1dff5";

    assert.equal(chavePixCompativel(chaveGrupo, chaveGrupo), true);
    assert.equal(chavePixCompativel(chaveGrupo, null), true);
    assert.equal(chavePixCompativel(chaveGrupo, "***.456.789-**"), true);
    assert.equal(
      chavePixCompativel(chaveGrupo, "outro@email.com"),
      false,
    );
    assert.equal(
      chavePixCompativel("+55 (11) 99999-8888", "11999998888"),
      true,
    );
  });

  it("interpreta texto OCR/PDF de comprovante Pix válido e extrai E2EID, valor e data", () => {
    const textoNubank = `
      Comprovante de transferência
      02 DEZ 2026 - 17:03:12
      Valor R$ 13,00
      Tipo de transferência Pix
      Destino: Barber Fut
      ID da transação:
      E1823612020261202
      2003s0123456789
    `;
    const res = interpretarTextoComprovantePix(textoNubank);
    assert.equal(res.eh_comprovante_pix, true);
    assert.equal(res.status, "concluido");
    assert.equal(res.valor, 13);
    assert.equal(res.codigo_valido_e2e, true);
    assert.equal(res.codigo_transacao, "E18236120202612022003s0123456789");
    assert.equal(res.data_hora_iso, "2026-12-02T20:03:12.000Z");
  });

  it("rejeita imagem sem texto, conversa aleatória e identifica Pix agendado", () => {
    const fotoSemTexto = interpretarTextoComprovantePix("  a  ");
    assert.equal(fotoSemTexto.eh_comprovante_pix, false);

    const conversa = interpretarTextoComprovantePix(
      "E aí mano, hoje vai ter futebol às 19h no campo da esquina?",
    );
    assert.equal(conversa.eh_comprovante_pix, false);

    const agendado = interpretarTextoComprovantePix(`
      Comprovante de Pix agendado
      Agendado para 07/12/2026 16:00
      Valor R$ 13,00
      Recebedor: Barber Fut
    `);
    assert.equal(agendado.eh_comprovante_pix, true);
    assert.equal(agendado.status, "agendado");
  });

  it("gera alerta ao ADM quando comprovante não identifica o pagador ou pagador difere do jogador", () => {
    // Pagador bate com o nome cadastrado mesmo usando apelido
    const ok = avaliarIdentificacaoPagador({
      pagadorComprovante: "GUSTAVO HENRIQUE SILVA",
      nomeJogador: "Gustavo Silva",
      apelidoJogador: "Guty",
    });
    assert.equal(ok.identificado, true);
    assert.equal(ok.alertaAdm, null);

    // Comprovante sem nome do pagador (ex.: print cortado)
    const semPagador = avaliarIdentificacaoPagador({
      pagadorComprovante: null,
      nomeJogador: "Gustavo Silva",
      apelidoJogador: "Guty",
    });
    assert.equal(semPagador.identificado, false);
    assert.match(semPagador.alertaAdm ?? "", /sem nome do pagador/i);

    // Terceiro pagando pelo jogador
    const terceiro = avaliarIdentificacaoPagador({
      pagadorComprovante: "MARIA APARECIDA OLIVEIRA",
      nomeJogador: "Gustavo Silva",
      apelidoJogador: "Guty",
    });
    assert.equal(terceiro.identificado, false);
    assert.match(terceiro.alertaAdm ?? "", /não corresponde ao jogador/i);
  });
});
