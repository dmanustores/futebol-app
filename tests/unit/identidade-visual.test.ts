import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const RAIZ = process.cwd();

describe("Identidade visual oficial do app", () => {
  it("mantem os arquivos de icones oficiais em public/", () => {
    const arquivosObrigatorios = [
      "public/logo-peneira.png",
      "public/icone-peneira-partidas.png",
      "public/icon-192.png",
      "public/icon-512.png",
      "public/apple-touch-icon.png",
    ];

    for (const rel of arquivosObrigatorios) {
      const fullPath = path.join(RAIZ, rel);
      assert.equal(existsSync(fullPath), true, `${rel} deve existir`);
      assert.ok(statSync(fullPath).size > 0, `${rel} nao pode estar vazio`);
    }
  });

  it("garante que AppNav usa logo-peneira.png e icone-peneira-partidas.png sem BrandMark generico", () => {
    const appNavPath = path.join(RAIZ, "src/components/AppNav.tsx");
    const conteudo = readFileSync(appNavPath, "utf8");

    assert.ok(
      conteudo.includes('src="/logo-peneira.png"'),
      "AppNav deve usar /logo-peneira.png no logo do app",
    );
    assert.ok(
      conteudo.includes('src="/icone-peneira-partidas.png"'),
      "AppNav deve usar /icone-peneira-partidas.png no botao central de Partidas",
    );
    assert.equal(
      conteudo.includes("BrandMark"),
      false,
      "AppNav nao deve substituir os icones oficiais por BrandMark",
    );
  });
});
