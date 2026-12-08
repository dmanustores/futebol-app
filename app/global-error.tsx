"use client";

import { useEffect } from "react";
import { reportarErroRadarCliente } from "@/src/components/RadarErrosClient";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    const detalhe = [
      error.digest ? `Digest: ${error.digest}` : null,
      error.stack ? error.stack.split("\n").slice(0, 12).join("\n") : null,
    ]
      .filter(Boolean)
      .join("\n");

    reportarErroRadarCliente({
      origem: "react_render",
      nivel: "fatal",
      codigo: error.digest ? `Global:${error.digest}` : error.name || "GlobalError",
      mensagem: error.message || "Falha crítica ao carregar o aplicativo.",
      detalheTecnico: detalhe || null,
    });
  }, [error]);

  return (
    <html lang="pt-BR">
      <body className="flex min-h-screen items-center justify-center bg-[#f4f7fc] px-4 text-[#1a1a2e] dark:bg-[#040b18] dark:text-[#f1f5f9]">
        <div className="w-full max-w-md rounded-2xl border border-[#e2e8f0] bg-white p-6 text-center shadow-sm dark:border-[#1e3a6e] dark:bg-[#0d1e3d]">
          <h1 className="text-lg font-extrabold">
            Não foi possível abrir o Peneira FC
          </h1>
          <p className="mt-2 text-xs text-[#5a6270] dark:text-[#cbd5e1]">
            O ocorrido já foi enviado automaticamente para o radar técnico.
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0066e6] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0052bd]"
          >
            Recarregar aplicativo
          </button>
        </div>
      </body>
    </html>
  );
}
