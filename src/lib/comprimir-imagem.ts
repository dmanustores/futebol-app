import {
  PIX_MENSAGENS,
  type TomMensagens,
} from "@/src/domain/mensagens-catalogo";

const MAX_DIMENSAO_PX = 1280;
const QUALIDADE_JPEG = 0.7;
const MAX_BYTES = 2 * 1024 * 1024; // 2 MB

export interface ArquivoPreparado {
  blob: Blob;
  contentType: "image/jpeg" | "image/png" | "application/pdf";
  tamanhoBytes: number;
}

/**
 * PRD 12.1:
 * - Formatos aceitos: JPG, PNG e PDF.
 * - Imagens são redimensionadas e comprimidas no navegador (máx. 1280px, qualidade 70%).
 * - Limite de 2 MB por arquivo.
 */
export async function prepararComprovanteParaUpload(
  arquivo: File,
  tom: TomMensagens = "padrao",
): Promise<ArquivoPreparado> {
  if (arquivo.type === "application/pdf") {
    if (arquivo.size > MAX_BYTES) {
      throw new Error(PIX_MENSAGENS.tamanhoMaximo2Mb(tom, true));
    }
    return {
      blob: arquivo,
      contentType: "application/pdf",
      tamanhoBytes: arquivo.size,
    };
  }

  if (arquivo.type !== "image/jpeg" && arquivo.type !== "image/png") {
    throw new Error(PIX_MENSAGENS.formatoNaoAceito(tom));
  }

  const bitmap = await createImageBitmap(arquivo);
  try {
    let largura = bitmap.width;
    let altura = bitmap.height;

    if (largura > MAX_DIMENSAO_PX || altura > MAX_DIMENSAO_PX) {
      const escala = MAX_DIMENSAO_PX / Math.max(largura, altura);
      largura = Math.round(largura * escala);
      altura = Math.round(altura * escala);
    }

    const canvas = document.createElement("canvas");
    canvas.width = largura;
    canvas.height = altura;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error(PIX_MENSAGENS.erroProcessarImagem(tom));
    }
    ctx.drawImage(bitmap, 0, 0, largura, altura);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/jpeg", QUALIDADE_JPEG),
    );

    if (!blob) {
      throw new Error(PIX_MENSAGENS.falhaComprimirImagem(tom));
    }
    if (blob.size > MAX_BYTES) {
      throw new Error(PIX_MENSAGENS.imagemComprimidaGrande(tom));
    }

    return {
      blob,
      contentType: "image/jpeg",
      tamanhoBytes: blob.size,
    };
  } finally {
    bitmap.close();
  }
}
