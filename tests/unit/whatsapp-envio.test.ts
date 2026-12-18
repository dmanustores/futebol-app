import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  classificarErroWhatsapp,
  executarEnvioWhatsappComRetry,
} from "../../src/domain/whatsapp-envio.ts";

describe("classificarErroWhatsapp", () => {
  it("marca timeout e erro de rede como recuperáveis sem reconexão", () => {
    const c1 = classificarErroWhatsapp(
      "Tempo esgotado ao conectar no servidor do bot.",
    );
    assert.equal(c1.recuperavel, true);
    assert.equal(c1.precisaReconectar, false);
    assert.ok(c1.esperaMs > 0);

    const c2 = classificarErroWhatsapp("Servidor do bot retornou HTTP 502.");
    assert.equal(c2.recuperavel, true);
    assert.equal(c2.precisaReconectar, false);
  });

  it("solicita reconexão quando instância ainda não conectou ou desconectou", () => {
    const c1 = classificarErroWhatsapp(
      "Este grupo ainda não conectou um número de WhatsApp.",
    );
    assert.equal(c1.recuperavel, true);
    assert.equal(c1.precisaReconectar, true);

    const c2 = classificarErroWhatsapp("Bot não está conectado ao WhatsApp.");
    assert.equal(c2.recuperavel, true);
    assert.equal(c2.precisaReconectar, true);
  });

  it("não marca erros permanentes de validação como recuperáveis", () => {
    const c = classificarErroWhatsapp("ID do grupo WhatsApp inválido.");
    assert.equal(c.recuperavel, false);
    assert.equal(c.precisaReconectar, false);
  });
});

describe("executarEnvioWhatsappComRetry", () => {
  it("tenta novamente após erro transitório e sucede na segunda tentativa", async () => {
    let tentativas = 0;
    let esperouMs = 0;
    let reconectou = 0;

    const res = await executarEnvioWhatsappComRetry({
      enviar: async () => {
        tentativas += 1;
        if (tentativas === 1) {
          return {
            ok: false,
            erro: "Tempo esgotado ao conectar no servidor do bot.",
          };
        }
        return { ok: true };
      },
      reconectar: async () => {
        reconectou += 1;
      },
      aguardar: async (ms) => {
        esperouMs += ms;
      },
    });

    assert.equal(res.ok, true);
    assert.equal(res.tentativas, 2);
    assert.equal(reconectou, 0);
    assert.equal(esperouMs, 2500);
  });

  it("aciona reconexão antes de tentar novamente quando bot está desconectado", async () => {
    let tentativas = 0;
    let reconectou = 0;

    const res = await executarEnvioWhatsappComRetry({
      enviar: async () => {
        tentativas += 1;
        if (tentativas === 1) {
          return { ok: false, erro: "Bot não está conectado ao WhatsApp." };
        }
        return { ok: true };
      },
      reconectar: async () => {
        reconectou += 1;
      },
      aguardar: async () => {},
    });

    assert.equal(res.ok, true);
    assert.equal(res.tentativas, 2);
    assert.equal(reconectou, 1);
  });

  it("não tenta novamente em erro permanente e retorna o erro", async () => {
    let tentativas = 0;
    const res = await executarEnvioWhatsappComRetry({
      enviar: async () => {
        tentativas += 1;
        return { ok: false, erro: "ID do grupo WhatsApp inválido." };
      },
      aguardar: async () => {},
    });

    assert.equal(res.ok, false);
    assert.equal(res.tentativas, 1);
    assert.equal(res.erro, "ID do grupo WhatsApp inválido.");
  });
});
