"use client";

import { useEffect } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";

interface ToastProps {
  mensagem: string | null;
  tipo?: "sucesso" | "erro";
  onFechar: () => void;
}

/**
 * Aviso flutuante minimalista (não empurra o layout).
 * No celular fica logo acima da barra inferior; no computador no canto inferior direito.
 */
export function Toast({ mensagem, tipo = "sucesso", onFechar }: ToastProps) {
  useEffect(() => {
    if (!mensagem) return;
    const timer = setTimeout(onFechar, 2800);
    return () => clearTimeout(timer);
  }, [mensagem, onFechar]);

  if (!mensagem) return null;

  const estilos =
    tipo === "erro"
      ? "bg-red-600 text-white"
      : "bg-[#021849] text-white ring-1 ring-[#38c6ff]/40";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-none fixed inset-x-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-50 mx-auto inline-flex w-fit max-w-sm items-center gap-2 rounded-full px-4 py-2.5 text-center text-xs font-semibold shadow-lg lg:inset-x-auto lg:right-6 lg:bottom-6 ${estilos}`}
    >
      {tipo === "erro" ? (
        <AlertCircle size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} className="shrink-0" aria-hidden="true" />
      ) : (
        <CheckCircle2 size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} className="shrink-0 text-[#38c6ff]" aria-hidden="true" />
      )}
      <span>{mensagem}</span>
    </div>
  );
}
