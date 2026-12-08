import type { PrintFeedbackArquivo } from "@/src/lib/feedback-evento";

const MAX_DIMENSAO_PX = 1280;
const QUALIDADE_JPEG = 0.72;
const MAX_BYTES_PRINT = 2 * 1024 * 1024; // 2 MB
const TIMEOUT_CAPTURA_MS = 3500;

function deveIncluirNoPrint(node: Node): boolean {
  if (!(node instanceof Element)) return true;
  if (node.getAttribute("data-ignorar-print") === "true") return false;
  if (node.tagName === "IFRAME" || node.tagName === "VIDEO") return false;
  if (node.classList.contains("leaflet-container")) return false;
  return true;
}

async function canvasParaPrintJpeg(
  origem: HTMLCanvasElement,
): Promise<PrintFeedbackArquivo | null> {
  let largura = origem.width;
  let altura = origem.height;
  if (largura <= 0 || altura <= 0) return null;

  let canvasFinal = origem;
  if (largura > MAX_DIMENSAO_PX || altura > MAX_DIMENSAO_PX) {
    const escala = MAX_DIMENSAO_PX / Math.max(largura, altura);
    largura = Math.max(1, Math.round(largura * escala));
    altura = Math.max(1, Math.round(altura * escala));

    const redimensionado = document.createElement("canvas");
    redimensionado.width = largura;
    redimensionado.height = altura;
    const ctx = redimensionado.getContext("2d");
    if (ctx) {
      ctx.drawImage(origem, 0, 0, largura, altura);
      canvasFinal = redimensionado;
    }
  }

  const blob = await new Promise<Blob | null>((resolve) =>
    canvasFinal.toBlob((b) => resolve(b), "image/jpeg", QUALIDADE_JPEG),
  );
  if (!blob || blob.size === 0 || blob.size > MAX_BYTES_PRINT) {
    return null;
  }

  return {
    nome: "print-erro-tela.jpg",
    blob,
    contentType: "image/jpeg",
    tamanhoBytes: blob.size,
  };
}

/**
 * Captura um print leve da tela atual direto no navegador (DOM -> JPEG <= 2 MB).
 * Em caso de bloqueio CORS/Safari ou timeout, retorna `null` silenciosamente sem travar o fluxo.
 */
export async function capturarPrintTelaAtual(): Promise<PrintFeedbackArquivo | null> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return null;
  }

  try {
    const { domToCanvas } = await import("modern-screenshot");
    const fundo =
      window.getComputedStyle(document.body).backgroundColor || "#f4f7fc";

    const tarefaCaptura = domToCanvas(document.body, {
      scale: 1,
      backgroundColor: fundo,
      maximumCanvasSize: MAX_DIMENSAO_PX,
      timeout: 2500,
      filter: deveIncluirNoPrint,
      fetch: {
        requestInit: { cache: "force-cache" },
      },
    });

    const timeout = new Promise<null>((resolve) =>
      window.setTimeout(() => resolve(null), TIMEOUT_CAPTURA_MS),
    );

    const canvas = await Promise.race([tarefaCaptura, timeout]);
    if (!canvas) return null;

    return await canvasParaPrintJpeg(canvas);
  } catch {
    return null;
  }
}
