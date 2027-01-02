import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  classificarErroWhatsapp,
  deveFazerKeepAliveBot,
  ehStatusHttpTransitorioBot,
  executarConsultaBotComRetry,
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

    const c3 = classificarErroWhatsapp("Connection Closed");
    assert.equal(c3.recuperavel, true);
    assert.equal(c3.precisaReconectar, false);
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
    let esperouMs = 0;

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
      aguardar: async (ms) => {
        esperouMs += ms;
      },
    });

    assert.equal(res.ok, true);
    assert.equal(res.tentativas, 2);
    assert.equal(reconectou, 1);
    assert.equal(esperouMs, 5000);
  });

  it("não tenta novamente em erro permanente e retorna o erro", async () => {
    const res = await executarEnvioWhatsappComRetry({
      enviar: async () => {
        return { ok: false, erro: "ID do grupo WhatsApp inválido." };
      },
      aguardar: async () => {},
    });

    assert.equal(res.ok, false);
    assert.equal(res.tentativas, 1);
    assert.equal(res.erro, "ID do grupo WhatsApp inválido.");
  });
});

describe("ehStatusHttpTransitorioBot e executarConsultaBotComRetry", () => {
  it("reconhece 502, 503 e 504 como status transitórios do servidor do bot", () => {
    assert.equal(ehStatusHttpTransitorioBot(502), true);
    assert.equal(ehStatusHttpTransitorioBot(503), true);
    assert.equal(ehStatusHttpTransitorioBot(504), true);
    assert.equal(ehStatusHttpTransitorioBot(400), false);
    assert.equal(ehStatusHttpTransitorioBot(401), false);
    assert.equal(ehStatusHttpTransitorioBot(404), false);
  });

  it("repete consulta GET quando ocorre erro transitório (ex.: HTTP 502) e retorna sucesso na segunda tentativa", async () => {
    let tentativas = 0;
    let esperouMs = 0;

    const res = await executarConsultaBotComRetry({
      consultar: async () => {
        tentativas += 1;
        if (tentativas === 1) {
          return {
            ok: false,
            erro: "Servidor do bot retornou HTTP 502.",
            transitorio: true,
          };
        }
        return { ok: true, dados: { conectado: true } };
      },
      aguardar: async (ms) => {
        esperouMs += ms;
      },
      esperaMs: 1200,
    });

    assert.equal(res.ok, true);
    if (res.ok) {
      assert.deepEqual(res.dados, { conectado: true });
    }
    assert.equal(tentativas, 2);
    assert.equal(esperouMs, 1200);
  });

  it("não repete consulta GET quando o erro não é transitório", async () => {
    let tentativas = 0;

    const res = await executarConsultaBotComRetry({
      consultar: async () => {
        tentativas += 1;
        return {
          ok: false,
          erro: "Bot de WhatsApp não configurado no servidor.",
          transitorio: false,
        };
      },
      aguardar: async () => {},
    });

    assert.equal(res.ok, false);
    assert.equal(tentativas, 1);
  });
});

describe("deveFazerKeepAliveBot", () => {
  it("pausa keep-alive entre 00:00 e 04:59 BRT e ativa entre 05:00 e 23:59 BRT", () => {
    // 00:00 BRT = 03:00 UTC
    assert.equal(deveFazerKeepAliveBot(new Date("2027-01-02T03:00:00.000Z")), false);
    // 04:59 BRT = 07:59 UTC
    assert.equal(deveFazerKeepAliveBot(new Date("2027-01-02T07:59:00.000Z")), false);
    // 05:00 BRT = 08:00 UTC
    assert.equal(deveFazerKeepAliveBot(new Date("2027-01-02T08:00:00.000Z")), true);
    // 23:59 BRT = 02:59 UTC do dia seguinte
    assert.equal(deveFazerKeepAliveBot(new Date("2027-01-03T02:59:00.000Z")), true);
  });
});
