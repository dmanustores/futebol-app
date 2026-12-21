import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  resolverPermissoesGrupo,
  temPermissaoGestao,
  temVisibilidadeJogador,
  type ContextoPermissaoGrupo,
} from "../../src/domain/permissoes.ts";

const MIGRATIONS_DIR = join(process.cwd(), "supabase", "migrations");

function lerTodasMigrations(): Array<{ arquivo: string; sql: string }> {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((arquivo) => ({
      arquivo,
      sql: readFileSync(join(MIGRATIONS_DIR, arquivo), "utf8"),
    }));
}

describe("Isolamento de Banco (RLS e RPCs) + Permissões no Servidor", () => {
  it("toda tabela criada nas migrations possui ENABLE ROW LEVEL SECURITY e nenhuma política pública permissiva", () => {
    const migrations = lerTodasMigrations();
    const tabelasCriadas = new Set<string>();
    const tabelasComRls = new Set<string>();

    const regexCreateTable =
      /create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?([a-z0-9_]+)/gi;
    const regexEnableRls =
      /alter\s+table\s+(?:if\s+exists\s+)?(?:public\.)?([a-z0-9_]+)\s+enable\s+row\s+level\s+security/gi;
    const regexPoliticaAberta =
      /create\s+policy\s+[\s\S]*?\b(?:using|with\s+check)\s*\(\s*true\s*\)/gi;

    for (const { arquivo, sql } of migrations) {
      for (const m of sql.matchAll(regexCreateTable)) {
        tabelasCriadas.add(m[1].toLowerCase());
      }
      for (const m of sql.matchAll(regexEnableRls)) {
        tabelasComRls.add(m[1].toLowerCase());
      }
      const politicaAberta = sql.match(regexPoliticaAberta);
      assert.equal(
        politicaAberta,
        null,
        `Política RLS permissiva (true) encontrada em ${arquivo}`,
      );
    }

    assert.ok(
      tabelasCriadas.size >= 23,
      `Esperava ao menos 23 tabelas, encontrou ${tabelasCriadas.size}`,
    );

    const semRls = Array.from(tabelasCriadas).filter(
      (t) => !tabelasComRls.has(t),
    );
    assert.deepEqual(
      semRls,
      [],
      `Tabelas sem ENABLE ROW LEVEL SECURITY: ${semRls.join(", ")}`,
    );
  });

  it("toda função SECURITY DEFINER tem execução revogada de public/anon/authenticated", () => {
    const migrations = lerTodasMigrations();
    const sqlCompleto = migrations.map((m) => m.sql).join("\n");

    const regexFnDefiner =
      /create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?([a-z0-9_]+)\s*\([^)]*\)(?:(?!\$\$)[\s\S])*?security\s+definer/gi;

    const funcoesDefiner = new Set<string>();
    for (const m of sqlCompleto.matchAll(regexFnDefiner)) {
      funcoesDefiner.add(m[1].toLowerCase());
    }

    assert.ok(funcoesDefiner.size > 0, "Esperava ao menos uma função SECURITY DEFINER");

    for (const fn of funcoesDefiner) {
      const regexRevoke = new RegExp(
        `revoke\\s+(?:all\\s+on|execute\\s+on)\\s+function\\s+(?:public\\.)?${fn}\\b[\\s\\S]*?from\\s+[^;]*\\bpublic\\b[^;]*\\banon\\b[^;]*\\bauthenticated\\b`,
        "i",
      );
      assert.match(
        sqlCompleto,
        regexRevoke,
        `Função SECURITY DEFINER "${fn}" precisa de REVOKE para public, anon, authenticated`,
      );
    }
  });

  it("usuário A (sem vínculo ativo no Grupo B) e modo jogador simulado não obtêm permissões do Grupo B", () => {
    const permissoesGrupoB = resolverPermissoesGrupo({
      jogador: { "jog.ranking": false },
    });

    const usuarioASemVinculoNoGrupoB: ContextoPermissaoGrupo = {
      isSuperadmin: false,
      papelAdm: false,
      papelFiscal: false,
      permissoes: permissoesGrupoB,
    };
    const superadminEmModoJogador: ContextoPermissaoGrupo = {
      isSuperadmin: true,
      modoJogadorSimulado: true,
      papelAdm: true,
      papelFiscal: true,
      permissoes: permissoesGrupoB,
    };

    assert.equal(
      temPermissaoGestao(usuarioASemVinculoNoGrupoB, "tela.financeiro"),
      false,
    );
    assert.equal(
      temPermissaoGestao(usuarioASemVinculoNoGrupoB, "cfg.grupo"),
      false,
    );
    assert.equal(
      temVisibilidadeJogador(usuarioASemVinculoNoGrupoB, "jog.ranking"),
      false,
    );
    assert.equal(
      temPermissaoGestao(superadminEmModoJogador, "tela.membros"),
      false,
    );
  });
});
