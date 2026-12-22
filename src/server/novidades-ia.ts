import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import {
  deduplicarEntregasSimilares,
  extrairEntregasRecentesStatusMd,
  inferirAreaSistema,
  inferirCaminhoMenuLocal,
  MAPA_MENUS_APP,
  ordenarProvedoresRotacao,
  rotacionarLista,
  simplificarSugestaoParaLeigo,
  sugerirProximaVersao,
  type EntregaStatusBruta,
  type ProvedorIaTexto,
  type SugestaoNovidadeItem,
} from "@/src/domain/novidades-sugestoes";
import { verificarRateLimitPersistente } from "@/src/server/auth/rate-limit-persistente";
import { getDb } from "@/src/server/db";
import { getEnv } from "@/src/server/env";

const TIMEOUT_IA_MS = 12_000;

const MODELOS_GROQ = ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"] as const;
const MODELOS_OPENROUTER = [
  "google/gemini-2.0-flash-001",
  "meta-llama/llama-3.3-70b-instruct:free",
] as const;
const MODELOS_GEMINI = [
  "gemini-2.5-flash",
  "gemini-2.0-flash",
  "gemini-flash-latest",
] as const;

let indiceRoundRobinProvedor = 0;
let indiceRoundRobinGemini = 0;
let indiceRoundRobinGroq = 0;
let indiceRoundRobinOpenRouter = 0;

const respostaIaSchema = z.object({
  sugestoes: z
    .array(
      z.object({
        tituloUsuario: z.string().trim().min(3).max(120),
        descricaoUsuario: z.string().trim().min(8).max(260),
        caminhoMenu: z.string().trim().min(2).max(80),
        publicoAlvo: z.enum(["jogadores", "gestao"]).default("jogadores"),
        categoria: z.enum(["uso", "sistema"]).default("uso"),
        areaSistema: z.string().trim().max(40).optional(),
        selecionadoPadrao: z.boolean().default(true),
      }),
    )
    .max(20),
});

function separarChaves(raw?: string): string[] {
  if (!raw) return [];
  const lista: string[] = [];
  for (const parte of raw.split(/[,\n;]+/)) {
    const limpa = parte.trim();
    if (limpa && !lista.includes(limpa)) lista.push(limpa);
  }
  return lista;
}

function obterChavesGemini(): string[] {
  const env = getEnv();
  const lista = separarChaves(env.GEMINI_API_KEYS);
  if (env.GOOGLE_API_KEY && !lista.includes(env.GOOGLE_API_KEY)) {
    lista.push(env.GOOGLE_API_KEY);
  }
  return lista;
}

function obterChavesGroq(): string[] {
  return separarChaves(getEnv().GROQ_API_KEY);
}

function obterChavesOpenRouter(): string[] {
  return separarChaves(getEnv().OPENROUTER_API_KEY);
}

function extrairJsonDeTexto(texto: string): unknown {
  const limpo = texto
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(limpo);
  } catch {
    const inicio = limpo.indexOf("{");
    const fim = limpo.lastIndexOf("}");
    if (inicio !== -1 && fim > inicio) {
      return JSON.parse(limpo.slice(inicio, fim + 1));
    }
    throw new Error("Resposta da IA não contém JSON válido.");
  }
}

function normalizarPalavrasChave(texto: string): Set<string> {
  const stop = new Set([
    "para",
    "como",
    "com",
    "mais",
    "menu",
    "novo",
    "nova",
    "pelo",
    "pela",
    "sobre",
    "dentro",
    "app",
    "peneira",
  ]);
  return new Set(
    texto
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4 && !stop.has(w)),
  );
}

function pareceJaPublicado(
  textoEntrega: string,
  comunicadosRecentes: ReadonlyArray<{ titulo: string; mensagem?: string | null }>,
): boolean {
  const palavras = normalizarPalavrasChave(textoEntrega);
  if (palavras.size === 0) return false;
  for (const c of comunicadosRecentes) {
    const pub = normalizarPalavrasChave(`${c.titulo} ${c.mensagem ?? ""}`);
    let comuns = 0;
    for (const p of palavras) {
      if (pub.has(p)) comuns += 1;
    }
    if (comuns >= 2 || (palavras.size === 1 && comuns === 1)) {
      return true;
    }
  }
  return false;
}

function extrairDataSp(iso: string): string | null {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(dt);
}

function filtrarEntregasNaoPublicadas(
  entregas: EntregaStatusBruta[],
  comunicadosRecentes: ReadonlyArray<{
    titulo: string;
    mensagem?: string | null;
    criado_em: string;
  }>,
): { pendentes: EntregaStatusBruta[]; ocultadas: number } {
  if (comunicadosRecentes.length === 0) {
    return { pendentes: entregas, ocultadas: 0 };
  }
  const dataCorteUltimo = extrairDataSp(comunicadosRecentes[0].criado_em);
  const pendentes: EntregaStatusBruta[] = [];
  let ocultadas = 0;

  for (const e of entregas) {
    const anteriorUltimoComunicado =
      Boolean(e.dataIso && dataCorteUltimo && e.dataIso < dataCorteUltimo);
    const jaCoberta = pareceJaPublicado(
      `${e.tituloBruto} ${e.resumoBruto}`,
      comunicadosRecentes,
    );
    if (anteriorUltimoComunicado || jaCoberta) {
      ocultadas += 1;
      continue;
    }
    pendentes.push(e);
  }

  return { pendentes, ocultadas };
}

function construirFallbackLocal(
  entregas: EntregaStatusBruta[],
  comunicadosRecentes: ReadonlyArray<{ titulo: string }> = [],
): SugestaoNovidadeItem[] {
  let marcadosUso = 0;
  return deduplicarEntregasSimilares(entregas)
    .slice(0, 20)
    .map((e, idx) => {
      const { caminhoMenu, publicoAlvo } = inferirCaminhoMenuLocal(
        `${e.tituloBruto} ${e.resumoBruto}`,
      );
      const { tituloUsuario, descricaoUsuario } = simplificarSugestaoParaLeigo(
        e.tituloBruto,
        e.resumoBruto,
      );
      const categoria = e.categoriaSugerida;
      const jaPublicado =
        categoria === "uso" && pareceJaPublicado(tituloUsuario, comunicadosRecentes);
      const selecionadoPadrao =
        categoria === "uso" && !jaPublicado && marcadosUso < 3;
      if (selecionadoPadrao) marcadosUso += 1;

      return {
        id: `sug-${idx + 1}`,
        tituloUsuario,
        descricaoUsuario,
        caminhoMenu,
        publicoAlvo,
        categoria,
        areaSistema: e.areaSistema,
        selecionadoPadrao,
      };
    });
}

function validarCaminhoMenuOficial(
  caminho: string,
  textoContexto: string,
): string {
  const exato = MAPA_MENUS_APP.find(
    (m) => m.caminho.toLowerCase() === caminho.trim().toLowerCase(),
  );
  if (exato) return exato.caminho;
  return inferirCaminhoMenuLocal(textoContexto).caminhoMenu;
}

function validarSugestoesIa(
  textoBruto: string,
  prefixoId: string,
): SugestaoNovidadeItem[] | null {
  const parsedJson = extrairJsonDeTexto(textoBruto);
  const validado = respostaIaSchema.safeParse(parsedJson);
  if (!validado.success || validado.data.sugestoes.length === 0) {
    return null;
  }

  return validado.data.sugestoes.map((item, idx) => {
    const caminhoValidado = validarCaminhoMenuOficial(
      item.caminhoMenu,
      `${item.tituloUsuario} ${item.descricaoUsuario}`,
    );
    const { tituloUsuario, descricaoUsuario } = simplificarSugestaoParaLeigo(
      item.tituloUsuario,
      item.descricaoUsuario,
    );
    const areaSistema =
      item.areaSistema?.trim() ||
      inferirAreaSistema(`${item.tituloUsuario} ${item.descricaoUsuario} ${caminhoValidado}`);
    return {
      id: `${prefixoId}-${idx + 1}`,
      tituloUsuario,
      descricaoUsuario,
      caminhoMenu: caminhoValidado,
      publicoAlvo: item.publicoAlvo,
      categoria: item.categoria,
      areaSistema,
      selecionadoPadrao:
        item.categoria === "sistema" ? false : item.selecionadoPadrao,
    };
  });
}

async function chamarOpenAiCompat(params: {
  endpoint: string;
  apiKey: string;
  modelo: string;
  prompt: string;
  provedorLabel: string;
  usarJsonObject?: boolean;
  headersExtras?: Record<string, string>;
}): Promise<string> {
  const res = await fetch(params.endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.apiKey}`,
      ...params.headersExtras,
    },
    signal: AbortSignal.timeout(TIMEOUT_IA_MS),
    body: JSON.stringify({
      model: params.modelo,
      temperature: 0.2,
      max_tokens: 2200,
      ...(params.usarJsonObject
        ? { response_format: { type: "json_object" } }
        : {}),
      messages: [
        {
          role: "system",
          content:
            "Você responde exclusivamente em JSON válido, em português do Brasil simples e direto para jogadores leigos em tecnologia.",
        },
        {
          role: "user",
          content: params.prompt,
        },
      ],
    }),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(
      `${params.provedorLabel} HTTP ${res.status}: ${txt.slice(0, 140)}`,
    );
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const texto = json.choices?.[0]?.message?.content?.trim();
  if (!texto) {
    throw new Error(`${params.provedorLabel} retornou resposta vazia.`);
  }
  return texto;
}

async function chamarGemini(
  apiKey: string,
  modelo: string,
  prompt: string,
): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_IA_MS),
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 2400,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Gemini ${modelo} HTTP ${res.status}: ${txt.slice(0, 140)}`);
  }

  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const texto = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!texto) {
    throw new Error(`Gemini ${modelo} retornou resposta vazia.`);
  }
  return texto;
}

function devePularChave(msgErro: string): boolean {
  return (
    msgErro.includes("HTTP 429") ||
    msgErro.includes("HTTP 401") ||
    msgErro.includes("HTTP 403")
  );
}

async function tentarProvedor(
  provedor: ProvedorIaTexto,
  prompt: string,
): Promise<SugestaoNovidadeItem[] | null> {
  const env = getEnv();

  if (provedor === "groq") {
    const chaves = rotacionarLista(obterChavesGroq(), indiceRoundRobinGroq++);
    for (const chave of chaves) {
      for (const modelo of MODELOS_GROQ) {
        try {
          const texto = await chamarOpenAiCompat({
            endpoint: "https://api.groq.com/openai/v1/chat/completions",
            apiKey: chave,
            modelo,
            prompt,
            provedorLabel: `groq:${modelo}`,
            usarJsonObject: true,
          });
          const itens = validarSugestoesIa(texto, "groq");
          if (itens) return itens;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          console.warn(`[novidades-ia] falha no provedor ${msg}`);
          if (devePularChave(msg)) break;
        }
      }
    }
    return null;
  }

  if (provedor === "openrouter") {
    const chaves = rotacionarLista(
      obterChavesOpenRouter(),
      indiceRoundRobinOpenRouter++,
    );
    for (const chave of chaves) {
      for (const modelo of MODELOS_OPENROUTER) {
        try {
          const texto = await chamarOpenAiCompat({
            endpoint: "https://openrouter.ai/api/v1/chat/completions",
            apiKey: chave,
            modelo,
            prompt,
            provedorLabel: `openrouter:${modelo}`,
            headersExtras: {
              "HTTP-Referer": env.APP_URL,
              "X-Title": "Peneira FC",
            },
          });
          const itens = validarSugestoesIa(texto, "openrouter");
          if (itens) return itens;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          console.warn(`[novidades-ia] falha no provedor ${msg}`);
          if (devePularChave(msg)) break;
        }
      }
    }
    return null;
  }

  const chaves = rotacionarLista(obterChavesGemini(), indiceRoundRobinGemini++);
  for (const chave of chaves) {
    for (const modelo of MODELOS_GEMINI) {
      try {
        const texto = await chamarGemini(chave, modelo, prompt);
        const itens = validarSugestoesIa(texto, "gemini");
        if (itens) return itens;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(`[novidades-ia] falha no provedor ${msg}`);
        if (devePularChave(msg)) break;
      }
    }
  }
  return null;
}

export async function gerarSugestoesNovidades(
  indiceRotacao = 0,
  opcoes?: { incluirAnteriores?: boolean },
): Promise<{
  sugestoes: SugestaoNovidadeItem[];
  versaoSugerida: string;
  ultimoComunicado: { titulo: string; versao: string | null; criado_em: string } | null;
  fonte: "ia" | "local";
  provedor: ProvedorIaTexto | "local";
  ocultadasPorJaPublicadas: number;
  semNovidadesNovas: boolean;
}> {
  const db = getDb();
  const incluirAnteriores = Boolean(opcoes?.incluirAnteriores);

  const [statusMdResult, comunicadosRes] = await Promise.all([
    readFile(path.join(process.cwd(), "STATUS.md"), "utf-8").catch(() => ""),
    db
      .from("comunicados_sistema")
      .select("titulo, mensagem, versao, criado_em")
      .order("criado_em", { ascending: false })
      .limit(15),
  ]);

  const todasEntregas = deduplicarEntregasSimilares(
    extrairEntregasRecentesStatusMd(statusMdResult, 28),
  ).slice(0, 20);
  const comunicadosRecentes = comunicadosRes.data ?? [];
  const ultimoComunicado = comunicadosRecentes[0]
    ? {
        titulo: comunicadosRecentes[0].titulo,
        versao: comunicadosRecentes[0].versao,
        criado_em: comunicadosRecentes[0].criado_em,
      }
    : null;
  const versaoSugerida = sugerirProximaVersao(ultimoComunicado?.versao);

  const { pendentes, ocultadas } = incluirAnteriores
    ? { pendentes: todasEntregas, ocultadas: 0 }
    : filtrarEntregasNaoPublicadas(todasEntregas, comunicadosRecentes);

  if (pendentes.length === 0) {
    return {
      sugestoes: [],
      versaoSugerida,
      ultimoComunicado,
      fonte: "local",
      provedor: "local",
      ocultadasPorJaPublicadas: ocultadas,
      semNovidadesNovas: !incluirAnteriores && ocultadas > 0,
    };
  }

  const entregas = pendentes;
  const fallback = construirFallbackLocal(entregas, comunicadosRecentes);

  const disponiveis: ProvedorIaTexto[] = [];
  if (obterChavesGroq().length > 0) disponiveis.push("groq");
  if (obterChavesOpenRouter().length > 0) disponiveis.push("openrouter");
  if (obterChavesGemini().length > 0) disponiveis.push("gemini");

  if (disponiveis.length === 0) {
    return {
      sugestoes: fallback,
      versaoSugerida,
      ultimoComunicado,
      fonte: "local",
      provedor: "local",
      ocultadasPorJaPublicadas: ocultadas,
      semNovidadesNovas: false,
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
      provedor: "local",
      ocultadasPorJaPublicadas: ocultadas,
      semNovidadesNovas: false,
    };
  }

  const menusLista = MAPA_MENUS_APP.map(
    (m) => `- "${m.caminho}": ${m.descricao}`,
  ).join("\n");

  const entregasTexto = entregas
    .map(
      (e, i) =>
        `${i + 1}. [sugestao: ${e.categoriaSugerida} | area: ${e.areaSistema}] ${e.tituloBruto} — ${e.resumoBruto}`,
    )
    .join("\n");

  const jaPublicadosTexto =
    comunicadosRecentes.length > 0
      ? comunicadosRecentes
          .map((c) => `- ${c.versao ? `[${c.versao}] ` : ""}${c.titulo}`)
          .join("\n")
      : "Nenhum comunicado publicado ainda.";

  const prompt = `Você escreve avisos curtos de novidades do app de futebol Peneira FC para jogadores de pelada que são leigos em tecnologia.

Analise TODAS as ENTREGAS REAIS abaixo (não corte itens relevantes do dia) e separe em duas categorias:
- "categoria": "uso" → APENAS acessos novos, menus novos ou melhorias visíveis que mudam o dia a dia de Jogadores, ADM ou Fiscal (ex.: nova barra de menus flutuante, modo 2 goleiros fixos, novo fluxo de pagamento).
- "categoria": "sistema" → correções de bugs internos, blindagens de rotas/banco, segurança e ajustes técnicos. Sempre marque "selecionadoPadrao": false e preencha "areaSistema" curta (ex.: "Partidas", "Lista", "Pagamentos", "Bot WhatsApp", "Visual e Tema", "Segurança").

REGRAS OBRIGATÓRIAS:
1. Use SOMENTE funcionalidades que existem nas ENTREGAS REAIS abaixo. Nunca invente recursos.
2. "tituloUsuario": de 3 a 6 palavras (máximo 60 caracteres), direto ao ponto. Sem "Fase 1/2/3", sem reticências e sem termos técnicos.
3. "descricaoUsuario": 1 única frase COMPLETA terminando com ponto final (máximo 135 caracteres) dizendo o que mudou na prática para quem usa o app. Nunca corte com reticências (...).
4. "caminhoMenu": use EXATAMENTE um dos caminhos da lista MENUS OFICIAIS (onde o usuário clica para ver a novidade).
5. PROIBIDO usar jargões técnicos como: PWA, Service Worker, webhook, HMAC, fail-closed, acordeão, card, badge, API, migration, schema, RLS, idempotente, fallback, refatoração, toggle, OAuth, try/catch, ephemeralMessage.
6. Agrupe entregas repetidas do mesmo recurso em 1 único item, mas mantenha todas as novidades distintas visíveis.
7. Marque "selecionadoPadrao": false se for "sistema" ou se parecer já coberto pelos COMUNICADOS JÁ PUBLICADOS.
8. Retorne APENAS JSON válido no formato:
{"sugestoes":[{"tituloUsuario":"...","descricaoUsuario":"...","caminhoMenu":"...","publicoAlvo":"jogadores"|"gestao","categoria":"uso"|"sistema","areaSistema":"...","selecionadoPadrao":true|false}]}

MENUS OFICIAIS:
${menusLista}

COMUNICADOS JÁ PUBLICADOS:
${jaPublicadosTexto}

ENTREGAS REAIS RECENTES:
${entregasTexto}`;

  const offset = indiceRoundRobinProvedor++ + Math.max(0, Math.floor(indiceRotacao));
  const ordemProvedores = ordenarProvedoresRotacao(disponiveis, offset);

  for (const provedor of ordemProvedores) {
    const sugestoes = await tentarProvedor(provedor, prompt);
    if (sugestoes && sugestoes.length > 0) {
      return {
        sugestoes,
        versaoSugerida,
        ultimoComunicado,
        fonte: "ia",
        provedor,
        ocultadasPorJaPublicadas: ocultadas,
        semNovidadesNovas: false,
      };
    }
  }

  return {
    sugestoes: fallback,
    versaoSugerida,
    ultimoComunicado,
    fonte: "local",
    provedor: "local",
    ocultadasPorJaPublicadas: ocultadas,
    semNovidadesNovas: false,
  };
}
