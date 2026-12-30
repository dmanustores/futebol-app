"use client";

import { Crown } from "lucide-react";

export function PlanoBadge({
  planoEfetivo,
  emTrial = false,
  compacto = false,
}: {
  planoEfetivo: "basic" | "pro";
  emTrial?: boolean;
  compacto?: boolean;
}) {
  const ehPro = planoEfetivo === "pro";

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border font-extrabold uppercase tracking-wide ${
        compacto ? "px-1.5 py-0.5 text-[9px]" : "px-2.5 py-0.5 text-[10px]"
      } ${
        ehPro
          ? "border-[#bfdbfe] bg-[#e8f4ff] text-[#0066e6] dark:border-[#38c6ff]/40 dark:bg-[#0066e6]/25 dark:text-[#38c6ff]"
          : "border-[#cbd5e1] bg-[#f1f5f9] text-[#475569] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#c5d5e9]"
      }`}
    >
      {ehPro && (
        <Crown
          className={`${compacto ? "h-2.5 w-2.5" : "h-3 w-3"} text-amber-500`}
          aria-hidden="true"
        />
      )}
      <span>
        {ehPro ? "PRO" : "Basic"}
        {!compacto && emTrial ? " · Trial" : ""}
      </span>
    </span>
  );
}
