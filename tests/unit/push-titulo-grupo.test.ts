import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatarTituloPushComGrupo } from "../../src/domain/mensagens-catalogo.ts";

describe("formatarTituloPushComGrupo", () => {
  it("anexa o nome do grupo ao título quando ainda não está presente", () => {
    assert.equal(
      formatarTituloPushComGrupo("Abriu a lista, bora! 🚨", "Barber Fut"),
      "Abriu a lista, bora! 🚨 · Barber Fut",
    );
  });

  it("não duplica o nome do grupo quando já consta no título", () => {
    assert.equal(
      formatarTituloPushComGrupo(
        "Tem um novato na porta 🚪 Barber Fut",
        "Barber Fut",
      ),
      "Tem um novato na porta 🚪 Barber Fut",
    );
  });

  it("ignora diferença de maiúsculas e minúsculas ao verificar duplicidade", () => {
    assert.equal(
      formatarTituloPushComGrupo("Lista de barber fut aberta", "Barber Fut"),
      "Lista de barber fut aberta",
    );
  });

  it("usa Peneira FC como fallback e preserva título quando grupo não é informado", () => {
    assert.equal(formatarTituloPushComGrupo("", null), "Peneira FC");
    assert.equal(
      formatarTituloPushComGrupo("Lista aberta!", undefined),
      "Lista aberta!",
    );
  });
});
