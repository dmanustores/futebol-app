"use client";

import { useEffect } from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";

interface ToastProps {
  mensagem: string | null;
  tipo?: "sucesso" | "erro";
  duracaoMs?: number;
  onFechar: () => void;
}

/**
 * Aviso flutuante minimalista (não empurra o layout).
 * No celular fica logo acima da barra inferior; no computador no canto inferior direito.
 */
export function Toast({ mensagem, tipo = "sucesso", duracaoMs, onFechar }: ToastProps) {
  const tempoExibicao = duracaoMs ?? (tipo === "erro" ? 9000 : 4000);

  useEffect(() => {
    if (!mensagem) return;
    const timer = setTimeout(onFechar, tempoExibicao);
    return () => clearTimeout(timer);
  }, [mensagem, tempoExibicao, onFechar]);

  if (!mensagem) return null;

  const estilos =
    tipo === "erro"
      ? "bg-red-600 text-white"
      : "bg-[#021849] text-white ring-1 ring-[#38c6ff]/40";

  return (
    <div
      role={tipo === "erro" ? "alert" : "status"}
      aria-live={tipo === "erro" ? "assertive" : "polite"}
      className={`pointer-events-auto fixed inset-x-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-50 mx-auto inline-flex w-fit max-w-md items-center gap-2.5 rounded-2xl px-4 py-3 text-left text-xs font-semibold leading-snug shadow-lg lg:inset-x-auto lg:right-6 lg:bottom-6 ${estilos}`}
    >
      {tipo === "erro" ? (
        <AlertCircle size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} className="shrink-0" aria-hidden="true" />
      ) : (
        <CheckCircle2 size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} className="shrink-0 text-[#38c6ff]" aria-hidden="true" />
      )}
      <span className="flex-1">{mensagem}</span>
      <button
        type="button"
        onClick={onFechar}
        aria-label="Fechar aviso"
        className="ml-1 shrink-0 rounded-full p-1 opacity-80 transition hover:bg-white/15 hover:opacity-100"
      >
        <X size={14} strokeWidth={ICON_STROKE} aria-hidden="true" />
      </button>
    </div>
  );
}
