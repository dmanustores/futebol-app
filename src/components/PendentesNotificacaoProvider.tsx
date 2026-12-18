"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { formatarTelefone } from "@/src/lib/telefone";
import { BotaoReportarErro } from "@/src/components/BotaoReportarErro";
import { useDialogA11y } from "@/src/components/useDialogA11y";
import type { PendenteResumo } from "@/src/server/pendentes";

const STORAGE_ADIADOS_KEY = "futebol_app_pendentes_adiados_v1";
const EVENTO_ADIADOS = "futebol_app_pendentes_adiados_change";
const INTERVALO_POLLING_MS = 30_000;

function assinarStorageAdiados(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(EVENTO_ADIADOS, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(EVENTO_ADIADOS, onStoreChange);
  };
}

function lerSnapshotAdiadosCliente(): string {
  try {
    return window.sessionStorage.getItem(STORAGE_ADIADOS_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function lerSnapshotAdiadosServidor(): string | null {
  return null;
}

function parseIdsAdiados(raw: string | null): Set<string> {
  if (!raw) return new Set();
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function salvarIdsAdiados(ids: Iterable<string>) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      STORAGE_ADIADOS_KEY,
      JSON.stringify(Array.from(new Set(ids))),
    );
    window.dispatchEvent(new Event(EVENTO_ADIADOS));
  } catch {
    // Ignora falha de storage em navegação privada restrita
  }
}

interface PendentesNotificacaoContextValue {
  podeGestao: boolean;
  pendentes: PendenteResumo[];
  total: number;
  modalAberto: boolean;
  abrirModal: () => void;
  fecharModal: () => void;
  recarregar: () => Promise<void>;
  removerLocal: (membroId: string) => void;
}

const PendentesNotificacaoContext =
  createContext<PendentesNotificacaoContextValue>({
    podeGestao: false,
    pendentes: [],
    total: 0,
    modalAberto: false,
    abrirModal: () => {},
    fecharModal: () => {},
    recarregar: async () => {},
    removerLocal: () => {},
  });

export function usePendentesNotificacao() {
  return useContext(PendentesNotificacaoContext);
}

interface ProviderProps {
  podeGestao: boolean;
  pendentesIniciais: PendenteResumo[];
  children: React.ReactNode;
}

export function PendentesNotificacaoProvider({
  podeGestao,
  pendentesIniciais,
  children,
}: ProviderProps) {
  const pathname = usePathname();
  const [pendentes, setPendentes] = useState<PendenteResumo[]>(
    podeGestao ? pendentesIniciais : [],
  );
  const [modalManualAberto, setModalManualAberto] = useState(false);
  const modalPendentesRef = useRef<HTMLDivElement>(null);
  const ultimaBuscaPendentesRef = useRef(0);
  const [acaoId, setAcaoId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tipo: "sucesso" | "erro";
    texto: string;
  } | null>(null);

  const snapshotAdiados = useSyncExternalStore(
    assinarStorageAdiados,
    lerSnapshotAdiadosCliente,
    lerSnapshotAdiadosServidor,
  );

  const idsAdiados = useMemo(
    () => parseIdsAdiados(snapshotAdiados),
    [snapshotAdiados],
  );

  // Abre automaticamente no cliente quando houver pendentes ainda não adiados na sessão
  const haPendenteNaoAdiado =
    snapshotAdiados !== null &&
    podeGestao &&
    pathname !== "/gestao/pendentes" &&
    pendentes.some((p) => !idsAdiados.has(p.id));

  const modalAberto = modalManualAberto || haPendenteNaoAdiado;

  const abrirModal = useCallback(() => {
    setFeedback(null);
    setModalManualAberto(true);
  }, []);

  const fecharModal = useCallback(() => {
    // Marca os IDs atuais como adiados na sessão, mantendo o banner e os badges insistentes
    const proximos = new Set(idsAdiados);
    for (const p of pendentes) {
      proximos.add(p.id);
    }
    salvarIdsAdiados(proximos);
    setModalManualAberto(false);
  }, [idsAdiados, pendentes]);

  useDialogA11y({
    aberto: podeGestao && modalAberto,
    onFechar: fecharModal,
    containerRef: modalPendentesRef,
  });

  const removerLocal = useCallback((membroId: string) => {
    setPendentes((prev) => prev.filter((p) => p.id !== membroId));
  }, []);

  const recarregar = useCallback(async () => {
    if (!podeGestao) return;
    ultimaBuscaPendentesRef.current = Date.now();
    try {
      const res = await fetch("/api/pendentes", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.pendentes)) {
        const novos = data.pendentes as PendenteResumo[];
        setPendentes((atual) => {
          if (
            atual.length === novos.length &&
            atual.every((item, i) => item.id === novos[i]?.id)
          ) {
            return atual;
          }
          return novos;
        });
      }
    } catch {
      // Silencioso para não incomodar em oscilações momentâneas de rede
    }
  }, [podeGestao]);

  // Polling periódico + atualização ao voltar para a aba (com throttle de 2s para evitar duplo disparo focus + visibilitychange)
  useEffect(() => {
    if (!podeGestao) return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void recarregar();
      }
    }, INTERVALO_POLLING_MS);

    const aoFocar = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - ultimaBuscaPendentesRef.current < 2000) return;
      void recarregar();
    };

    window.addEventListener("focus", aoFocar);
    document.addEventListener("visibilitychange", aoFocar);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", aoFocar);
      document.removeEventListener("visibilitychange", aoFocar);
    };
  }, [podeGestao, recarregar]);

  async function decidir(
    pendente: PendenteResumo,
    acao: "aprovar" | "recusar" | "adiar",
  ) {
    setAcaoId(pendente.id);
    setFeedback(null);

    try {
      const res = await fetch(
        `/api/grupos/${pendente.grupo_id}/pendentes/${pendente.id}/${acao}`,
        { method: "POST" },
      );
      const data = await res.json();
      if (!res.ok) {
        const jaProcessado =
          res.status === 409 ||
          res.status === 404 ||
          data.codigo === "cadastro_nao_esta_pendente" ||
          data.erro === "cadastro_nao_esta_pendente";

        if (jaProcessado) {
          const restantes = pendentes.filter((item) => item.id !== pendente.id);
          setPendentes(restantes);
          window.dispatchEvent(
            new CustomEvent("pendentes:atualizado", {
              detail: { membroId: pendente.id, grupoId: pendente.grupo_id, acao },
            }),
          );
          void recarregar();
          setFeedback({
            tipo: "sucesso",
            texto:
              data.erro && data.erro !== "cadastro_nao_esta_pendente"
                ? data.erro
                : "Este cadastro já foi processado anteriormente.",
          });
          if (restantes.length === 0) {
            window.setTimeout(() => {
              setModalManualAberto(false);
            }, 900);
          }
          return;
        }

        setFeedback({
          tipo: "erro",
          texto: data.erro || "Não foi possível processar a solicitação.",
        });
        return;
      }

      const restantes = pendentes.filter((item) => item.id !== pendente.id);
      setPendentes(restantes);
      setFeedback({
        tipo: "sucesso",
        texto:
          acao === "aprovar"
            ? `${pendente.usuario.nome} aprovado(a) com sucesso!`
            : acao === "adiar"
              ? `${pendente.usuario.nome} enviado(a) para "Aprovar depois" em Gestão → Pendentes.`
              : `Solicitação de ${pendente.usuario.nome} recusada.`,
      });

      // Dispara evento global caso a página /gestao/pendentes esteja montada
      window.dispatchEvent(
        new CustomEvent("pendentes:atualizado", {
          detail: { membroId: pendente.id, grupoId: pendente.grupo_id, acao },
        }),
      );

      if (restantes.length === 0) {
        window.setTimeout(() => {
          setModalManualAberto(false);
        }, 700);
      }
    } catch {
      setFeedback({
        tipo: "erro",
        texto: "Erro de conexão. Tente novamente.",
      });
    } finally {
      setAcaoId(null);
    }
  }

  const value = useMemo<PendentesNotificacaoContextValue>(
    () => ({
      podeGestao,
      pendentes,
      total: pendentes.length,
      modalAberto,
      abrirModal,
      fecharModal,
      recarregar,
      removerLocal,
    }),
    [
      podeGestao,
      pendentes,
      modalAberto,
      abrirModal,
      fecharModal,
      recarregar,
      removerLocal,
    ],
  );

  const gruposDistintos = useMemo(
    () => new Set(pendentes.map((p) => p.grupo_id)).size,
    [pendentes],
  );

  return (
    <PendentesNotificacaoContext.Provider value={value}>
      {children}

      {/* Modal / Menu de Aprovação Rápida */}
      {podeGestao && modalAberto && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-aprovacao"
        >
          <button
            type="button"
            aria-label="Minimizar menu de aprovações"
            onClick={fecharModal}
            className="absolute inset-0 bg-[#021849]/60 backdrop-blur-[2px]"
          />

          <div
            ref={modalPendentesRef}
            tabIndex={-1}
            className="relative z-10 flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-3xl border border-[#e2e8f0] bg-white shadow-2xl sm:max-w-lg sm:rounded-3xl"
          >
            {/* Cabeçalho */}
            <div className="flex items-start justify-between gap-3 border-b border-[#e2e8f0] bg-gradient-to-r from-[#f8fbff] to-[#eef5ff] px-5 py-4 text-[#0f172a] dark:border-[#1e3a6e] dark:from-[#021849] dark:via-[#06204f] dark:to-[#0a2a6b] dark:text-white">
              <div className="flex items-start gap-3">
                <span className="relative mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 ring-1 ring-amber-300 dark:bg-amber-400/20 dark:text-amber-300 dark:ring-amber-300/40">
                  <svg
                    className="h-5 w-5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                  </svg>
                  {pendentes.length > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[0.6875rem] font-extrabold text-white ring-2 ring-white dark:ring-[#021849]">
                      {pendentes.length}
                    </span>
                  )}
                </span>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                    Ação necessária
                  </p>
                  <h2
                    id="titulo-modal-aprovacao"
                    className="text-lg font-extrabold tracking-tight text-[#0f172a] dark:text-white"
                  >
                    {pendentes.length === 1
                      ? "1 cadastro aguardando aprovação"
                      : pendentes.length > 1
                        ? `${pendentes.length} cadastros aguardando aprovação`
                        : "Tudo aprovado!"}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#475569] dark:text-[#c5d5e9]">
                    Aprove ou recuse diretamente por aqui para liberar o acesso.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={fecharModal}
                aria-label="Fechar"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#d5dbe6] bg-white text-[#475569] transition hover:bg-[#f1f5f9] hover:text-[#0f172a] dark:border-white/15 dark:bg-white/10 dark:text-white/80 dark:hover:bg-white/20 dark:hover:text-white"
              >
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </div>

            {/* Conteúdo */}
            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
              {feedback && (
                <div
                  role={feedback.tipo === "erro" ? "alert" : "status"}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                    feedback.tipo === "sucesso"
                      ? "border-[#bfdbfe] bg-[#e8f4ff] text-[#0066e6]"
                      : "border-red-200 bg-red-50 text-red-700"
                  }`}
                >
                  <span className="min-w-0 flex-1 break-words">
                    {feedback.texto}
                  </span>
                  {feedback.tipo === "erro" && (
                    <BotaoReportarErro
                      mensagemErro={feedback.texto}
                      onAposCapturar={fecharModal}
                    />
                  )}
                </div>
              )}

              {pendentes.length === 0 ? (
                <div className="rounded-2xl bg-[#f4f7fc] p-6 text-center">
                  <p className="text-sm font-bold text-[#1a1a2e]">
                    Nenhuma aprovação pendente no momento.
                  </p>
                  <p className="mt-1 text-xs text-[#5a6270]">
                    Todas as solicitações foram tratadas.
                  </p>
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {pendentes.map((p) => {
                    const processando = acaoId === p.id;
                    return (
                      <li
                        key={p.id}
                        className="rounded-2xl border border-[#e2e8f0] bg-[#f8fafc] p-3.5 transition hover:border-[#cbd5e1]"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            {gruposDistintos > 1 && (
                              <span className="mb-1 inline-block rounded-full bg-[#e8f4ff] px-2 py-0.5 text-[0.6875rem] font-bold text-[#0066e6]">
                                {p.grupo_nome}
                              </span>
                            )}
                            <p className="truncate text-sm font-bold text-[#1a1a2e]">
                              {p.usuario.nome}{" "}
                              <span className="font-normal text-[#5a6270]">
                                ({p.apelido})
                              </span>
                            </p>
                            <p className="mt-0.5 text-xs text-[#5a6270]">
                              {formatarTelefone(p.usuario.telefone)} · Posição:{" "}
                              <span className="font-semibold capitalize text-[#1a1a2e]">
                                {p.posicao}
                              </span>
                              {gruposDistintos === 1 && (
                                <>
                                  {" "}
                                  ·{" "}
                                  <span className="font-medium text-[#1a1a2e]">
                                    {p.grupo_nome}
                                  </span>
                                </>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={processando}
                            onClick={() => decidir(p, "aprovar")}
                            className="flex-1 rounded-xl bg-[#0066e6] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
                          >
                            {processando ? "Processando..." : "Aprovar"}
                          </button>
                          <button
                            type="button"
                            disabled={processando}
                            onClick={() => decidir(p, "adiar")}
                            title="Guardar em Gestão → Pendentes (Para aprovar depois) sem travar os alertas"
                            className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 transition hover:bg-amber-100 disabled:opacity-60 dark:border-amber-400/40 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-950/70"
                          >
                            Depois
                          </button>
                          <button
                            type="button"
                            disabled={processando}
                            onClick={() => decidir(p, "recusar")}
                            className="rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-bold text-red-700 transition hover:bg-red-50 disabled:opacity-60"
                          >
                            Recusar
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Rodapé */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e2e8f0] bg-[#f8fafc] px-5 py-3">
              <Link
                href="/gestao/pendentes"
                onClick={() => setModalManualAberto(false)}
                className="text-xs font-bold text-[#0066e6] hover:underline"
              >
                Abrir tela completa de pendentes →
              </Link>
              <button
                type="button"
                onClick={fecharModal}
                className="rounded-xl border border-[#cbd5e1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#5a6270] transition hover:bg-[#f1f5f9] hover:text-[#1a1a2e]"
              >
                {pendentes.length > 0 ? "Lembrar depois" : "Fechar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </PendentesNotificacaoContext.Provider>
  );
}

/**
 * Banner insistente exibido no topo da área principal enquanto houver
 * qualquer aprovação pendente (exceto na própria tela /gestao/pendentes).
 */
export function PendentesBannerInsistente() {
  const pathname = usePathname();
  const { podeGestao, total, abrirModal } = usePendentesNotificacao();

  if (!podeGestao || total === 0 || pathname === "/gestao/pendentes") {
    return null;
  }

  return (
    <div
      role="alert"
      className="mx-auto mb-5 flex max-w-4xl flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-amber-400 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 px-4 py-3 shadow-sm"
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm">
          <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
            <span className="relative inline-flex h-3.5 w-3.5 rounded-full bg-red-600 ring-2 ring-amber-500" />
          </span>
          <svg
            aria-hidden="true"
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.73 21a2 2 0 0 1-3.46 0" />
          </svg>
        </span>

        <div className="min-w-0">
          <p className="text-sm font-extrabold text-amber-950">
            {total === 1
              ? "1 cadastro aguardando sua aprovação"
              : `${total} cadastros aguardando sua aprovação`}
          </p>
          <p className="text-xs font-medium text-amber-800">
            Novos jogadores não conseguem acessar o grupo até serem aprovados.
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={abrirModal}
        className="shrink-0 rounded-xl bg-amber-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-amber-700 active:scale-[0.98]"
      >
        Aprovar agora
      </button>
    </div>
  );
}
