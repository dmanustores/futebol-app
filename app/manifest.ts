import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Lista de Futebol",
    short_name: "Futebol",
    description: "Lista semanal, pagamentos e sorteio equilibrado de times de futebol.",
    start_url: "/inicio",
    display: "standalone",
    background_color: "#f5f7fa",
    theme_color: "#03173d",
    lang: "pt-BR",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
