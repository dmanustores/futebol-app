"use client";

import { useState } from "react";
import { Camera } from "lucide-react";
import { ICON_STROKE } from "@/src/components/uiTokens";
import { capturarPrintTelaAtual } from "@/src/lib/capturar-print-tela";
import { dispararAberturaFeedback } from "@/src/lib/feedback-evento";

interface BotaoReportarErroProps {
  mensagemErro: string;
  onAposCapturar?: () => void;
  className?: string;
}

export function montarTextoErroReportar(mensagemErro: string): string {
  const limpa = mensagemErro.trim().slice(0, 700);
  return `Erro exibido na tela: "${limpa}"\n\nO que eu estava fazendo: `;
}

export function BotaoReportarErro({
  mensagemErro,
  onAposCapturar,
  className,
}: BotaoReportarErroProps) {
  const [capturandoPrint, setCapturandoPrint] = useState(false);

  async function reportar() {
    if (!mensagemErro.trim() || capturandoPrint) return;
    setCapturandoPrint(true);
    try {
      const printArquivo = await capturarPrintTelaAtual();
      onAposCapturar?.();
      dispararAberturaFeedback({
        tipo: "bug",
        mensagem: montarTextoErroReportar(mensagemErro),
        printArquivo,
      });
    } finally {
      setCapturandoPrint(false);
    }
  }

  return (
    <button
      type="button"
      onClick={reportar}
      disabled={capturandoPrint}
      aria-label="Reportar erro com print da tela"
      title="Tirar print e abrir Feedback com este erro"
      className={
        className ??
        "inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full border border-red-300/70 bg-red-600/15 px-2.5 py-1 text-[11px] font-bold text-red-700 transition hover:bg-red-600/25 active:scale-[0.98] disabled:opacity-75 dark:border-red-400/40 dark:bg-red-500/20 dark:text-red-100 dark:hover:bg-red-500/30"
      }
    >
      <Camera size={13} strokeWidth={ICON_STROKE} aria-hidden="true" />
      <span>{capturandoPrint ? "Print..." : "Reportar"}</span>
    </button>
  );
}
