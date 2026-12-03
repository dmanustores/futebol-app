"use client";

import { useSyncExternalStore } from "react";
import { NativeSwitch } from "@/src/components/NativeSwitch";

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

function MoonIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}

function SunIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  );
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
      <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#3c506f]/60 bg-[#0a2a6b]/55 px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#021849]/80 text-[#38c6ff]">
            {isDark ? <MoonIcon /> : <SunIcon />}
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-white">Aparência</p>
            <p className="truncate text-[10px] text-[#9fb3d1]">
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
    <div className="mb-3 flex items-center justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-[#f8fafc] px-3.5 py-2.5 dark:border-[#1e3a6e] dark:bg-[#0f2554]">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#021849] text-[#38c6ff] shadow-xs dark:bg-[#0066e6] dark:text-white">
          {isDark ? (
            <MoonIcon className="h-[18px] w-[18px]" />
          ) : (
            <SunIcon className="h-[18px] w-[18px]" />
          )}
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs font-bold text-[#1a1a2e] dark:text-white">
            Aparência
          </p>
          <p className="truncate text-[11px] text-[#5a6270] dark:text-[#9fb3d1]">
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
