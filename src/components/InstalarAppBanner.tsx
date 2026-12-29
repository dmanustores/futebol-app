"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Smartphone, X } from "lucide-react";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import { useDialogA11y } from "@/src/components/useDialogA11y";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type Plataforma = "ios" | "android" | "desktop";

interface AmbienteMobile {
  plataforma: Plataforma;
  isStandalone: boolean;
  isInAppBrowser: boolean;
  hidratado: boolean;
}

const AMBIENTE_SERVIDOR: AmbienteMobile = {
  plataforma: "desktop",
  isStandalone: true,
  isInAppBrowser: false,
  hidratado: false,
};

const STORAGE_MODAL_KEY = "futebol_app_install_modal_dismissed_v1";
const STORAGE_INSTALADO_KEY = "futebol_app_pwa_instalado_v1";
const STORAGE_BANNER_DISMISS_DAY_KEY = "futebol_app_install_banner_dismiss_day_v1";
const EVENTO_INSTALACAO = "futebol_app_pwa_instalacao_change";
const EVENTO_BANNER_HOJE = "futebol_app_install_banner_day_change";

const DISPLAY_MODES_INSTALADOS = [
  "(display-mode: standalone)",
  "(display-mode: minimal-ui)",
  "(display-mode: window-controls-overlay)",
  "(display-mode: fullscreen)",
  "(display-mode: tabbed)",
];

function verificarModoAppInstalado(): boolean {
  if (typeof window === "undefined") return true;
  const algumDisplayMode = DISPLAY_MODES_INSTALADOS.some((query) => {
    try {
      return Boolean(window.matchMedia?.(query)?.matches);
    } catch {
      return false;
    }
  });
  const iosStandalone = Boolean(
    (window.navigator as { standalone?: boolean }).standalone,
  );
  const androidTwa =
    typeof document !== "undefined" &&
    document.referrer.startsWith("android-app://");

  return algumDisplayMode || iosStandalone || androidTwa;
}

function lerFlagInstalado(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(STORAGE_INSTALADO_KEY) === "1";
  } catch {
    return false;
  }
}

function salvarFlagInstalado(instalado: boolean) {
  if (typeof window === "undefined") return;
  try {
    if (instalado) {
      window.localStorage.setItem(STORAGE_INSTALADO_KEY, "1");
    } else {
      window.localStorage.removeItem(STORAGE_INSTALADO_KEY);
    }
    window.dispatchEvent(new Event(EVENTO_INSTALACAO));
  } catch {
    // ignora em modo privado restrito
  }
}

let ultimoSnapshotKey = "";
let ultimoSnapshotValor: AmbienteMobile = AMBIENTE_SERVIDOR;

function obterAmbienteCliente(): AmbienteMobile {
  const ua = window.navigator.userAgent || "";
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (window.navigator.platform === "MacIntel" &&
      window.navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isStandalone = verificarModoAppInstalado() || lerFlagInstalado();
  const isInAppBrowser =
    /WhatsApp|Instagram|FBAN|FBAV|Line\/|Twitter|TikTok/i.test(ua);
  const plataforma: Plataforma = isIos
    ? "ios"
    : isAndroid
      ? "android"
      : "desktop";

  const key = `${plataforma}|${isStandalone}|${isInAppBrowser}`;
  if (key === ultimoSnapshotKey) {
    return ultimoSnapshotValor;
  }

  ultimoSnapshotKey = key;
  ultimoSnapshotValor = {
    plataforma,
    isStandalone,
    isInAppBrowser,
    hidratado: true,
  };
  return ultimoSnapshotValor;
}

function assinarAmbiente(onChange: () => void) {
  const cleanups: Array<() => void> = [];

  for (const query of DISPLAY_MODES_INSTALADOS) {
    try {
      const mq = window.matchMedia?.(query);
      if (mq?.addEventListener) {
        mq.addEventListener("change", onChange);
        cleanups.push(() => mq.removeEventListener("change", onChange));
      }
    } catch {
      // ignora
    }
  }

  window.addEventListener("storage", onChange);
  window.addEventListener(EVENTO_INSTALACAO, onChange);
  cleanups.push(() => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENTO_INSTALACAO, onChange);
  });

  return () => {
    for (const fn of cleanups) fn();
  };
}

function assinarNada() {
  return () => {};
}

function obterDispensadoSessao(): boolean {
  try {
    return window.sessionStorage.getItem(STORAGE_MODAL_KEY) === "1";
  } catch {
    return false;
  }
}

function obterDataLocalHoje(): string {
  const agora = new Date();
  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, "0");
  const dia = String(agora.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

function assinarBannerHoje(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENTO_BANNER_HOJE, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENTO_BANNER_HOJE, onChange);
  };
}

function lerBannerDispensadoHoje(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return (
      window.localStorage.getItem(STORAGE_BANNER_DISMISS_DAY_KEY) ===
      obterDataLocalHoje()
    );
  } catch {
    return false;
  }
}

function dispensarBannerHoje() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      STORAGE_BANNER_DISMISS_DAY_KEY,
      obterDataLocalHoje(),
    );
    window.dispatchEvent(new Event(EVENTO_BANNER_HOJE));
  } catch {
    // ignora em modo privado restrito
  }
}

export function InstalarAppBanner({
  modo = "app",
}: {
  modo?: "login" | "app";
}) {
  const ambiente = useSyncExternalStore(
    assinarAmbiente,
    obterAmbienteCliente,
    () => AMBIENTE_SERVIDOR,
  );
  const dispensadoSessao = useSyncExternalStore(
    assinarNada,
    obterDispensadoSessao,
    () => true,
  );
  const bannerDispensadoHoje = useSyncExternalStore(
    assinarBannerHoje,
    lerBannerDispensadoHoje,
    () => true,
  );

  const [instaladoAgora, setInstaladoAgora] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [instalando, setInstalando] = useState(false);
  const [modalManualAberto, setModalManualAberto] = useState(false);
  const [dispensadoLocal, setDispensadoLocal] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);

  const modalVisivelNoHook =
    ambiente.hidratado &&
    !ambiente.isStandalone &&
    !instaladoAgora &&
    (modo === "app"
      ? modalManualAberto || (!dispensadoSessao && !dispensadoLocal)
      : modalManualAberto);

  useDialogA11y({
    aberto: modalVisivelNoHook,
    onFechar: () => {
      if (modo === "app") {
        dispensarModal();
      } else {
        setModalManualAberto(false);
      }
    },
    containerRef: modalRef,
  });

  useEffect(() => {
    // Se abriu pelo atalho/janela PWA, persiste que já está instalado para não pedir de novo
    if (verificarModoAppInstalado()) {
      salvarFlagInstalado(true);
    }

    // Verifica via API nativa (Chrome/Edge/Android) se o app já está instalado
    const navComRelated = window.navigator as Navigator & {
      getInstalledRelatedApps?: () => Promise<Array<unknown>>;
    };
    if (navComRelated.getInstalledRelatedApps) {
      navComRelated
        .getInstalledRelatedApps()
        .then((apps) => {
          if (Array.isArray(apps) && apps.length > 0) {
            salvarFlagInstalado(true);
            setInstaladoAgora(true);
          }
        })
        .catch(() => {});
    }

    function handleBeforeInstall(e: Event) {
      e.preventDefault();
      // Se o navegador voltou a oferecer instalação (ex.: usuário desinstalou), limpa a flag
      if (!verificarModoAppInstalado() && lerFlagInstalado()) {
        salvarFlagInstalado(false);
      }
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    }

    function handleAppInstalled() {
      salvarFlagInstalado(true);
      setDeferredPrompt(null);
      setModalManualAberto(false);
      setInstaladoAgora(true);
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (!ambiente.hidratado || ambiente.isStandalone || instaladoAgora) return null;

  const isIos = ambiente.plataforma === "ios";
  const isDesktop = ambiente.plataforma === "desktop";
  const nomeAparelho = isIos ? "iPhone" : isDesktop ? "Computador" : "Android";
  const modalAberto =
    modo === "app"
      ? modalManualAberto || (!dispensadoSessao && !dispensadoLocal)
      : modalManualAberto;

  async function instalarDireto() {
    if (!deferredPrompt) {
      setModalManualAberto(true);
      return;
    }
    setInstalando(true);
    try {
      await deferredPrompt.prompt();
      const escolha = await deferredPrompt.userChoice;
      if (escolha.outcome === "accepted") {
        salvarFlagInstalado(true);
        setInstaladoAgora(true);
        setDeferredPrompt(null);
        setModalManualAberto(false);
      }
    } finally {
      setInstalando(false);
    }
  }

  function marcarJaInstalado() {
    salvarFlagInstalado(true);
    setInstaladoAgora(true);
    setModalManualAberto(false);
  }

  function dispensarModal() {
    try {
      window.sessionStorage.setItem(STORAGE_MODAL_KEY, "1");
    } catch {
      // ignora em modo privado restrito
    }
    setDispensadoLocal(true);
    setModalManualAberto(false);
  }

  const passos = isIos ? (
    <ol className="space-y-2 text-xs text-[#1a1a2e]">
      <li className="flex items-start gap-2">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#021849] text-xs font-bold text-white">
          1
        </span>
        <span>
          Abra este site no <strong>Safari</strong> (se abriu pelo WhatsApp,
          toque no ícone do Safari/bússola).
        </span>
      </li>
      <li className="flex items-start gap-2">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#021849] text-xs font-bold text-white">
          2
        </span>
        <span>
          Toque no botão <strong>Compartilhar</strong> (quadrado com seta para
          cima ↑) na barra inferior.
        </span>
      </li>
      <li className="flex items-start gap-2">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#021849] text-xs font-bold text-white">
          3
        </span>
        <span>
          Escolha <strong>Adicionar à Tela de Início</strong> e toque em{" "}
          <strong>Adicionar</strong>.
        </span>
      </li>
      <li className="flex items-start gap-2">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0066e6] text-xs font-bold text-white">
          4
        </span>
        <span>
          Feche o navegador e <strong>abra pelo ícone Peneira FC</strong> para
          ativar os avisos da lista e dos times.
        </span>
      </li>
    </ol>
  ) : isDesktop ? (
    <ol className="space-y-2 text-xs text-[#1a1a2e]">
      <li className="flex items-start gap-2">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#021849] text-xs font-bold text-white">
          1
        </span>
        <span>
          {deferredPrompt ? (
            <>
              Clique no botão azul{" "}
              <strong>&quot;Instalar aplicativo agora&quot;</strong> abaixo.
            </>
          ) : (
            <>
              No <strong>Chrome</strong> ou <strong>Edge</strong>, clique no
              ícone de <strong>Instalar (monitor com seta ↓)</strong> na barra
              de endereço, ou abra o menu <strong>⋮ → Salvar e compartilhar → Instalar Peneira FC</strong>.
            </>
          )}
        </span>
      </li>
      <li className="flex items-start gap-2">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0066e6] text-xs font-bold text-white">
          2
        </span>
        <span>
          Abra o <strong>Peneira FC</strong> pelo atalho criado na área de
          trabalho para acesso rápido e notificações.
        </span>
      </li>
    </ol>
  ) : (
    <ol className="space-y-2 text-xs text-[#1a1a2e]">
      <li className="flex items-start gap-2">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#021849] text-xs font-bold text-white">
          1
        </span>
        <span>
          {deferredPrompt ? (
            <>
              Toque no botão azul{" "}
              <strong>&quot;Instalar aplicativo agora&quot;</strong> abaixo.
            </>
          ) : (
            <>
              Abra no <strong>Chrome</strong> ou{" "}
              <strong>Samsung Internet</strong> e toque no menu{" "}
              <strong>⋮</strong> (ou <strong>≡</strong> no Samsung).
            </>
          )}
        </span>
      </li>
      {!deferredPrompt && (
        <li className="flex items-start gap-2">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#021849] text-xs font-bold text-white">
            2
          </span>
          <span>
            Toque em <strong>Instalar aplicativo</strong> ou{" "}
            <strong>Adicionar página à → Tela inicial</strong>.
          </span>
        </li>
      )}
      <li className="flex items-start gap-2">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0066e6] text-xs font-bold text-white">
          {deferredPrompt ? "2" : "3"}
        </span>
        <span>
          Abra o app pelo <strong>ícone Peneira FC</strong> na tela inicial e
          ative as notificações para não perder a abertura da lista.
        </span>
      </li>
    </ol>
  );

  // Modo Login: card destacado logo acima do formulário em todos os aparelhos
  if (modo === "login") {
    return (
      <section className="rounded-2xl border border-[#38c6ff]/40 bg-[#0a2a6b] p-4 text-center text-white shadow-lg">
        <div className="flex flex-col items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0066e6] text-white">
            <Smartphone size={ICON_SIZE.md} strokeWidth={ICON_STROKE} aria-hidden="true" />
          </span>
          <div className="w-full min-w-0">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#38c6ff]">
              Crie o atalho Peneira FC ({nomeAparelho})
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#c5d5e9]">
              {ambiente.isInAppBrowser
                ? "Você abriu pelo navegador interno. Abra no Safari/Chrome e crie o atalho para receber alertas da lista."
                : isIos
                  ? "No Safari, toque em Compartilhar (↑) → Adicionar à Tela de Início e abra pelo ícone instalado."
                  : deferredPrompt
                    ? "Instale o atalho do Peneira FC em 1 clique para receber avisos de lista aberta e times."
                    : isDesktop
                      ? "Clique no ícone de instalar na barra de endereço (ou menu ⋮ → Instalar Peneira FC) para criar o atalho."
                      : "Toque no menu ⋮ (ou ≡ no Samsung) → Instalar aplicativo / Adicionar à tela inicial."}
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {!isIos && deferredPrompt ? (
                <button
                  type="button"
                  disabled={instalando}
                  onClick={instalarDireto}
                  className="inline-flex min-h-11 items-center rounded-xl bg-[#0066e6] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
                >
                  {instalando ? "Instalando..." : "Instalar aplicativo agora"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setModalManualAberto(true)}
                  className="inline-flex min-h-11 items-center rounded-xl bg-[#0066e6] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd]"
                >
                  Ver passo a passo ({nomeAparelho})
                </button>
              )}
            </div>
          </div>
        </div>

        {modalAberto && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-[#021849]/70 p-3 backdrop-blur-xs sm:items-center"
            role="dialog"
            aria-modal="true"
            aria-label="Como instalar o aplicativo"
          >
            <div
              ref={modalRef}
              tabIndex={-1}
              className="w-full max-w-md rounded-2xl border border-[#e2e8f0] bg-white p-5 text-[#1a1a2e] shadow-2xl"
            >
              <div className="mb-3 flex items-start justify-between gap-2">
                <div>
                  <span className="inline-block rounded-full bg-[#e8f4ff] px-2.5 py-0.5 text-[0.6875rem] font-bold uppercase tracking-wider text-[#0066e6]">
                    {nomeAparelho}
                  </span>
                  <h2 className="mt-1 text-lg font-extrabold tracking-tight text-[#1a1a2e]">
                    Instale o Peneira FC
                  </h2>
                </div>
                <button
                  type="button"
                  aria-label="Fechar instruções de instalação"
                  onClick={() => setModalManualAberto(false)}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#5a6270] hover:bg-[#f4f7fc]"
                >
                  <X size={ICON_SIZE.md} strokeWidth={ICON_STROKE} aria-hidden="true" />
                </button>
              </div>
              <p className="mb-4 text-xs text-[#5a6270]">
                Instalar o atalho garante acesso em 1 toque e permite receber
                notificações quando a lista abrir ou sua vaga for confirmada.
              </p>
              {passos}
              <button
                type="button"
                onClick={() => setModalManualAberto(false)}
                className="mt-5 h-11 w-full rounded-xl bg-[#0066e6] text-xs font-bold text-white transition hover:bg-[#0052bd]"
              >
                Entendi
              </button>
            </div>
          </div>
        )}
      </section>
    );
  }

  // Modo App: banner fixo bem no topo + modal na 1ª abertura enquanto não abrir pelo atalho instalado
  if (bannerDispensadoHoje && !modalAberto) return null;

  return (
    <>
      {!bannerDispensadoHoje && (
      <div className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <Smartphone
              size={ICON_SIZE.md}
              strokeWidth={ICON_STROKE}
              className="shrink-0 text-amber-800 dark:text-amber-300"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-xs leading-snug font-bold text-amber-950 dark:text-amber-200">
                Instale o atalho ({nomeAparelho})
              </p>
              <p className="mt-0.5 text-xs leading-snug text-amber-900/85 dark:text-amber-100">
                Receba avisos da lista e dos times
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {!isIos && deferredPrompt ? (
              <button
                type="button"
                disabled={instalando}
                onClick={instalarDireto}
                className="inline-flex min-h-10 shrink-0 items-center rounded-xl bg-[#0066e6] px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
              >
                {instalando ? "Instalando..." : "Instalar agora"}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setModalManualAberto(true)}
                className="inline-flex min-h-10 shrink-0 items-center rounded-xl bg-[#0066e6] px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd]"
              >
                Como instalar
              </button>
            )}
            <button
              type="button"
              onClick={dispensarBannerHoje}
              aria-label="Fechar aviso por hoje"
              title="Fechar por hoje"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-300/80 bg-amber-100/70 text-amber-900 transition hover:bg-amber-200/80 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-500/25"
            >
              <X size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
      )}

      {modalAberto && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#021849]/75 p-3 backdrop-blur-xs sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label="Instale o Peneira FC no seu aparelho"
        >
          <div
            ref={modalRef}
            tabIndex={-1}
            className="w-full max-w-md rounded-2xl border border-[#e2e8f0] bg-white p-5 text-[#1a1a2e] shadow-2xl"
          >
            <div className="mb-3">
              <span className="inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-[0.6875rem] font-extrabold uppercase tracking-wider text-amber-900">
                Ação recomendada · {nomeAparelho}
              </span>
              <h2 className="mt-1.5 text-lg font-extrabold tracking-tight text-[#1a1a2e]">
                Crie o atalho do Peneira FC
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#5a6270]">
                Você está acessando pelo navegador. Para receber notificações de{" "}
                <strong className="text-[#1a1a2e]">
                  lista aberta, promoção de suplente e times sorteados
                </strong>
                , instale o atalho do Peneira FC e abra por ele.
              </p>
            </div>

            {ambiente.isInAppBrowser && (
              <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-900">
                Você abriu este link dentro de outro app (WhatsApp/Instagram).
                Toque no menu e escolha{" "}
                <strong>Abrir no {isIos ? "Safari" : "Chrome"}</strong> primeiro.
              </div>
            )}

            <div className="rounded-xl border border-[#e2e8f0] bg-[#f4f7fc] p-3.5">
              {passos}
            </div>

            <div className="mt-4 space-y-2">
              {!isIos && deferredPrompt && (
                <button
                  type="button"
                  disabled={instalando}
                  onClick={instalarDireto}
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0066e6] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
                >
                  {!instalando && (
                    <Smartphone size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
                  )}
                  <span>{instalando ? "Instalando..." : "Instalar aplicativo agora"}</span>
                </button>
              )}

              <button
                type="button"
                onClick={marcarJaInstalado}
                className="h-10 w-full rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-4 text-xs font-bold text-[#0066e6] transition hover:bg-[#d6ebff]"
              >
                Já criei o atalho (não mostrar novamente)
              </button>

              <button
                type="button"
                onClick={dispensarModal}
                className="h-10 w-full rounded-xl border border-[#e2e8f0] bg-white px-4 text-xs font-semibold text-[#5a6270] transition hover:bg-[#f4f7fc]"
              >
                {!isIos && deferredPrompt
                  ? "Agora não, continuar no navegador"
                  : "Continuar no navegador por enquanto"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
