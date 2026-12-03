"use client";

import { Suspense, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export interface GrupoResumoNav {
  id: string;
  nome: string;
}

const STORAGE_KEY = "peneira_fc_grupo_ativo";
const EVENT_NAME = "peneira-grupo-change";

export function lerGrupoSalvo(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function assinarGrupoSalvo(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener(EVENT_NAME, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(EVENT_NAME, handler);
    window.removeEventListener("storage", handler);
  };
}

function salvarGrupoAtivo(id: string) {
  try {
    window.localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // ignora
  }
  window.dispatchEvent(new Event(EVENT_NAME));
}

function GrupoSeletorConteudo({
  grupos,
  variant,
}: {
  grupos: GrupoResumoNav[];
  variant: "mobile" | "sidebar";
}) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [aberto, setAberto] = useState(false);

  const grupoSalvo = useSyncExternalStore(
    assinarGrupoSalvo,
    lerGrupoSalvo,
    () => "",
  );

  if (grupos.length <= 1) return null;

  const grupoIdQuery = searchParams.get("grupoId") ?? "";
  const grupoAtual =
    grupos.find((g) => g.id === grupoIdQuery) ??
    grupos.find((g) => g.id === grupoSalvo) ??
    grupos[0];

  function selecionarGrupo(id: string) {
    setAberto(false);
    salvarGrupoAtivo(id);
    const params = new URLSearchParams(searchParams.toString());
    params.set("grupoId", id);
    router.replace(`${pathname}?${params.toString()}`);
  }

  if (variant === "sidebar") {
    return (
      <div className="mb-4 rounded-xl border border-[#3c506f]/60 bg-[#0a2a6b]/55 p-2">
        <label
          htmlFor="seletor-grupo-sidebar"
          className="mb-1 block px-1 text-[10px] font-bold uppercase tracking-widest text-[#8ca5c4]/90"
        >
          Grupo ativo
        </label>
        <select
          id="seletor-grupo-sidebar"
          value={grupoAtual.id}
          onChange={(e) => selecionarGrupo(e.target.value)}
          className="w-full rounded-lg border border-[#3c506f]/80 bg-[#021849] px-2.5 py-1.5 text-xs font-bold text-white outline-none transition focus:border-[#38c6ff]"
        >
          {grupos.map((g) => (
            <option key={g.id} value={g.id}>
              {g.nome}
            </option>
          ))}
        </select>
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        aria-label={`Trocar grupo ativo (${grupoAtual.nome})`}
        className="inline-flex max-w-[128px] items-center gap-1 rounded-full border border-[#38c6ff]/40 bg-[#0a2a6b] px-2.5 py-1.5 text-[11px] font-bold text-white shadow-xs transition active:scale-95"
      >
        <span className="truncate">{grupoAtual.nome}</span>
        <svg
          className="h-3 w-3 shrink-0 text-[#38c6ff]"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {aberto && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            aria-label="Fechar seletor de grupo"
            onClick={() => setAberto(false)}
            className="absolute inset-0 bg-[#021849]/60 backdrop-blur-[2px]"
          />
          <div className="absolute inset-x-0 bottom-0 rounded-t-3xl border-t border-[#e2e8f0] bg-white px-4 pt-3 pb-[max(1.5rem,calc(env(safe-area-inset-bottom)+1rem))] shadow-2xl dark:border-[#1e3a6e] dark:bg-[#0b1e47]">
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[#cbd5e1] dark:bg-[#274884]" />
            <div className="mb-3 flex items-center justify-between px-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[#5a6270] dark:text-[#9fb3d1]">
                Selecionar grupo
              </p>
              <button
                type="button"
                onClick={() => setAberto(false)}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-[#5a6270] hover:bg-[#f4f7fc]"
              >
                Fechar
              </button>
            </div>
            <div className="space-y-2">
              {grupos.map((g) => {
                const ativo = g.id === grupoAtual.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => selecionarGrupo(g.id)}
                    className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition ${
                      ativo
                        ? "border-[#0066e6] bg-[#e8f4ff] text-[#0066e6]"
                        : "border-[#e2e8f0] bg-[#f8fafc] text-[#1a1a2e] active:bg-[#f1f5f9]"
                    }`}
                  >
                    <span className="truncate text-sm font-bold">{g.nome}</span>
                    {ativo && (
                      <span className="shrink-0 rounded-full bg-[#0066e6] px-2 py-0.5 text-[10px] font-extrabold text-white">
                        Ativo
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function GrupoSeletorTopo({
  grupos,
  variant,
}: {
  grupos: GrupoResumoNav[];
  variant: "mobile" | "sidebar";
}) {
  if (grupos.length <= 1) return null;
  return (
    <Suspense fallback={null}>
      <GrupoSeletorConteudo grupos={grupos} variant={variant} />
    </Suspense>
  );
}
