import "server-only";
import { interpretarTextoComprovantePix } from "@/src/domain/pix";
import type { AnaliseComprovanteIA } from "@/src/server/validar-comprovante-ia";

async function extrairTextoPdf(bytes: Uint8Array): Promise<string> {
  const { extractText } = await import("unpdf");
  const { text } = await extractText(bytes, { mergePages: true });
  return typeof text === "string" ? text : "";
}

async function extrairTextoImagemOcr(bytes: Uint8Array): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  // Usa 'por' (português) para reconhecer acentos, "Transferência", "R$", datas e E2EID
  const worker = await createWorker("por");
  try {
    const {
      data: { text },
    } = await worker.recognize(Buffer.from(bytes));
    return text ?? "";
  } finally {
    await worker.terminate();
  }
}

/**
 * Analisa comprovante Pix 100% localmente (sem nenhuma chave de API externa):
 * - PDF: extrai texto nativo via `unpdf`
 * - JPG/PNG: executa OCR local via `tesseract.js`
 */
export async function analisarComprovanteLocal(
  bytes: Uint8Array,
  contentType: "image/jpeg" | "image/png" | "application/pdf",
  valorEsperado?: number,
): Promise<AnaliseComprovanteIA> {
  const texto =
    contentType === "application/pdf"
      ? await extrairTextoPdf(bytes)
      : await extrairTextoImagemOcr(bytes);

  const parsed = interpretarTextoComprovantePix(texto);

  // Se o documento contiver múltiplos valores em R$ (ex.: saldo + valor do Pix),
  // prioriza o valor que bate com o valor esperado do jogo para evitar falso negativo.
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
    destinatario_nome: parsed.destinatario_nome,
    destinatario_chave: parsed.destinatario_chave,
    motivo_rejeicao: parsed.motivo_rejeicao,
    provedor:
      contentType === "application/pdf"
        ? "local:pdf-text"
        : "local:tesseract-ocr",
  };
}
