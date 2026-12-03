"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  GrupoSeletorTopo,
  type GrupoResumoNav,
} from "@/src/components/GrupoSeletorTopo";
import { usePendentesNotificacao } from "@/src/components/PendentesNotificacaoProvider";
import { ThemeToggle } from "@/src/components/ThemeToggle";

interface Props {
  nomeUsuario: string;
  podeGestao: boolean;
  isSuperadmin: boolean;
  podeAlternarModo?: boolean;
  modoVisualizacao?: "superadmin" | "jogador";
  grupos?: GrupoResumoNav[];
}

type IconKey =
  | "inicio"
  | "lista"
  | "inscricao"
  | "times"
  | "partidas"
  | "ranking"
  | "historico"
  | "gestao"
  | "admin"
  | "perfil"
  | "mais"
  | "sair";

function NavIcon({
  name,
  className = "h-5 w-5",
}: {
  name: IconKey;
  className?: string;
}) {
  switch (name) {
    case "inicio":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5 9.5V20a1 1 0 0 0 1 1h4.5v-6h3v6H18a1 1 0 0 0 1-1V9.5" />
        </svg>
      );
    case "partidas":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="13" r="8" />
          <path d="M12 9v4l2.5 1.5" />
          <path d="M9 2h6" />
          <path d="M12 2v3" />
        </svg>
      );
    case "lista":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="4" width="16" height="16" rx="3" />
          <path d="M8 9h8M8 13h8M8 17h5" />
        </svg>
      );
    case "inscricao":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 12l2 2 4-4" />
          <circle cx="12" cy="12" r="9" />
        </svg>
      );
    case "times":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3 4 7v6c0 5 3.4 7.8 8 9 4.6-1.2 8-4 8-9V7l-8-4Z" />
          <path d="M12 3v19" />
        </svg>
      );
    case "ranking":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
          <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
          <path d="M4 22h16" />
          <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
          <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
          <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
        </svg>
      );
    case "historico":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case "gestao":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
          <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
        </svg>
      );
    case "admin":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2 3 7l9 5 9-5-9-5Z" />
          <path d="m3 12 9 5 9-5" />
          <path d="m3 17 9 5 9-5" />
        </svg>
      );
    case "perfil":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 20c1.5-4 5-6 8-6s6.5 2 8 6" />
        </svg>
      );
    case "mais":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "sair":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
      );
  }
}

function BrandBadge() {
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src="/logo-peneira.png"
      alt="Peneira FC"
      className="h-10 w-10 shrink-0 object-contain drop-shadow-sm"
    />
  );
}

interface NavItem {
  href: string;
  label: string;
  descricao?: string;
  icon: IconKey;
}

export function AppNav({
  nomeUsuario,
  podeGestao,
  isSuperadmin,
  podeAlternarModo = false,
  modoVisualizacao = "jogador",
  grupos = [],
}: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuMaisAberto, setMenuMaisAberto] = useState(false);
  const [alternandoModo, setAlternandoModo] = useState(false);
  const { total: totalPendentes, abrirModal: abrirModalPendentes } =
    usePendentesNotificacao();

  const itensPrincipaisDesktop: NavItem[] = [
    { href: "/inicio", label: "Início", icon: "inicio" },
    { href: "/lista", label: "Lista", icon: "lista" },
    { href: "/minha-inscricao", label: "Minha inscrição", icon: "inscricao" },
    { href: "/times", label: "Times", icon: "times" },
    { href: "/partidas", label: "Partidas", icon: "partidas" },
    { href: "/ranking", label: "Ranking", icon: "ranking" },
    { href: "/historico", label: "Histórico", icon: "historico" },
  ];

  const itensAdminDesktop: NavItem[] = [
    ...(podeGestao
      ? [{ href: "/gestao", label: "Gestão do grupo", icon: "gestao" as const }]
      : []),
    ...(isSuperadmin
      ? [{ href: "/superadmin/grupos", label: "Superadmin", icon: "admin" as const }]
      : []),
  ];

  // Mobile: exatamente 4 links diretos + 1 botão "Mais" = 5 abas fixas (sem scroll lateral)
  const abasMobile: NavItem[] = [
    { href: "/inicio", label: "Início", icon: "inicio" },
    { href: "/lista", label: "Lista", icon: "lista" },
    { href: "/partidas", label: "Partidas", icon: "partidas" },
    { href: "/times", label: "Times", icon: "times" },
  ];

  const itensMaisMobile: NavItem[] = [
    {
      href: "/minha-inscricao",
      label: "Minha inscrição",
      descricao: "Confirmar vaga e Pix",
      icon: "inscricao",
    },
    {
      href: "/ranking",
      label: "Ranking",
      descricao: "Artilharia e vitórias",
      icon: "ranking",
    },
    {
      href: "/historico",
      label: "Histórico",
      descricao: "Rodadas anteriores",
      icon: "historico",
    },
    ...(podeGestao
      ? [
          {
            href: "/gestao",
            label: "Gestão",
            descricao: "ADM e fiscal",
            icon: "gestao" as const,
          },
        ]
      : []),
    ...(isSuperadmin
      ? [
          {
            href: "/superadmin/grupos",
            label: "Superadmin",
            descricao: "Grupos e usuários",
            icon: "admin" as const,
          },
        ]
      : []),
    {
      href: "/perfil",
      label: "Meu perfil",
      descricao: "Apelido, posição e senha",
      icon: "perfil",
    },
  ];

  const inicialUsuario = (nomeUsuario?.trim()?.[0] || "J").toUpperCase();

  async function alternarModo(novoModo: "superadmin" | "jogador") {
    if (alternandoModo || novoModo === modoVisualizacao) return;
    setAlternandoModo(true);
    setMenuMaisAberto(false);
    try {
      const res = await fetch("/api/me/modo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modo: novoModo }),
      });
      if (!res.ok) return;

      if (
        novoModo === "jogador" &&
        (pathname.startsWith("/superadmin") || pathname.startsWith("/gestao"))
      ) {
        router.replace("/inicio");
      }
      router.refresh();
    } finally {
      setAlternandoModo(false);
    }
  }

  async function sair() {
    setMenuMaisAberto(false);
    try {
      window.sessionStorage.removeItem("futebol_app_pendentes_adiados_v1");
    } catch {
      // ignora
    }
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  function isAtivo(href: string) {
    return (
      pathname === href ||
      (href !== "/inicio" &&
        pathname.startsWith(href.split("/").slice(0, 2).join("/")))
    );
  }

  const maisAtivo =
    menuMaisAberto || itensMaisMobile.some((item) => isAtivo(item.href));

  return (
    <>
      {/* Barra lateral no computador */}
      <aside className="hidden w-64 shrink-0 flex-col bg-[#021849] px-4 py-5 text-white md:sticky md:top-0 md:flex md:h-screen">
        <Link
          href="/inicio"
          className="mb-6 flex items-center gap-3 rounded-xl px-1 py-0.5 transition hover:opacity-95"
        >
          <BrandBadge />
          <div className="min-w-0">
            <p className="truncate text-base font-extrabold tracking-tight text-white">
              Peneira FC
            </p>
            <p className="text-[11px] font-medium text-[#38c6ff]">
              {grupos.length === 1 ? grupos[0].nome : "Seu racha organizado"}
            </p>
          </div>
        </Link>

        <GrupoSeletorTopo grupos={grupos} variant="sidebar" />

        <div className="flex flex-1 flex-col gap-5 overflow-y-auto">
          <div>
            <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-widest text-[#8ca5c4]/80">
              Dia de jogo
            </p>
            <nav className="flex flex-col gap-0.5">
              {itensPrincipaisDesktop.map((item) => {
                const ativo = isAtivo(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                      ativo
                        ? "bg-[#0066e6] font-semibold text-white shadow-sm"
                        : "text-[#c5d5e9] hover:bg-[#0a2a6b] hover:text-white"
                    }`}
                  >
                    <NavIcon
                      name={item.icon}
                      className={`h-[18px] w-[18px] shrink-0 ${
                        ativo ? "text-[#38c6ff]" : "text-[#8ca5c4]"
                      }`}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {itensAdminDesktop.length > 0 && (
            <div>
              <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-widest text-[#8ca5c4]/80">
                Administração
              </p>
              {podeGestao && totalPendentes > 0 && (
                <button
                  type="button"
                  onClick={abrirModalPendentes}
                  className="mb-2 flex w-full items-center justify-between gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2.5 text-left transition hover:bg-amber-500/25"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-400 text-[#021849]">
                      <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
                        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
                      </span>
                      <svg
                        className="h-3.5 w-3.5"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                      </svg>
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-extrabold text-amber-200">
                        Aprovar pendentes
                      </span>
                      <span className="block truncate text-[10px] text-amber-100/80">
                        {totalPendentes === 1
                          ? "1 aguardando"
                          : `${totalPendentes} aguardando`}
                      </span>
                    </span>
                  </span>
                  <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-extrabold text-white">
                    {totalPendentes}
                  </span>
                </button>
              )}
              <nav className="flex flex-col gap-0.5">
                {itensAdminDesktop.map((item) => {
                  const ativo = isAtivo(item.href);
                  const mostrarBadge =
                    item.href === "/gestao" && totalPendentes > 0;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                        ativo
                          ? "bg-[#0066e6] font-semibold text-white shadow-sm"
                          : "text-[#c5d5e9] hover:bg-[#0a2a6b] hover:text-white"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <NavIcon
                          name={item.icon}
                          className={`h-[18px] w-[18px] shrink-0 ${
                            ativo ? "text-[#38c6ff]" : "text-[#8ca5c4]"
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {mostrarBadge && (
                        <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-extrabold text-white">
                          {totalPendentes}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </nav>
            </div>
          )}
        </div>

        {/* Alternador de modo para contas Superadmin */}
        {podeAlternarModo && (
          <div className="mt-4 rounded-xl border border-[#3c506f]/60 bg-[#0a2a6b]/55 p-2">
            <p className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-widest text-[#8ca5c4]/90">
              Modo de acesso
            </p>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#021849]/75 p-1">
              <button
                type="button"
                disabled={alternandoModo}
                onClick={() => alternarModo("jogador")}
                className={`rounded-md px-2 py-1.5 text-xs font-bold transition disabled:opacity-60 ${
                  modoVisualizacao === "jogador"
                    ? "bg-[#0066e6] text-white shadow-sm"
                    : "text-[#c5d5e9] hover:text-white"
                }`}
              >
                Jogador
              </button>
              <button
                type="button"
                disabled={alternandoModo}
                onClick={() => alternarModo("superadmin")}
                className={`rounded-md px-2 py-1.5 text-xs font-bold transition disabled:opacity-60 ${
                  modoVisualizacao === "superadmin"
                    ? "bg-[#0066e6] text-white shadow-sm"
                    : "text-[#c5d5e9] hover:text-white"
                }`}
              >
                Superadmin
              </button>
            </div>
          </div>
        )}

        {/* Alternador de tema claro / escuro */}
        <ThemeToggle variant="sidebar" />

        {/* Rodapé da sidebar: Perfil clicável + botão Sair discreto */}
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#3c506f]/60 bg-[#0a2a6b]/70 p-2.5">
          <Link
            href="/perfil"
            className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1 transition ${
              isAtivo("/perfil")
                ? "bg-[#0066e6]/40 ring-1 ring-[#38c6ff]/40"
                : "hover:bg-[#021849]/50"
            }`}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0066e6] text-xs font-bold text-white ring-1 ring-[#38c6ff]/40">
              {inicialUsuario}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-white">
                {nomeUsuario}
              </p>
              <p className="text-[11px] text-[#38c6ff]">Meu perfil</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={sair}
            title="Sair da conta"
            aria-label="Sair da conta"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#3c506f] bg-[#021849]/60 text-[#c5d5e9] transition hover:bg-[#021849] hover:text-white"
          >
            <NavIcon name="sair" className="h-4 w-4" />
          </button>
        </div>
      </aside>

      {/* Cabeçalho fixo no celular (altura exata 56px + safe-area top, sólido sem fosco no iOS) */}
      <header className="fixed inset-x-0 top-0 z-30 box-content flex h-14 items-center justify-between bg-[#021849] px-4 pt-[env(safe-area-inset-top)] text-white shadow-sm dark:border-b dark:border-[#24437a] dark:bg-[#071633] dark:shadow-[0_4px_20px_rgba(0,0,0,0.55)] md:hidden">
        <Link
          href="/inicio"
          onClick={() => setMenuMaisAberto(false)}
          className="flex min-w-0 items-center gap-2.5"
        >
          <BrandBadge />
          <div className="min-w-0">
            <span className="block truncate text-sm font-extrabold tracking-tight text-white">
              Peneira FC
            </span>
            <span className="block truncate text-[11px] text-[#38c6ff]">
              {grupos.length === 1 ? grupos[0].nome : "Seu racha organizado"}
            </span>
          </div>
        </Link>
        <div className="flex shrink-0 items-center gap-2">
          <GrupoSeletorTopo grupos={grupos} variant="mobile" />
          {podeGestao && totalPendentes > 0 && (
            <button
              type="button"
              onClick={() => {
                setMenuMaisAberto(false);
                abrirModalPendentes();
              }}
              aria-label={`Abrir ${totalPendentes} aprovações pendentes`}
              className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-amber-300/60 bg-amber-400/20 text-amber-200 transition active:scale-95"
            >
              <svg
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
              <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-extrabold text-white ring-2 ring-[#0a2a6b]">
                {totalPendentes}
              </span>
            </button>
          )}
          <Link
            href="/perfil"
            onClick={() => setMenuMaisAberto(false)}
            aria-label="Abrir meu perfil"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0066e6] text-xs font-bold text-white ring-2 ring-[#38c6ff]/40 transition active:scale-95"
          >
            {inicialUsuario}
          </Link>
        </div>
      </header>

      {/* Painel deslizante "Mais" no celular */}
      {menuMaisAberto && (
        <div className="fixed inset-0 z-30 md:hidden">
          <button
            type="button"
            aria-label="Fechar menu"
            onClick={() => setMenuMaisAberto(false)}
            className="absolute inset-0 bg-[#021849]/50 backdrop-blur-[2px]"
          />
          <div className="absolute inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] rounded-t-3xl border-t border-[#e2e8f0] bg-white px-4 pt-3 pb-5 shadow-2xl dark:border-[#1e3a6e] dark:bg-[#0b1e47]">
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[#cbd5e1] dark:bg-[#274884]" />
            <div className="mb-3 flex items-center justify-between px-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[#5a6270] dark:text-[#9fb3d1]">
                Mais opções
              </p>
              <span className="text-xs font-semibold text-[#1a1a2e] dark:text-white">
                {nomeUsuario}
              </span>
            </div>

            <ThemeToggle variant="drawer" />

            {podeAlternarModo && (
              <div className="mb-3 rounded-2xl border border-[#e2e8f0] bg-[#f8fafc] p-2">
                <p className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-[#5a6270]">
                  Modo de acesso
                </p>
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#e2e8f0]/70 p-1">
                  <button
                    type="button"
                    disabled={alternandoModo}
                    onClick={() => alternarModo("jogador")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition disabled:opacity-60 ${
                      modoVisualizacao === "jogador"
                        ? "bg-[#0066e6] text-white shadow-sm"
                        : "text-[#5a6270]"
                    }`}
                  >
                    Jogador
                  </button>
                  <button
                    type="button"
                    disabled={alternandoModo}
                    onClick={() => alternarModo("superadmin")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition disabled:opacity-60 ${
                      modoVisualizacao === "superadmin"
                        ? "bg-[#021849] text-white shadow-sm"
                        : "text-[#5a6270]"
                    }`}
                  >
                    Superadmin
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              {itensMaisMobile.map((item) => {
                const ativo = isAtivo(item.href);
                const mostrarBadge =
                  item.href === "/gestao" && totalPendentes > 0;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMenuMaisAberto(false)}
                    className={`relative flex items-start gap-3 rounded-2xl border p-3 transition ${
                      ativo
                        ? "border-[#0066e6] bg-[#e8f4ff]"
                        : mostrarBadge
                          ? "border-amber-300 bg-amber-50/70 active:bg-amber-100/70"
                          : "border-[#e2e8f0] bg-[#f8fafc] active:bg-[#f1f5f9]"
                    }`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        ativo
                          ? "bg-[#0066e6] text-white"
                          : "bg-white text-[#021849] ring-1 ring-[#e2e8f0]"
                      }`}
                    >
                      <NavIcon name={item.icon} className="h-[18px] w-[18px]" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#1a1a2e]">
                        {item.label}
                      </p>
                      {item.descricao && (
                        <p className="truncate text-[11px] text-[#5a6270]">
                          {mostrarBadge
                            ? `${totalPendentes} pendente${totalPendentes > 1 ? "s" : ""}`
                            : item.descricao}
                        </p>
                      )}
                    </div>
                    {mostrarBadge && (
                      <span className="absolute top-2 right-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[10px] font-extrabold text-white">
                        {totalPendentes}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>

            <button
              type="button"
              onClick={sair}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700 transition active:bg-red-100"
            >
              <NavIcon name="sair" className="h-4 w-4" />
              Sair da conta
            </button>
          </div>
        </div>
      )}

      {/* Navegação inferior fixa no celular: 5 abas com respiro seguro acima do Home Indicator do iPhone */}
      <nav
        aria-label="Navegação principal"
        className="fixed inset-x-0 bottom-0 z-40 grid w-full grid-cols-5 border-t border-[#e2e8f0] bg-white px-1 pt-2 pb-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.75rem))] shadow-[0_-4px_16px_rgba(2,24,73,0.08)] dark:border-[#24437a] dark:bg-[#071633] dark:shadow-[0_-6px_24px_rgba(0,0,0,0.6)] md:hidden"
      >
        {abasMobile.map((item) => {
          const ativo = !menuMaisAberto && isAtivo(item.href);

          // Botão central de destaque: Partidas (estilo app esportivo, elevado e colorido)
          if (item.href === "/partidas") {
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuMaisAberto(false)}
                aria-current={ativo ? "page" : undefined}
                className="relative flex flex-col items-center justify-end gap-0.5 text-[11px]"
              >
                <span
                  className={`-mt-7 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#0066e6] via-[#1a7cf0] to-[#38c6ff] text-white ring-4 ring-white transition-all duration-200 active:scale-95 dark:ring-[#071633] ${
                    ativo
                      ? "scale-105 shadow-[0_6px_20px_rgba(56,198,255,0.55)]"
                      : "shadow-[0_4px_14px_rgba(0,102,230,0.35)]"
                  }`}
                >
                  <svg
                    className="h-7 w-7"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="9.5" />
                    <polygon
                      points="12 7.5 15.8 10.3 14.3 14.8 9.7 14.8 8.2 10.3"
                      fill="currentColor"
                    />
                    <path d="M12 2.5v5" />
                    <path d="M21.2 9.2 15.8 10.3" />
                    <path d="M17.8 19.6 14.3 14.8" />
                    <path d="M6.2 19.6 9.7 14.8" />
                    <path d="M2.8 9.2 8.2 10.3" />
                  </svg>
                </span>
                <span
                  className={`truncate ${
                    ativo
                      ? "font-extrabold text-[#0066e6] dark:text-[#38c6ff]"
                      : "font-semibold text-[#5a6270]"
                  }`}
                >
                  {item.label}
                </span>
              </Link>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMenuMaisAberto(false)}
              aria-current={ativo ? "page" : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] transition ${
                ativo
                  ? "font-extrabold text-[#0066e6] dark:text-[#38c6ff]"
                  : "font-medium text-[#5a6270]"
              }`}
            >
              {ativo && (
                <span className="absolute -top-2 h-[3px] w-8 rounded-full bg-gradient-to-r from-[#0066e6] to-[#38c6ff]" />
              )}
              <span
                className={`flex h-8 w-14 items-center justify-center rounded-full transition-all duration-200 ${
                  ativo
                    ? "bg-[#0066e6] text-white shadow-[0_4px_12px_rgba(0,102,230,0.35)]"
                    : "text-[#5a6270]"
                }`}
              >
                <NavIcon
                  name={item.icon}
                  className={`transition-all ${
                    ativo ? "h-[21px] w-[21px] stroke-[2.3]" : "h-[19px] w-[19px] stroke-[1.8]"
                  }`}
                />
              </span>
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => setMenuMaisAberto((v) => !v)}
          aria-expanded={menuMaisAberto}
          className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] transition ${
            maisAtivo
              ? "font-extrabold text-[#0066e6] dark:text-[#38c6ff]"
              : "font-medium text-[#5a6270]"
          }`}
        >
          {maisAtivo && (
            <span className="absolute -top-2 h-[3px] w-8 rounded-full bg-gradient-to-r from-[#0066e6] to-[#38c6ff]" />
          )}
          <span
            className={`relative flex h-8 w-14 items-center justify-center rounded-full transition-all duration-200 ${
              maisAtivo
                ? "bg-[#0066e6] text-white shadow-[0_4px_12px_rgba(0,102,230,0.35)]"
                : "text-[#5a6270]"
            }`}
          >
            <NavIcon
              name="mais"
              className={`transition-all ${
                maisAtivo ? "h-[21px] w-[21px] stroke-[2.3]" : "h-[19px] w-[19px] stroke-[1.8]"
              }`}
            />
            {podeGestao && totalPendentes > 0 && (
              <span className="absolute -top-0.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-extrabold text-white ring-2 ring-white dark:ring-[#071633]">
                {totalPendentes}
              </span>
            )}
          </span>
          <span>Mais</span>
        </button>
      </nav>
    </>
  );
}
