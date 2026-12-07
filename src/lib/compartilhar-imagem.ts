export async function compartilharOuBaixarImagem(
  url: string,
  nomeArquivo: string,
  titulo: string,
): Promise<"compartilhado" | "baixado" | "cancelado"> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error("Não foi possível gerar a imagem.");
  }

  const blob = await res.blob();
  const arquivo = new File([blob], nomeArquivo, { type: "image/png" });

  if (
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [arquivo] })
  ) {
    try {
      await navigator.share({
        title: titulo,
        files: [arquivo],
      });
      return "compartilhado";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return "cancelado";
      }
      // Se falhar no share nativo, cai no download direto
    }
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = nomeArquivo;
    document.body.appendChild(link);
    link.click();
    link.remove();
    return "baixado";
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
