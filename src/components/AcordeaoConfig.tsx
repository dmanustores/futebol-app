"use client";

import type { ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";

interface AcordeaoConfigProps {
  titulo: string;
  badge?: string;
  aberto: boolean;
  onToggle: () => void;
  alertaErro?: boolean;
  children: ReactNode;
}

/** Bloco recolhível no mesmo padrão visual de Permissões e Acessos. */
export function AcordeaoConfig({
  titulo,
  badge,
  aberto,
  onToggle,
  alertaErro = false,
  children,
}: AcordeaoConfigProps) {
  return (
    <div
      className={`overflow-hidden rounded-2xl border bg-white dark:bg-[#07152e] ${
        alertaErro
          ? "border-red-300 dark:border-red-500/60"
          : "border-[#e2e8f0] dark:border-[#1c3259]"
      }`}
    >
      <button
        type="button"
        aria-expanded={aberto}
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition hover:bg-[#f8fafc] dark:hover:bg-[#0a1c3d]"
      >
        <span className="flex min-w-0 items-center gap-2 text-xs font-extrabold text-[#1a1a2e] dark:text-white">
          {aberto ? (
            <ChevronDown
              size={ICON_SIZE.sm}
              strokeWidth={ICON_STROKE}
              className="shrink-0"
              aria-hidden="true"
            />
          ) : (
            <ChevronRight
              size={ICON_SIZE.sm}
              strokeWidth={ICON_STROKE}
              className="shrink-0"
              aria-hidden="true"
            />
          )}
          <span className="truncate">{titulo}</span>
        </span>
        {badge && (
          <span
            className={`max-w-[55%] shrink-0 truncate rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              alertaErro
                ? "bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300"
                : "bg-[#e8f4ff] text-[#0066e6] dark:bg-[#0d2147] dark:text-[#7fb3ff]"
            }`}
          >
            {badge}
          </span>
        )}
      </button>

      {aberto && (
        <div className="space-y-3.5 border-t border-[#e2e8f0] p-4 dark:border-[#1c3259]">
          {children}
        </div>
      )}
    </div>
  );
}
