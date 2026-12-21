import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

function lerArquivo(rel: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
}

function listarRotasApi(dir = "app/api"): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(path.resolve(process.cwd(), dir), {
    withFileTypes: true,
  })) {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listarRotasApi(rel));
    } else if (entry.name === "route.ts") {
      out.push(rel.split(path.sep).join("/"));
    }
  }
  return out.sort();
}

describe("Guardrails de rotas — Lista, Pix de suplente e tratamento de erros", () => {
  it("todos os endpoints do fluxo Pix bloqueiam suplentes (somente titular paga)", () => {
    const rotasPix = [
      "app/api/inscricoes/[inscricaoId]/comprovante/route.ts",
      "app/api/inscricoes/[inscricaoId]/comprovante/analisar/route.ts",
      "app/api/inscricoes/[inscricaoId]/comprovante/url-upload/route.ts",
      "app/api/inscricoes/[inscricaoId]/aprovar-pix/route.ts",
    ];

    for (const rota of rotasPix) {
      const conteudo = lerArquivo(rota);
      assert.match(
        conteudo,
        /insc\.tipo\s*!==\s*"titular"/,
        `${rota} deve bloquear insc.tipo !== "titular"`,
      );
      assert.match(
        conteudo,
        /suplente_nao_paga/,
        `${rota} deve retornar código suplente_nao_paga`,
      );
    }

    const mpCriar = lerArquivo("app/api/pagamentos/mp/criar/route.ts");
    assert.match(
      mpCriar,
      /e\.tipo\s*===\s*"titular"/,
      "Pix conjunto no Mercado Pago deve exigir tipo === 'titular' nas vagas adicionais",
    );
  });

  it("rotas e migration da lista garantem ordem sequencial sem lacunas", () => {
    const jogoAtual = lerArquivo("app/api/grupos/[grupoId]/jogo-atual/route.ts");
    const lista = lerArquivo("app/api/jogos/[jogoId]/lista/route.ts");
    const inscrever = lerArquivo("app/api/jogos/[jogoId]/inscricoes/route.ts");
    const cancelarMinha = lerArquivo("app/api/jogos/[jogoId]/inscricoes/minha/route.ts");
    const removerAdm = lerArquivo("app/api/jogos/[jogoId]/inscricoes/[inscricaoId]/route.ts");
    const migration = lerArquivo("supabase/migrations/0038_inscrever_ordem_sequencial.sql");

    assert.match(jogoAtual, /ordem:\s*idx\s*\+\s*1/);
    assert.match(lista, /ordem:\s*idx\s*\+\s*1/);
    assert.match(inscrever, /compactarOrdensAtivasJogo/);
    assert.match(cancelarMinha, /compactarOrdensAtivasJogo/);
    assert.match(removerAdm, /compactarOrdensAtivasJogo/);
    assert.match(migration, /row_number\(\)\s+over/i);
  });

  it("todas as rotas de API privadas têm guard de autenticação e tratamento de JSON", () => {
    const rotasPublicasPermitidas = new Set([
      "app/api/auth/cadastro/route.ts",
      "app/api/auth/google/callback/route.ts",
      "app/api/auth/google/pendente/route.ts",
      "app/api/auth/google/route.ts",
      "app/api/auth/login/route.ts",
      "app/api/auth/logout/route.ts",
      "app/api/health/route.ts",
      "app/api/radar-erros/route.ts",
    ]);

    const rotas = listarRotasApi();
    assert.ok(rotas.length >= 120, "Deve auditar todas as rotas de API");

    for (const rota of rotas) {
      const conteudo = lerArquivo(rota);
      if (!rotasPublicasPermitidas.has(rota)) {
        assert.match(
          conteudo,
          /exigir\w+|obterSessao|verificarCron|validarAssinatura|timingSafeEqual|CRON_SECRET|MP_WEBHOOK/,
          `Rota privada sem guard explícito: ${rota}`,
        );
      }

      if (/request\.json\s*\(/.test(conteudo)) {
        assert.match(
          conteudo,
          /request\.json\(\)\.catch|try\s*\{[\s\S]*?request\.json\s*\(/,
          `Rota faz request.json() sem tratar JSON inválido: ${rota}`,
        );
      }
    }
  });

  it("rotas críticas auditadas de Lista, Pagamento e Partidas possuem try/catch com jsonErro", () => {
    const rotasCriticas = [
      "app/api/jogos/[jogoId]/lista/route.ts",
      "app/api/jogos/[jogoId]/financeiro/route.ts",
      "app/api/jogos/[jogoId]/inscricoes/minha/route.ts",
      "app/api/jogos/[jogoId]/inscricoes/[inscricaoId]/route.ts",
      "app/api/inscricoes/[inscricaoId]/aprovar-pix/route.ts",
      "app/api/inscricoes/[inscricaoId]/forma-pagamento/route.ts",
      "app/api/pagamentos/[pagamentoId]/aprovar-alerta/route.ts",
      "app/api/pagamentos/[pagamentoId]/gerar-credito/route.ts",
      "app/api/jogos/[jogoId]/partidas/route.ts",
      "app/api/jogos/[jogoId]/partidas/encerrar-dia/route.ts",
      "app/api/partidas/[partidaId]/route.ts",
      "app/api/partidas/[partidaId]/eventos/route.ts",
      "app/api/partidas/[partidaId]/eventos/[eventoId]/route.ts",
    ];

    for (const rota of rotasCriticas) {
      const conteudo = lerArquivo(rota);
      assert.match(conteudo, /\btry\s*\{/, `${rota} deve possuir try/catch`);
      assert.match(conteudo, /jsonErro\("erro_interno",\s*500/, `${rota} deve retornar jsonErro 500 no catch`);
    }

    const partidaPatch = lerArquivo("app/api/partidas/[partidaId]/route.ts");
    assert.match(partidaPatch, /erroPausar/);
    assert.match(partidaPatch, /erroRetomar/);
  });
});
