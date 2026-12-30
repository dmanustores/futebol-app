import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sanitizarAvaliacaoPorPermissao } from "../../src/domain/sorteio/tipos.ts";
import { ehEndpointWebPushSeguro } from "../../src/lib/push-url.ts";

describe("seguranca-auditoria", () => {
  it("redige estrelas de alocacoes e titulares quando podeVerEstrelas=false", () => {
    const avaliacao = {
      sorteio: { penalidade_total: 12 },
      alocacoes: [{ id: "a1", estrelas: 5 }],
      titulares: [
        { id: "t1", estrelas: 5 },
        { id: "t2", estrelas: 3 },
      ],
      penalidades: { e1: 2 },
    };

    const sanitizado = sanitizarAvaliacaoPorPermissao(avaliacao, false);
    assert.equal(sanitizado.sorteio?.penalidade_total, 0);
    assert.equal(sanitizado.alocacoes[0]?.estrelas, null);
    assert.equal(sanitizado.titulares?.[0]?.estrelas, null);
    assert.equal(sanitizado.titulares?.[1]?.estrelas, null);
    assert.equal(sanitizado.penalidades, null);

    const completo = sanitizarAvaliacaoPorPermissao(avaliacao, true);
    assert.equal(completo.titulares?.[0]?.estrelas, 5);
  });

  it("bloqueia URLs inseguras ou internas no endpoint Web Push e aceita HTTPS público", () => {
    assert.equal(
      ehEndpointWebPushSeguro("https://fcm.googleapis.com/fcm/send/abc123"),
      true,
    );
    assert.equal(
      ehEndpointWebPushSeguro("http://fcm.googleapis.com/fcm/send/abc123"),
      false,
    );
    assert.equal(ehEndpointWebPushSeguro("https://localhost/push"), false);
    assert.equal(ehEndpointWebPushSeguro("https://127.0.0.1/push"), false);
    assert.equal(
      ehEndpointWebPushSeguro("https://169.254.169.254/latest/meta-data/"),
      false,
    );
    assert.equal(ehEndpointWebPushSeguro("https://10.0.0.5/push"), false);
    assert.equal(ehEndpointWebPushSeguro("https://192.168.1.10/push"), false);
    assert.equal(ehEndpointWebPushSeguro("https://[::1]/push"), false);
    assert.equal(
      ehEndpointWebPushSeguro("https://user:pass@fcm.googleapis.com/send"),
      false,
    );
  });
});
