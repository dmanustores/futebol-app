import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BOT_MENSAGENS_BOLEIRAS,
  MAX_VARIANTES_MENSAGEM_BOT,
  normalizarPlanoGrupo,
  PIX_MENSAGENS,
  planoPermiteBotWhatsapp,
  planoPermiteEditarMensagensBot,
  planoUsaMensagensBoleiras,
  selecionarFraseBoasVindas,
  sortearVarianteSemRepetir,
  tomDoPlano,
} from "../../src/domain/mensagens-catalogo.ts";

describe("Catálogo de mensagens e regras de planos (Free / Basic / Pro)", () => {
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
    assert.equal(planoPermiteEditarMensagensBot("pro"), true);
    assert.equal(tomDoPlano("pro"), "boleiro");

    // Compatibilidade retroativa caso algum grupo tenha "ultra" salvo no banco
    assert.equal(normalizarPlanoGrupo("ultra"), "pro");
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
      PIX_MENSAGENS.pixAgendado("padrao").includes(
        "Comprovantes de Pix agendado",
      ),
    );
    assert.ok(
      PIX_MENSAGENS.pixAgendado("boleiro").includes("Pix agendado é promessa"),
    );
    assert.ok(PIX_MENSAGENS.codigoDuplicado("boleiro").includes("calote"));
  });

  it("permite até 5 variações personalizadas sem repetir no sorteio", () => {
    assert.equal(MAX_VARIANTES_MENSAGEM_BOT, 5);
    const custom = ["Frase 1", "Frase 2", "Frase 3", "Frase 4", "Frase 5"];
    for (let i = 0; i < 25; i++) {
      const escolhida = sortearVarianteSemRepetir(custom, "Frase 3");
      assert.notEqual(escolhida, "Frase 3");
      assert.ok(custom.includes(escolhida));
    }
  });

  it("seleciona frase de boas-vindas conforme plano e variações customizadas", () => {
    assert.ok(BOT_MENSAGENS_BOLEIRAS.boas_vindas.length >= 3);
    const padrao = "Frase padrão fixa";
    assert.equal(
      selecionarFraseBoasVindas({
        plano: "free",
        variantesCustom: ["Custom 1"],
        frasePadrao: padrao,
      }),
      padrao,
    );
    assert.equal(
      selecionarFraseBoasVindas({
        plano: "basic",
        variantesCustom: ["Custom 1"],
        frasePadrao: padrao,
      }),
      padrao,
    );
    const boleira = selecionarFraseBoasVindas({
      plano: "pro",
      frasePadrao: padrao,
      randomFn: () => 0,
    });
    assert.equal(boleira, BOT_MENSAGENS_BOLEIRAS.boas_vindas[0]);

    const custom = selecionarFraseBoasVindas({
      plano: "pro",
      variantesCustom: ["Bem-vindo ao {grupo}!"],
      frasePadrao: padrao,
    });
    assert.equal(custom, "Bem-vindo ao {grupo}!");
  });
});
