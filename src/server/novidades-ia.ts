import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import {
  extrairEntregasRecentesStatusMd,
  inferirCaminhoMenuLocal,
  MAPA_MENUS_APP,
  sugerirProximaVersao,
  type EntregaStatusBruta,
  type SugestaoNovidadeItem,
} from "@/src/domain/novidades-sugestoes";
import { verificarRateLimitPersistente } from "@/src/server/auth/rate-limit-persistente";
import { getDb } from "@/src/server/db";
import { getEnv } from "@/src/server/env";

const MODELO_GEMINI = "gemini-flash-latest";

const respostaIaSchema = z.object({
  sugestoes: z
    .array(
      z.object({
        tituloUsuario: z.string().trim().min(3).max(120),
        descricaoUsuario: z.string().trim().min(8).max(260),
        caminhoMenu: z.string().trim().min(2).max(80),
        publicoAlvo: z.enum(["jogadores", "gestao"]).default("jogadores"),
        selecionadoPadrao: z.boolean().default(true),
      }),
    )
    .max(8),
});

function obterPrimeiraChaveGemini(): string | null {
  const bruto = getEnv().GEMINI_API_KEYS;
  if (!bruto) return null;
  return (
    bruto
      .split(",")
      .map((c) => c.trim())
      .find(Boolean) ?? null
  );
}

function construirFallbackLocal(
  entregas: EntregaStatusBruta[],
): SugestaoNovidadeItem[] {
  return entregas.slice(0, 6).map((e, idx) => {
    const { caminhoMenu, publicoAlvo } = inferirCaminhoMenuLocal(
      `${e.tituloBruto} ${e.resumoBruto}`,
    );
    return {
      id: `sug-${idx + 1}`,
      tituloUsuario: e.tituloBruto,
      descricaoUsuario:
        e.resumoBruto || "Melhoria disponível na nova versão do aplicativo.",
      caminhoMenu,
      publicoAlvo,
      selecionadoPadrao: idx < 3,
    };
  });
}

function validarCaminhoMenuOficial(
  caminho: string,
  textoContexto: string,
): { caminhoMenu: string; publicoAlvo?: "jogadores" | "gestao" } {
  const exato = MAPA_MENUS_APP.find(
    (m) => m.caminho.toLowerCase() === caminho.trim().toLowerCase(),
  );
  if (exato) return { caminhoMenu: exato.caminho };
  return inferirCaminhoMenuLocal(textoContexto);
}

export async function gerarSugestoesNovidades(): Promise<{
  sugestoes: SugestaoNovidadeItem[];
  versaoSugerida: string;
  ultimoComunicado: { titulo: string; versao: string | null; criado_em: string } | null;
  fonte: "ia" | "local";
}> {
  const db = getDb();

  const [statusMdResult, comunicadosRes] = await Promise.all([
    readFile(path.join(process.cwd(), "STATUS.md"), "utf-8").catch(() => ""),
    db
      .from("comunicados_sistema")
      .select("titulo, versao, criado_em")
      .order("criado_em", { ascending: false })
      .limit(8),
  ]);

  const entregas = extrairEntregasRecentesStatusMd(statusMdResult, 12);
  const comunicadosRecentes = comunicadosRes.data ?? [];
  const ultimoComunicado = comunicadosRecentes[0] ?? null;
  const versaoSugerida = sugerirProximaVersao(ultimoComunicado?.versao);

  if (entregas.length === 0) {
    return {
      sugestoes: [],
      versaoSugerida,
      ultimoComunicado,
      fonte: "local",
    };
  }

  const fallback = construirFallbackLocal(entregas);
  const apiKey = obterPrimeiraChaveGemini();
  if (!apiKey) {
    return {
      sugestoes: fallback,
      versaoSugerida,
      ultimoComunicado,
      fonte: "local",
    };
  }

  const rlGlobal = await verificarRateLimitPersistente({
    chave: "ia-sugestoes-novidades:global",
    maxRequisicoes: 20,
    janelaMs: 60 * 1000,
  });
  if (!rlGlobal.permitido) {
    return {
      sugestoes: fallback,
      versaoSugerida,
      ultimoComunicado,
      fonte: "local",
    };
  }

  const menusLista = MAPA_MENUS_APP.map(
    (m) => `- "${m.caminho}": ${m.descricao}`,
  ).join("\n");

  const entregasTexto = entregas
    .map((e, i) => `${i + 1}. ${e.tituloBruto} — ${e.resumoBruto}`)
    .join("\n");

  const jaPublicadosTexto =
    comunicadosRecentes.length > 0
      ? comunicadosRecentes
          .map((c) => `- ${c.versao ? `[${c.versao}] ` : ""}${c.titulo}`)
          .join("\n")
      : "Nenhum comunicado publicado ainda.";

  const prompt = `Você é o assistente de produto do app de futebol Peneira FC.
Analise as entregas reais abaixo e gere sugestões de novidades para o Superadmin marcar quais deseja publicar para os usuários.

REGRAS ESTRITAS:
1. Use SOMENTE funcionalidades que existem nas ENTREGAS REAIS listadas abaixo. Nunca invente recursos.
2. Ignore itens puramente técnicos (typecheck, lint, testes, migrations, refatoração interna) que não mudam nada visível para o jogador ou para o ADM.
3. Em "caminhoMenu", use EXATAMENTE um dos caminhos da lista MENUS OFICIAIS.
4. Escreva em português do Brasil claro, direto e amigável para quem joga futebol (sem jargões técnicos como API, schema, migration).
5. Marque "selecionadoPadrao": false para itens que pareçam já cobertos pelos COMUNICADOS JÁ PUBLICADOS.
6. Retorne APENAS JSON válido no formato:
{"sugestoes":[{"tituloUsuario":"...","descricaoUsuario":"...","caminhoMenu":"...","publicoAlvo":"jogadores"|"gestao","selecionadoPadrao":true|false}]}

MENUS OFICIAIS:
${menusLista}

COMUNICADOS JÁ PUBLICADOS:
${jaPublicadosTexto}

ENTREGAS REAIS RECENTES:
${entregasTexto}`;

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODELO_GEMINI}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(9000),
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 1200,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!res.ok) {
      return {
        sugestoes: fallback,
        versaoSugerida,
        ultimoComunicado,
        fonte: "local",
      };
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const textoBruto =
      json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? "";

    const parsedJson = JSON.parse(textoBruto) as unknown;
    const validado = respostaIaSchema.safeParse(parsedJson);
    if (!validado.success || validado.data.sugestoes.length === 0) {
      return {
        sugestoes: fallback,
        versaoSugerida,
        ultimoComunicado,
        fonte: "local",
      };
    }

    const sugestoesValidadas: SugestaoNovidadeItem[] =
      validado.data.sugestoes.map((item, idx) => {
        const caminhoValidado = validarCaminhoMenuOficial(
          item.caminhoMenu,
          `${item.tituloUsuario} ${item.descricaoUsuario}`,
        );
        return {
          id: `ia-${idx + 1}`,
          tituloUsuario: item.tituloUsuario,
          descricaoUsuario: item.descricaoUsuario,
          caminhoMenu: caminhoValidado.caminhoMenu,
          publicoAlvo: item.publicoAlvo,
          selecionadoPadrao: item.selecionadoPadrao,
        };
      });

    return {
      sugestoes: sugestoesValidadas,
      versaoSugerida,
      ultimoComunicado,
      fonte: "ia",
    };
  } catch {
    return {
      sugestoes: fallback,
      versaoSugerida,
      ultimoComunicado,
      fonte: "local",
    };
  }
}
