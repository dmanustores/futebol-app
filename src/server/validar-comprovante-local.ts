import "server-only";
import { interpretarTextoComprovantePix } from "@/src/domain/pix";
import type { TomMensagens } from "@/src/domain/mensagens-catalogo";
import type { AnaliseComprovanteIA } from "@/src/server/validar-comprovante-ia";

async function extrairTextoPdf(bytes: Uint8Array): Promise<string> {
  const { extractText } = await import("unpdf");
  const { text } = await extractText(bytes, { mergePages: true });
  return typeof text === "string" ? text : "";
}

/**
 * Fallback local instantâneo apenas para PDFs bancários nativos (via `unpdf`).
 * Para imagens (JPG/PNG), a validação de conteúdo requer IA de visão configurada
 * via variáveis de ambiente (`GEMINI_API_KEYS`, `GOOGLE_API_KEY`, `GROQ_API_KEY` ou `OPENROUTER_API_KEY`).
 */
export async function analisarComprovantePdfLocal(
  bytes: Uint8Array,
  valorEsperado?: number,
  tom: TomMensagens = "padrao",
): Promise<AnaliseComprovanteIA> {
  const texto = await extrairTextoPdf(bytes);
  const parsed = interpretarTextoComprovantePix(texto, tom);

  let valorSelecionado = parsed.valor;
  if (
    valorEsperado !== undefined &&
    parsed.valores_encontrados.length > 1
  ) {
    const correspondente = parsed.valores_encontrados.find(
      (v) => Math.abs(v - valorEsperado) <= 0.01,
    );
    if (correspondente !== undefined) {
      valorSelecionado = correspondente;
    }
  }

  return {
    eh_comprovante_pix: parsed.eh_comprovante_pix,
    status: parsed.status,
    codigo_transacao: parsed.codigo_transacao,
    codigo_valido_e2e: parsed.codigo_valido_e2e,
    valor: valorSelecionado,
    data_hora_iso: parsed.data_hora_iso,
    pagador_nome: null,
    destinatario_nome: parsed.destinatario_nome,
    destinatario_chave: parsed.destinatario_chave,
    motivo_rejeicao: parsed.motivo_rejeicao,
    provedor: "local:pdf-text",
  };
}
