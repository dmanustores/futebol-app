import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  LIMITE_RODADAS_ANTERIORES_FINANCEIRO,
  selecionarRodadasAnterioresFinanceiro,
} from "../../src/domain/pagamento.ts";

describe("Financeiro — seleção de rodadas anteriores", () => {
  it("filtra apenas status fechado, sorteado e encerrado, exclui jogo-atual e jogos > 90 dias", () => {
    const agora = new Date("2026-12-17T18:00:00.000Z");
    const dataAtualIso = "2026-12-21T22:00:00.000Z";

    const jogos = [
      {
        id: "atual",
        data_hora: dataAtualIso,
        valor: 20,
        status: "fechado",
      },
      {
        id: "encerrado-1",
        data_hora: "2026-12-14T22:00:00.000Z",
        valor: "20.00",
        status: "encerrado",
      },
      {
        id: "sorteado-1",
        data_hora: "2026-12-07T22:00:00.000Z",
        valor: 20,
        status: "sorteado",
      },
      {
        id: "fechado-1",
        data_hora: "2026-11-30T22:00:00.000Z",
        valor: 15,
        status: "fechado",
      },
      {
        id: "aberto-ignorado",
        data_hora: "2026-12-10T22:00:00.000Z",
        valor: 20,
        status: "aberto",
      },
      {
        id: "cancelado-ignorado",
        data_hora: "2026-11-23T22:00:00.000Z",
        valor: 20,
        status: "cancelado",
      },
      {
        id: "antigo-95-dias",
        data_hora: "2026-09-10T22:00:00.000Z",
        valor: 20,
        status: "encerrado",
      },
    ];

    const resultado = selecionarRodadasAnterioresFinanceiro(jogos, {
      agora,
      dataHoraJogoAtualIso: dataAtualIso,
    });

    assert.deepEqual(resultado, [
      {
        id: "encerrado-1",
        data_hora: "2026-12-14T22:00:00.000Z",
        valor: 20,
        status: "encerrado",
      },
      {
        id: "sorteado-1",
        data_hora: "2026-12-07T22:00:00.000Z",
        valor: 20,
        status: "sorteado",
      },
      {
        id: "fechado-1",
        data_hora: "2026-11-30T22:00:00.000Z",
        valor: 15,
        status: "fechado",
      },
    ]);
  });

  it("ordena da rodada mais recente para a mais antiga e limita a 12 jogos", () => {
    const agora = new Date("2026-12-17T18:00:00.000Z");
    const jogos = Array.from({ length: 15 }, (_, idx) => {
      const data = new Date(agora.getTime() - (idx + 1) * 3 * 24 * 60 * 60 * 1000);
      return {
        id: `jogo-${idx + 1}`,
        data_hora: data.toISOString(),
        valor: 25,
        status: "encerrado",
      };
    }).reverse();

    const resultado = selecionarRodadasAnterioresFinanceiro(jogos, { agora });

    assert.equal(resultado.length, LIMITE_RODADAS_ANTERIORES_FINANCEIRO);
    assert.equal(resultado[0]?.id, "jogo-1");
    assert.equal(resultado[11]?.id, "jogo-12");
  });

  it("rota GET /api/grupos/[grupoId]/financeiro/rodadas exige permissão tela.financeiro", () => {
    const rotaPath = path.resolve(
      process.cwd(),
      "app/api/grupos/[grupoId]/financeiro/rodadas/route.ts",
    );
    const conteudo = fs.readFileSync(rotaPath, "utf8");
    assert.match(conteudo, /export async function GET\b/);
    assert.match(conteudo, /exigirPermissaoAcao\(grupoId,\s*"tela\.financeiro"\)/);
  });
});
