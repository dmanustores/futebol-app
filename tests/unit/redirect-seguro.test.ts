import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sanitizarDestinoPosLogin } from "../../src/lib/redirect-seguro.ts";

describe("Sanitização de destino pós-login (?next=)", () => {
  it("preserva rotas internas válidas com query string", () => {
    assert.equal(
      sanitizarDestinoPosLogin("/lista?grupoId=123"),
      "/lista?grupoId=123",
    );
    assert.equal(
      sanitizarDestinoPosLogin("/cadastro/abc123"),
      "/cadastro/abc123",
    );
  });

  it("bloqueia URLs externas, protocol-relative, caracteres de controle e loop para /login", () => {
    assert.equal(sanitizarDestinoPosLogin("https://evil.com"), "/inicio");
    assert.equal(sanitizarDestinoPosLogin("//evil.com"), "/inicio");
    assert.equal(sanitizarDestinoPosLogin("/\\evil.com"), "/inicio");
    assert.equal(sanitizarDestinoPosLogin("/\t/evil.com"), "/inicio");
    assert.equal(sanitizarDestinoPosLogin("/\n/evil.com"), "/inicio");
    assert.equal(sanitizarDestinoPosLogin("/\r/evil.com"), "/inicio");
    assert.equal(sanitizarDestinoPosLogin("/\u0000/evil.com"), "/inicio");
    assert.equal(sanitizarDestinoPosLogin("/login"), "/inicio");
    assert.equal(sanitizarDestinoPosLogin("/login?next=/inicio"), "/inicio");
    assert.equal(sanitizarDestinoPosLogin(null), "/inicio");
    assert.equal(sanitizarDestinoPosLogin(""), "/inicio");
  });
});
