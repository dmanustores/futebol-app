"use client";

import { Shuffle, SlidersHorizontal, X } from "lucide-react";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";

export interface SorteioOpcaoBase {
  id: string;
  versao: number;
  tipo: "automatico" | "manual";
  status: string;
}

interface EscolherSorteioManualModalProps {
  aberto: boolean;
  sorteios: SorteioOpcaoBase[];
  sorteioAtualId?: string | null;
  processando: boolean;
  onEscolher: (copiarDeSorteioId?: string) => void;
  onFechar: () => void;
}

/**
 * Pergunta ao ADM/Fiscal se deseja aproveitar a base de algum sorteio anterior
 * ou começar os times do zero ao abrir a montagem manual.
 */
export function EscolherSorteioManualModal({
  aberto,
  sorteios,
  sorteioAtualId,
  processando,
  onEscolher,
  onFechar,
}: EscolherSorteioManualModalProps) {
  if (!aberto) return null;

  const autos = sorteios.filter((s) => s.tipo === "automatico");
  const manuais = sorteios.filter((s) => s.tipo === "manual");

  const itens = sorteios.map((s) => {
    if (s.tipo === "automatico") {
      const idx = autos.findIndex((a) => a.id === s.id);
      return { ...s, rotulo: `Sorteio ${idx + 1}`, ehManual: false };
    }
    const idx = manuais.findIndex((m) => m.id === s.id);
    return {
      ...s,
      rotulo:
        manuais.length > 1
          ? `Time Montagem Manual #${idx + 1}`
          : "Time Montagem Manual",
      ehManual: true,
    };
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-base-manual"
    >
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2
              id="titulo-modal-base-manual"
              className="text-base font-extrabold text-[#1a1a2e]"
            >
              Aproveitar algum sorteio?
            </h2>
            <p className="mt-0.5 text-xs text-[#5a6270]">
              Escolha um sorteio para editar os times ou comece do zero.
            </p>
          </div>
          <button
            type="button"
            disabled={processando}
            onClick={onFechar}
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-[#5a6270] hover:bg-[#f1f5f9]"
          >
            <X size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {itens.map((item) => {
            const atual = item.id === sorteioAtualId;
            return (
              <button
                key={item.id}
                type="button"
                disabled={processando}
                onClick={() => onEscolher(item.id)}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-3 text-left text-xs font-bold transition active:scale-[0.98] disabled:opacity-50 ${
                  atual
                    ? "border-[#0066e6] bg-[#e8f4ff] text-[#021849]"
                    : "border-[#e2e8f0] bg-[#f8fafc] text-[#1a1a2e] hover:border-[#0066e6]"
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  {item.ehManual ? (
                    <SlidersHorizontal
                      size={ICON_SIZE.sm}
                      strokeWidth={ICON_STROKE}
                      className="text-[#021849]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Shuffle
                      size={ICON_SIZE.sm}
                      strokeWidth={ICON_STROKE}
                      className="text-[#0066e6]"
                      aria-hidden="true"
                    />
                  )}
                  <span>{item.rotulo}</span>
                </span>
                {atual && (
                  <span className="rounded-full bg-[#0066e6] px-2 py-0.5 text-[0.625rem] font-bold text-white">
                    Atual
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={processando}
          onClick={() => onEscolher(undefined)}
          className="flex w-full min-h-11 items-center justify-center rounded-xl border border-dashed border-[#cbd5e1] bg-white px-4 py-2.5 text-xs font-bold text-[#5a6270] transition hover:border-[#0066e6] hover:text-[#0066e6] disabled:opacity-50"
        >
          Começar do zero (times vazios)
        </button>
      </div>
    </div>
  );
}
