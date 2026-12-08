"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { reportarErroRadarCliente } from "@/src/components/RadarErrosClient";
import {
  BUTTON_BASE,
  BUTTON_VARIANTS,
  ICON_SIZE,
  ICON_STROKE,
} from "@/src/components/uiTokens";

export default function AppError({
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
      nivel: "erro",
      codigo: error.digest ? `React:${error.digest}` : error.name || "ReactError",
      mensagem: error.message || "Falha ao carregar esta tela.",
      detalheTecnico: detalhe || null,
    });
  }, [error]);

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-[#e2e8f0] bg-white p-6 text-center shadow-sm dark:border-[#1e3a6e] dark:bg-[#0d1e3d]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600 dark:bg-red-500/20 dark:text-red-300">
          <AlertTriangle size={ICON_SIZE.lg} strokeWidth={ICON_STROKE} aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-lg font-extrabold text-[#1a1a2e] dark:text-[#f1f5f9]">
          Ops! Algo deu errado nesta tela
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-[#5a6270] dark:text-[#cbd5e1]">
          O erro já foi registrado automaticamente para análise. Tente recarregar a tela ou voltar para o início.
        </p>

        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={reset}
            className={`${BUTTON_BASE} ${BUTTON_VARIANTS.primary}`}
          >
            <RotateCcw size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
            <span>Tentar novamente</span>
          </button>
          <Link
            href="/inicio"
            className={`${BUTTON_BASE} ${BUTTON_VARIANTS.secondary}`}
          >
            Voltar ao início
          </Link>
        </div>
      </div>
    </main>
  );
}
