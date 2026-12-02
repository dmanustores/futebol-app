"use client";

import { useEffect } from "react";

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
    const timer = setTimeout(onFechar, 2500);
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
      className={`pointer-events-none fixed inset-x-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-50 mx-auto w-fit max-w-sm rounded-full px-4 py-2.5 text-center text-xs font-semibold shadow-lg md:inset-x-auto md:right-6 md:bottom-6 ${estilos}`}
    >
      {mensagem}
    </div>
  );
}
