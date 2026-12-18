"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { NativeSwitch } from "@/src/components/NativeSwitch";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";

const STORAGE_KEY = "peneira_fc_theme";
const EVENT_NAME = "peneira-theme-change";

type ThemeMode = "light" | "dark";

function lerTemaAtual(): ThemeMode {
  if (typeof window === "undefined") return "light";
  try {
    const salvo = window.localStorage.getItem(STORAGE_KEY);
    if (salvo === "dark" || salvo === "light") return salvo;
  } catch {
    // ignora
  }
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function assinarTema(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener(EVENT_NAME, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(EVENT_NAME, handler);
    window.removeEventListener("storage", handler);
  };
}

function aplicarTema(novo: ThemeMode) {
  if (typeof document !== "undefined") {
    document.documentElement.classList.toggle("dark", novo === "dark");
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, novo);
  } catch {
    // ignora
  }
  window.dispatchEvent(new Event(EVENT_NAME));
}

export function ThemeToggle({
  variant = "drawer",
}: {
  variant?: "drawer" | "sidebar";
}) {
  const tema = useSyncExternalStore(assinarTema, lerTemaAtual, () => "light");
  const isDark = tema === "dark";

  function alternar() {
    aplicarTema(isDark ? "light" : "dark");
  }

  if (variant === "sidebar") {
    return (
      <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 dark:border-[#3c506f]/60 dark:bg-[#0a2a6b]/55">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#e8f4ff] text-[#0066e6] dark:bg-[#021849]/80 dark:text-[#38c6ff]">
            {isDark ? (
              <Moon size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
            ) : (
              <Sun size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-[#0f172a] dark:text-white">Aparência</p>
            <p className="truncate text-xs text-[#5a6270] dark:text-[#c5d5e9]">
              {isDark ? "Modo escuro" : "Modo claro"}
            </p>
          </div>
        </div>
        <NativeSwitch
          checked={isDark}
          onChange={alternar}
          ariaLabel={isDark ? "Ativar modo claro" : "Ativar modo escuro"}
        />
      </div>
    );
  }

  return (
    <div className="mb-3 flex min-h-12 items-center justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-[#f8fafc] px-3.5 py-2.5 dark:border-[#1e3a6e] dark:bg-[#0f2554]">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e8f4ff] text-[#0066e6] shadow-xs dark:bg-[#0066e6] dark:text-white">
          {isDark ? (
            <Moon size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
          ) : (
            <Sun size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
          )}
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs font-bold text-[#1a1a2e] dark:text-white">
            Aparência
          </p>
          <p className="truncate text-xs text-[#5a6270] dark:text-[#9fb3d1]">
            {isDark ? "Modo escuro ativado" : "Modo claro ativado"}
          </p>
        </div>
      </div>
      <NativeSwitch
        checked={isDark}
        onChange={alternar}
        ariaLabel={isDark ? "Ativar modo claro" : "Ativar modo escuro"}
      />
    </div>
  );
}
