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
): Promise<ArquivoPreparado> {
  if (arquivo.type === "application/pdf") {
    if (arquivo.size > MAX_BYTES) {
      throw new Error("O arquivo PDF deve ter no máximo 2 MB.");
    }
    return {
      blob: arquivo,
      contentType: "application/pdf",
      tamanhoBytes: arquivo.size,
    };
  }

  if (arquivo.type !== "image/jpeg" && arquivo.type !== "image/png") {
    throw new Error("Formato não suportado. Envie JPG, PNG ou PDF.");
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
      throw new Error("Não foi possível processar a imagem no navegador.");
    }
    ctx.drawImage(bitmap, 0, 0, largura, altura);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/jpeg", QUALIDADE_JPEG),
    );

    if (!blob) {
      throw new Error("Falha ao comprimir a imagem.");
    }
    if (blob.size > MAX_BYTES) {
      throw new Error(
        "A imagem comprimida ainda passou de 2 MB. Tente outra foto.",
      );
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
