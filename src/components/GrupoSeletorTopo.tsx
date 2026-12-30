"use client";

import {
  Suspense,
  useCallback,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { PlanoBadge } from "@/src/components/PlanoBadge";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import { useDialogA11y } from "@/src/components/useDialogA11y";

export interface GrupoResumoNav {
  id: string;
  nome: string;
  situacaoPlano?: {
    planoEfetivo: "basic" | "pro";
    emTrial?: boolean;
  };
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

export function limparGrupoSalvo(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignora
  }
  window.dispatchEvent(new Event(EVENT_NAME));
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

export function useGrupoSalvo(): string {
  return useSyncExternalStore(assinarGrupoSalvo, lerGrupoSalvo, () => "");
}

/**
 * Sincroniza o grupo ativo da página com `?grupoId=` e `localStorage` (`GrupoSeletorTopo`).
 * Sempre que o usuário troca de grupo no cabeçalho ou no seletor local, ambos permanecem alinhados.
 */
export function useSelecaoGrupoSincronizada(
  grupos: Array<{ id: string }>,
  grupoIdExterno?: string | null,
): [string, (novoId: string) => void] {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const grupoSalvo = useGrupoSalvo();
  const grupoIdQuery = grupoIdExterno ?? searchParams.get("grupoId");

  const grupoId =
    (grupoIdQuery && grupos.some((g) => g.id === grupoIdQuery)
      ? grupoIdQuery
      : null) ??
    (grupoSalvo && grupos.some((g) => g.id === grupoSalvo)
      ? grupoSalvo
      : null) ??
    grupos[0]?.id ??
    "";

  const selecionarGrupo = useCallback(
    (novoId: string) => {
      salvarGrupoAtivo(novoId);
      if (searchParams.get("grupoId")) {
        const params = new URLSearchParams({ grupoId: novoId });
        router.replace(`${pathname}?${params.toString()}`);
      }
    },
    [pathname, router, searchParams],
  );

  return [grupoId, selecionarGrupo];
}

export function salvarGrupoAtivo(id: string) {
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
  const sheetRef = useRef<HTMLDivElement>(null);

  useDialogA11y({
    aberto,
    onFechar: () => setAberto(false),
    containerRef: sheetRef,
  });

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
    const params = new URLSearchParams({ grupoId: id });
    router.replace(`${pathname}?${params.toString()}`);
  }

  if (variant === "sidebar") {
    return (
      <div className="mb-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-2 dark:border-[#3c506f]/60 dark:bg-[#0a2a6b]/55">
        <label
          htmlFor="seletor-grupo-sidebar"
          className="mb-1 block px-1 text-[0.6875rem] font-bold uppercase tracking-widest text-[#5a6270] dark:text-[#8ca5c4]/90"
        >
          Grupo ativo
        </label>
        <select
          id="seletor-grupo-sidebar"
          value={grupoAtual.id}
          onChange={(e) => selecionarGrupo(e.target.value)}
          className="w-full rounded-lg border border-[#d5dbe6] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0f172a] outline-none transition focus:border-[#0066e6] dark:border-[#3c506f]/80 dark:bg-[#021849] dark:text-white dark:focus:border-[#38c6ff]"
        >
          {grupos.map((g) => {
            const labelPlano = g.situacaoPlano
              ? g.situacaoPlano.planoEfetivo === "pro"
                ? "PRO"
                : "Basic"
              : null;
            return (
              <option key={g.id} value={g.id}>
                {labelPlano ? `${g.nome} · ${labelPlano}` : g.nome}
              </option>
            );
          })}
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
        className="inline-flex min-h-11 max-w-[8.25rem] items-center gap-1 rounded-full border border-[#bfdbfe] bg-[#e8f4ff] px-2.5 py-1.5 text-xs font-bold text-[#0052bd] shadow-xs transition active:scale-95 dark:border-[#38c6ff]/40 dark:bg-[#0a2a6b] dark:text-white"
      >
        <span className="truncate">{grupoAtual.nome}</span>
        <ChevronDown
          size={ICON_SIZE.sm}
          strokeWidth={ICON_STROKE}
          className="h-3.5 w-3.5 shrink-0 text-[#0066e6] dark:text-[#38c6ff]"
          aria-hidden="true"
        />
      </button>

      {aberto &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Selecionar grupo"
            className="fixed inset-0 z-[70] lg:hidden"
          >
            <button
              type="button"
              tabIndex={-1}
              aria-label="Fechar seletor de grupo"
              onClick={() => setAberto(false)}
              className="absolute inset-0 bg-[#021849]/60 backdrop-blur-[2px]"
            />
            <div
              ref={sheetRef}
              tabIndex={-1}
              className="absolute inset-x-0 bottom-0 rounded-t-3xl border-t border-[#e2e8f0] bg-white px-4 pt-3 pb-[max(2rem,calc(env(safe-area-inset-bottom)+1.25rem))] shadow-2xl dark:border-[#1e3a6e] dark:bg-[#0b1e47]"
            >
              <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[#cbd5e1] dark:bg-[#274884]" />
              <div className="mb-3 flex items-center justify-between px-1">
                <p className="text-xs font-bold uppercase tracking-wider text-[#5a6270] dark:text-[#9fb3d1]">
                  Selecionar grupo
                </p>
                <button
                  type="button"
                  onClick={() => setAberto(false)}
                  className="inline-flex min-h-11 items-center rounded-lg px-3 text-xs font-semibold text-[#5a6270] hover:bg-[#f4f7fc] dark:text-[#9fb3d1] dark:hover:bg-[#102857]"
                >
                  Fechar
                </button>
              </div>
              <div className="max-h-[65vh] space-y-2 overflow-y-auto">
                {grupos.map((g) => {
                  const ativo = g.id === grupoAtual.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => selecionarGrupo(g.id)}
                      className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition ${
                        ativo
                          ? "border-[#0066e6] bg-[#e8f4ff] text-[#0066e6] dark:bg-[#0e2d66] dark:text-[#60b5ff]"
                          : "border-[#e2e8f0] bg-[#f8fafc] text-[#1a1a2e] active:bg-[#f1f5f9] dark:border-[#1e3a6e] dark:bg-[#081636] dark:text-white dark:active:bg-[#102857]"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-sm font-bold">{g.nome}</span>
                        {g.situacaoPlano && (
                          <PlanoBadge
                            planoEfetivo={g.situacaoPlano.planoEfetivo}
                            emTrial={g.situacaoPlano.emTrial}
                          />
                        )}
                      </div>
                      {ativo && (
                        <span className="shrink-0 rounded-full bg-[#0066e6] px-2.5 py-0.5 text-xs font-extrabold text-white">
                          Ativo
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body,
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
