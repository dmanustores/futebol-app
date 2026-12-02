import "server-only";
import { z } from "zod";
import {
  chavePixCompativel,
  normalizarCodigoPix,
  validarCodigoPixE2E,
} from "@/src/domain/pix";
import { getEnv } from "@/src/server/env";
import { analisarComprovanteLocal } from "@/src/server/validar-comprovante-local";

const respostaIaSchema = z.object({
  eh_comprovante_pix: z.boolean(),
  status: z
    .enum(["concluido", "agendado", "pendente", "cancelado", "desconhecido"])
    .default("desconhecido"),
  codigo_transacao: z.string().nullable().optional(),
  valor: z.number().nullable().optional(),
  data_hora_iso: z.string().nullable().optional(),
  destinatario_nome: z.string().nullable().optional(),
  destinatario_chave: z.string().nullable().optional(),
  motivo_rejeicao: z.string().nullable().optional(),
});

export interface AnaliseComprovanteIA {
  eh_comprovante_pix: boolean;
  status: "concluido" | "agendado" | "pendente" | "cancelado" | "desconhecido";
  codigo_transacao: string | null;
  codigo_valido_e2e: boolean;
  valor: number | null;
  data_hora_iso: string | null;
  destinatario_nome: string | null;
  destinatario_chave: string | null;
  motivo_rejeicao: string | null;
  provedor: string;
}

export interface ResultadoAvaliacaoComprovante {
  valido: boolean;
  erro?: string;
  analise: AnaliseComprovanteIA;
}

const PROMPT_ANALISE_PIX = `Você é um auditor antifraude de comprovantes Pix brasileiros.
Analise a imagem ou PDF enviado e responda APENAS com um objeto JSON válido (sem markdown, sem texto extra) no seguinte formato exato:
{
  "eh_comprovante_pix": boolean,
  "status": "concluido" | "agendado" | "pendente" | "cancelado" | "desconhecido",
  "codigo_transacao": string | null,
  "valor": number | null,
  "data_hora_iso": string | null,
  "destinatario_nome": string | null,
  "destinatario_chave": string | null,
  "motivo_rejeicao": string | null
}

Regras obrigatórias:
1. "eh_comprovante_pix": true SOMENTE se o arquivo for claramente um comprovante bancário/financeiro de transferência Pix real (Nubank, Itaú, Inter, Bradesco, Banco do Brasil, Caixa, Santander, Mercado Pago, PicPay, C6, PagBank, Sicredi, Sicoob, BTG, etc.). Se for foto comum, selfie, meme, conversa de WhatsApp, tela preta, boleto ou documento aleatório, retorne false e explique em "motivo_rejeicao" em português.
2. "status": retorne "agendado" se mencionar Pix agendado/programado; "pendente" se estiver em processamento/análise; "cancelado" se falhou/estornado; "concluido" se o pagamento foi efetivado/realizado/enviado com sucesso.
3. "codigo_transacao": extraia exatamente o ID da transação / EndToEndId (código de 32 caracteres começando com "E", ex: E18236120202612022003s0123456789) sem espaços ou quebras de linha. Se não aparecer no comprovante, retorne null.
4. "valor": número decimal em reais (ex: 13.00 para R$ 13,00). Se não for legível, retorne null.
5. "data_hora_iso": data e hora da transação no formato ISO-8601 com fuso de Brasília -03:00 (ex: "2026-12-02T17:03:00-03:00"). Se só houver data sem hora, use "T12:00:00-03:00". Se não houver, retorne null.
6. "destinatario_nome": nome de quem recebeu o Pix, se visível.
7. "destinatario_chave": chave Pix do recebedor exatamente como exibida (se visível), senão null.
8. Nunca invente dados que não estejam visíveis no arquivo.`;

function obterChavesGemini(): string[] {
  const env = getEnv();
  const lista: string[] = [];

  if (env.GEMINI_API_KEYS) {
    for (const parte of env.GEMINI_API_KEYS.split(/[,\n;]+/)) {
      const limpa = parte.trim();
      if (limpa && !lista.includes(limpa)) lista.push(limpa);
    }
  }
  if (env.GOOGLE_API_KEY && !lista.includes(env.GOOGLE_API_KEY)) {
    lista.push(env.GOOGLE_API_KEY);
  }
  return lista;
}

export function iaValidacaoConfigurada(): boolean {
  const env = getEnv();
  return (
    obterChavesGemini().length > 0 ||
    Boolean(env.GROQ_API_KEY) ||
    Boolean(env.OPENROUTER_API_KEY)
  );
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

function normalizarRespostaIa(
  rawJson: unknown,
  provedor: string,
): AnaliseComprovanteIA {
  const parsed = respostaIaSchema.parse(rawJson);

  let codigoNormalizado: string | null = null;
  let codigoValidoE2e = false;

  if (parsed.codigo_transacao) {
    const norm = normalizarCodigoPix(parsed.codigo_transacao);
    if (norm.length > 0) {
      codigoNormalizado = norm;
      codigoValidoE2e = validarCodigoPixE2E(norm).valido;
    }
  }

  let dataHoraIso: string | null = null;
  if (parsed.data_hora_iso) {
    const dt = new Date(parsed.data_hora_iso);
    if (!Number.isNaN(dt.getTime())) {
      dataHoraIso = dt.toISOString();
    }
  }

  const valor =
    typeof parsed.valor === "number" &&
    Number.isFinite(parsed.valor) &&
    parsed.valor > 0
      ? Number(parsed.valor.toFixed(2))
      : null;

  return {
    eh_comprovante_pix: parsed.eh_comprovante_pix,
    status: parsed.status,
    codigo_transacao: codigoNormalizado,
    codigo_valido_e2e: codigoValidoE2e,
    valor,
    data_hora_iso: dataHoraIso,
    destinatario_nome: parsed.destinatario_nome?.trim() || null,
    destinatario_chave: parsed.destinatario_chave?.trim() || null,
    motivo_rejeicao: parsed.motivo_rejeicao?.trim() || null,
    provedor,
  };
}

async function analisarViaGemini(
  base64: string,
  contentType: string,
  apiKey: string,
  modelo: string,
): Promise<AnaliseComprovanteIA> {
  // Chaves `AQ.` são Vertex AI Express Mode; chaves `AIza` são Google AI Studio
  const url = apiKey.startsWith("AQ.")
    ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${modelo}:generateContent?key=${encodeURIComponent(apiKey)}`
    : `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(20_000),
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            { text: PROMPT_ANALISE_PIX },
            {
              inline_data: {
                mime_type: contentType,
                data: base64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Gemini ${modelo} HTTP ${res.status}: ${txt.slice(0, 180)}`);
  }

  const json = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const texto = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!texto) {
    throw new Error(`Gemini ${modelo} retornou resposta vazia.`);
  }

  return normalizarRespostaIa(extrairJsonDeTexto(texto), `gemini:${modelo}`);
}

async function analisarViaOpenAiCompat(params: {
  endpoint: string;
  apiKey: string;
  modelo: string;
  base64: string;
  contentType: string;
  provedor: string;
}): Promise<AnaliseComprovanteIA> {
  const res = await fetch(params.endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.apiKey}`,
    },
    signal: AbortSignal.timeout(20_000),
    body: JSON.stringify({
      model: params.modelo,
      temperature: 0,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: PROMPT_ANALISE_PIX },
            {
              type: "image_url",
              image_url: {
                url: `data:${params.contentType};base64,${params.base64}`,
              },
            },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(
      `${params.provedor} HTTP ${res.status}: ${txt.slice(0, 180)}`,
    );
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const texto = json.choices?.[0]?.message?.content;
  if (!texto) {
    throw new Error(`${params.provedor} retornou resposta vazia.`);
  }

  return normalizarRespostaIa(extrairJsonDeTexto(texto), params.provedor);
}

/**
 * Analisa o arquivo de comprovante Pix (JPG, PNG ou PDF) usando as chaves
 * configuradas (Gemini com rotação de chaves -> Groq -> OpenRouter).
 */
export async function analisarComprovanteComIA(
  bytes: Uint8Array,
  contentType: "image/jpeg" | "image/png" | "application/pdf",
): Promise<AnaliseComprovanteIA> {
  const env = getEnv();
  const base64 = Buffer.from(bytes).toString("base64");
  const erros: string[] = [];

  // 1. Gemini (aceita JPG, PNG e PDF nativamente)
  const chavesGemini = obterChavesGemini();
  const modelosGemini = ["gemini-2.5-flash", "gemini-2.0-flash"];

  for (const chave of chavesGemini) {
    for (const modelo of modelosGemini) {
      try {
        return await analisarViaGemini(base64, contentType, chave, modelo);
      } catch (err) {
        erros.push(err instanceof Error ? err.message : String(err));
        // Se deu 429 ou 403 na chave, tenta a próxima chave imediatamente
        const msg = erros[erros.length - 1] ?? "";
        if (msg.includes("HTTP 429") || msg.includes("HTTP 403") || msg.includes("HTTP 400")) {
          break;
        }
      }
    }
  }

  // 2. Fallback para Groq Vision (apenas imagens JPG/PNG)
  if (env.GROQ_API_KEY && contentType !== "application/pdf") {
    try {
      return await analisarViaOpenAiCompat({
        endpoint: "https://api.groq.com/openai/v1/chat/completions",
        apiKey: env.GROQ_API_KEY,
        modelo: "meta-llama/llama-4-scout-17b-16e-instruct",
        base64,
        contentType,
        provedor: "groq:llama-4-scout",
      });
    } catch (err) {
      erros.push(err instanceof Error ? err.message : String(err));
    }
  }

  // 3. Fallback para OpenRouter Vision (apenas imagens JPG/PNG)
  if (env.OPENROUTER_API_KEY && contentType !== "application/pdf") {
    try {
      return await analisarViaOpenAiCompat({
        endpoint: "https://openrouter.ai/api/v1/chat/completions",
        apiKey: env.OPENROUTER_API_KEY,
        modelo: "google/gemini-2.0-flash-001",
        base64,
        contentType,
        provedor: "openrouter:gemini-2.0-flash",
      });
    } catch (err) {
      erros.push(err instanceof Error ? err.message : String(err));
    }
  }

  console.error("[validar-comprovante-ia] Todos os provedores externos falharam:", erros);
  throw new Error(
    "Não foi possível validar o comprovante automaticamente no momento. Tente novamente em instantes.",
  );
}

/**
 * Pipeline unificado de análise de comprovante Pix:
 * 1) Se houver chave de IA configurada no .env, usa IA de visão (com rotação e fallback).
 * 2) Se não houver chave no .env (ou se todos os provedores externos falharem),
 *    usa o analisador 100% local (extração de texto PDF + OCR local Tesseract.js),
 *    sem depender de nenhuma chave externa.
 */
export async function analisarComprovanteAutomatico(
  bytes: Uint8Array,
  contentType: "image/jpeg" | "image/png" | "application/pdf",
  valorEsperado?: number,
): Promise<AnaliseComprovanteIA> {
  if (iaValidacaoConfigurada()) {
    try {
      return await analisarComprovanteComIA(bytes, contentType);
    } catch {
      // Fallback silencioso para análise local caso provedores externos estejam indisponíveis
    }
  }

  return analisarComprovanteLocal(bytes, contentType, valorEsperado);
}

/**
 * Aplica as regras de negócio sobre o resultado retornado pela IA.
 */
export function avaliarAnaliseComprovante(params: {
  analise: AnaliseComprovanteIA;
  valorEsperado: number;
  chavePixGrupo?: string | null;
  codigoInformado?: string | null;
}): ResultadoAvaliacaoComprovante {
  const { analise, valorEsperado, chavePixGrupo, codigoInformado } = params;

  if (!analise.eh_comprovante_pix) {
    return {
      valido: false,
      erro:
        analise.motivo_rejeicao ||
        "O arquivo enviado não é um comprovante Pix válido. Envie o comprovante gerado pelo banco.",
      analise,
    };
  }

  if (analise.status === "agendado") {
    return {
      valido: false,
      erro: "Comprovantes de Pix agendado não são aceitos. Envie o comprovante após a conclusão do pagamento.",
      analise,
    };
  }

  if (analise.status === "cancelado" || analise.status === "pendente") {
    return {
      valido: false,
      erro: "O comprovante indica um Pix pendente ou cancelado. Envie um comprovante concluído.",
      analise,
    };
  }

  if (
    analise.valor !== null &&
    Math.abs(analise.valor - valorEsperado) > 0.01
  ) {
    const recebido = analise.valor.toFixed(2).replace(".", ",");
    const esperado = valorEsperado.toFixed(2).replace(".", ",");
    return {
      valido: false,
      erro: `O valor no comprovante (R$ ${recebido}) não bate com o valor do jogo (R$ ${esperado}).`,
      analise,
    };
  }

  if (!chavePixCompativel(chavePixGrupo, analise.destinatario_chave)) {
    return {
      valido: false,
      erro: "A chave Pix de destino no comprovante não corresponde à chave Pix configurada para este grupo.",
      analise,
    };
  }

  if (codigoInformado && analise.codigo_transacao && analise.codigo_valido_e2e) {
    const normInf = normalizarCodigoPix(codigoInformado).toUpperCase();
    const normIa = normalizarCodigoPix(analise.codigo_transacao).toUpperCase();
    if (normInf !== normIa) {
      return {
        valido: false,
        erro: "O código da transação informado não confere com o ID presente no comprovante.",
        analise,
      };
    }
  }

  return { valido: true, analise };
}
