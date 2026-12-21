"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Camera, CheckCircle2, X } from "lucide-react";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import { capturarPrintTelaAtual } from "@/src/lib/capturar-print-tela";
import { dispararAberturaFeedback } from "@/src/lib/feedback-evento";

interface ToastProps {
  mensagem: string | null;
  tipo?: "sucesso" | "erro";
  duracaoMs?: number;
  ocultarReportar?: boolean;
  onFechar: () => void;
}

function montarTextoErroToast(mensagemErro: string): string {
  const limpa = mensagemErro.trim().slice(0, 700);
  return `Erro exibido na tela: "${limpa}"\n\nO que eu estava fazendo: `;
}

/**
 * Aviso flutuante minimalista (não empurra o layout).
 * No celular fica logo acima da barra inferior; no computador no canto inferior direito.
 */
export function Toast({
  mensagem,
  tipo = "sucesso",
  duracaoMs,
  ocultarReportar = false,
  onFechar,
}: ToastProps) {
  const tempoExibicao = duracaoMs ?? (tipo === "erro" ? 9000 : 4000);
  const [capturandoPrint, setCapturandoPrint] = useState(false);

  useEffect(() => {
    if (!mensagem || capturandoPrint) return;
    const timer = setTimeout(onFechar, tempoExibicao);
    return () => clearTimeout(timer);
  }, [mensagem, tempoExibicao, capturandoPrint, onFechar]);

  if (!mensagem) return null;

  async function reportarErroComPrint() {
    if (!mensagem || capturandoPrint) return;
    setCapturandoPrint(true);
    try {
      const printArquivo = await capturarPrintTelaAtual();
      onFechar();
      dispararAberturaFeedback({
        tipo: "bug",
        mensagem: montarTextoErroToast(mensagem),
        printArquivo,
      });
    } finally {
      setCapturandoPrint(false);
    }
  }

  const estilos =
    tipo === "erro"
      ? "bg-red-600 text-white ring-2 ring-red-300/80 shadow-[0_12px_32px_rgba(0,0,0,0.45)]"
      : "bg-emerald-600 text-white ring-2 ring-emerald-300/80 shadow-[0_12px_32px_rgba(0,0,0,0.45)]";

  return (
    <div
      role={tipo === "erro" ? "alert" : "status"}
      aria-live={tipo === "erro" ? "assertive" : "polite"}
      className={`pointer-events-auto fixed inset-x-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-50 mx-auto inline-flex w-fit max-w-md items-center gap-2 rounded-2xl px-3.5 py-2.5 text-left text-xs font-semibold leading-snug lg:inset-x-auto lg:right-6 lg:bottom-6 ${estilos}`}
    >
      {tipo === "erro" ? (
        <AlertCircle size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} className="shrink-0" aria-hidden="true" />
      ) : (
        <CheckCircle2 size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} className="shrink-0 text-white" aria-hidden="true" />
      )}
      <span className="min-w-0 flex-1 break-words">{mensagem}</span>
      {tipo === "erro" && !ocultarReportar && (
        <button
          type="button"
          onClick={reportarErroComPrint}
          disabled={capturandoPrint}
          aria-label="Reportar erro com print da tela"
          title="Tirar print e abrir Feedback com este erro"
          className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-white/30 active:scale-[0.98] disabled:opacity-75"
        >
          <Camera size={13} strokeWidth={ICON_STROKE} aria-hidden="true" />
          <span>{capturandoPrint ? "Print..." : "Reportar"}</span>
        </button>
      )}
      <button
        type="button"
        onClick={onFechar}
        disabled={capturandoPrint}
        aria-label="Fechar aviso"
        className="shrink-0 rounded-full p-1.5 opacity-80 transition hover:bg-white/15 hover:opacity-100 disabled:opacity-50"
      >
        <X size={14} strokeWidth={ICON_STROKE} aria-hidden="true" />
      </button>
    </div>
  );
}
