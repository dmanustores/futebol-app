import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BOT_MENSAGENS_BOLEIRAS,
  PIX_MENSAGENS,
  planoPermiteBotWhatsapp,
  planoPermiteEditarMensagensBot,
  planoUsaMensagensBoleiras,
  sortearVarianteSemRepetir,
  tomDoPlano,
} from "../../src/domain/mensagens-catalogo.ts";

describe("Catálogo de mensagens e regras de planos (Free / Basic / Pro / Ultra)", () => {
  it("aplica corretamente as permissões de cada plano", () => {
    assert.equal(planoPermiteBotWhatsapp("free"), false);
    assert.equal(planoUsaMensagensBoleiras("free"), false);
    assert.equal(planoPermiteEditarMensagensBot("free"), false);
    assert.equal(tomDoPlano("free"), "padrao");

    assert.equal(planoPermiteBotWhatsapp("basic"), true);
    assert.equal(planoUsaMensagensBoleiras("basic"), false);
    assert.equal(planoPermiteEditarMensagensBot("basic"), false);
    assert.equal(tomDoPlano("basic"), "padrao");

    assert.equal(planoPermiteBotWhatsapp("pro"), true);
    assert.equal(planoUsaMensagensBoleiras("pro"), true);
    assert.equal(planoPermiteEditarMensagensBot("pro"), false);
    assert.equal(tomDoPlano("pro"), "boleiro");

    assert.equal(planoPermiteBotWhatsapp("ultra"), true);
    assert.equal(planoUsaMensagensBoleiras("ultra"), true);
    assert.equal(planoPermiteEditarMensagensBot("ultra"), true);
    assert.equal(tomDoPlano("ultra"), "boleiro");
  });

  it("sorteia variante boleira sem repetir a última mensagem enviada", () => {
    const variantes = BOT_MENSAGENS_BOLEIRAS.lista_aberta;
    const ultima = variantes[0];
    for (let i = 0; i < 20; i++) {
      const escolhida = sortearVarianteSemRepetir(variantes, ultima);
      assert.notEqual(escolhida, ultima);
      assert.ok(variantes.includes(escolhida));
    }
  });

  it("retorna mensagens de Pix no tom correto (padrão vs boleiro)", () => {
    assert.ok(
      PIX_MENSAGENS.pixAgendado("padrao").includes("Comprovantes de Pix agendado"),
    );
    assert.ok(
      PIX_MENSAGENS.pixAgendado("boleiro").includes("Pix agendado é promessa"),
    );
    assert.ok(
      PIX_MENSAGENS.codigoDuplicado("boleiro").includes("calote"),
    );
  });
});
