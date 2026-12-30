"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Home,
  Layers,
  LayoutGrid,
  LogOut,
  MessageSquarePlus,
  Settings,
  Shield,
  Trophy,
  User,
} from "lucide-react";
import { resolverGrupoId, useGrupos } from "@/src/components/GruposProvider";
import {
  GrupoSeletorTopo,
  salvarGrupoAtivo,
  useGrupoSalvo,
  type GrupoResumoNav,
} from "@/src/components/GrupoSeletorTopo";
import {
  resolverPermissoesGrupo,
  temAlgumaPermissaoGestao,
  temPermissaoGestao,
  temVisibilidadeJogador,
} from "@/src/domain/permissoes";
import { usePendentesNotificacao } from "@/src/components/PendentesNotificacaoProvider";
import { FeedbackModal } from "@/src/components/FeedbackCard";
import { ThemeToggle } from "@/src/components/ThemeToggle";
import { ICON_STROKE } from "@/src/components/uiTokens";
import { useDialogA11y } from "@/src/components/useDialogA11y";
import {
  NOME_EVENTO_ABRIR_FEEDBACK,
  type FeedbackInicialPayload,
} from "@/src/lib/feedback-evento";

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
  | "gestao"
  | "admin"
  | "perfil"
  | "feedback"
  | "mais"
  | "sair";

interface NavItem {
  href: string;
  label: string;
  descricao?: string;
  icon: IconKey;
}

function NavIcon({
  name,
  className = "h-5 w-5",
  strokeWidth = ICON_STROKE,
}: {
  name: IconKey;
  className?: string;
  strokeWidth?: number;
}) {
  switch (name) {
    case "inicio":
      return <Home className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case "partidas":
      return <Clock3 className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case "lista":
      return <ClipboardList className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case "inscricao":
      return <CheckCircle2 className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case "times":
      return <Shield className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case "ranking":
      return <Trophy className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case "gestao":
      return <Settings className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case "admin":
      return <Layers className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case "perfil":
      return <User className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case "feedback":
      return <MessageSquarePlus className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case "mais":
      return <LayoutGrid className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case "sair":
      return <LogOut className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
  }
}

function BrandBadge() {
  const [erroImg, setErroImg] = useState(false);
  if (erroImg) {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0066e6] text-sm font-black text-white">
        PF
      </span>
    );
  }
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src="/logo-peneira.png"
      alt="Peneira FC"
      onError={() => setErroImg(true)}
      className="h-10 w-10 shrink-0 object-contain drop-shadow-sm"
    />
  );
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
  const [feedbackAberto, setFeedbackAberto] = useState(false);
  const [feedbackChave, setFeedbackChave] = useState(0);
  const [feedbackInicial, setFeedbackInicial] =
    useState<FeedbackInicialPayload | null>(null);
  const [alternandoModo, setAlternandoModo] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const [erroIconePartidas, setErroIconePartidas] = useState(false);
  const [ilhaCompacta, setIlhaCompacta] = useState(false);
  const ultimoScrollRef = useRef(0);
  const drawerMaisRef = useRef<HTMLDivElement>(null);
  const drawerPushAtivoRef = useRef(false);
  const { total: totalPendentes, abrirModal: abrirModalPendentes } =
    usePendentesNotificacao();
  const { grupos: gruposCtx } = useGrupos();
  const grupoSalvo = useGrupoSalvo();
  const grupoAtivoId = resolverGrupoId(gruposCtx, grupoSalvo);
  const grupoRef =
    gruposCtx.find((g) => g.id === grupoAtivoId) ?? gruposCtx[0];
  const permsRef = resolverPermissoesGrupo(grupoRef?.config?.permissoes);
  const ctxVisibilidade = {
    isSuperadmin,
    modoJogadorSimulado: modoVisualizacao === "jogador" && podeAlternarModo,
    papelAdm: Boolean(grupoRef?.papel_adm),
    papelFiscal: Boolean(grupoRef?.papel_fiscal),
    permissoes: permsRef,
  };
  const mostrarRanking =
    !grupoRef || temVisibilidadeJogador(ctxVisibilidade, "jog.ranking");
  const mostrarPartidas =
    !grupoRef || temVisibilidadeJogador(ctxVisibilidade, "jog.partidas");
  const podeGestaoEfetivo =
    !ctxVisibilidade.modoJogadorSimulado && isSuperadmin
      ? true
      : grupoRef
        ? temAlgumaPermissaoGestao(ctxVisibilidade)
        : podeGestao;
  const podeVerPendentesEfetivo =
    !ctxVisibilidade.modoJogadorSimulado && isSuperadmin
      ? true
      : grupoRef
        ? temPermissaoGestao(ctxVisibilidade, "pend.gerenciar")
        : podeGestao;
  const totalPendentesVisivel = podeVerPendentesEfetivo ? totalPendentes : 0;

  useDialogA11y({
    aberto: menuMaisAberto,
    onFechar: () => setMenuMaisAberto(false),
    containerRef: drawerMaisRef,
  });

  useEffect(() => {
    if (!menuMaisAberto) {
      if (
        drawerPushAtivoRef.current &&
        typeof window !== "undefined" &&
        (window.history.state as { __peneiraDrawerMais?: boolean } | null)
          ?.__peneiraDrawerMais
      ) {
        drawerPushAtivoRef.current = false;
        window.history.back();
      }
      return;
    }

    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    if (typeof window === "undefined") return;
    if (!drawerPushAtivoRef.current) {
      const estadoAtual =
        window.history.state && typeof window.history.state === "object"
          ? window.history.state
          : {};
      window.history.pushState(
        { ...estadoAtual, __peneiraDrawerMais: true },
        "",
      );
      drawerPushAtivoRef.current = true;
    }

    function aoPopState() {
      if (!drawerPushAtivoRef.current) return;
      drawerPushAtivoRef.current = false;
      setMenuMaisAberto(false);
    }

    window.addEventListener("popstate", aoPopState);
    return () => {
      window.removeEventListener("popstate", aoPopState);
    };
  }, [menuMaisAberto]);

  useEffect(() => {
    function aoAbrirMais() {
      setMenuMaisAberto(true);
    }
    function aoAbrirFeedback(event: Event) {
      const custom = event as CustomEvent<FeedbackInicialPayload>;
      drawerPushAtivoRef.current = false;
      setMenuMaisAberto(false);
      setFeedbackInicial(custom.detail ?? null);
      setFeedbackChave((k) => k + 1);
      setFeedbackAberto(true);
    }
    window.addEventListener("app:abrir-mais", aoAbrirMais);
    window.addEventListener(NOME_EVENTO_ABRIR_FEEDBACK, aoAbrirFeedback);
    return () => {
      window.removeEventListener("app:abrir-mais", aoAbrirMais);
      window.removeEventListener(NOME_EVENTO_ABRIR_FEEDBACK, aoAbrirFeedback);
    };
  }, []);

  // Comportamento retrátil da ilha flutuante mobile ao rolar a página
  useEffect(() => {
    if (typeof window === "undefined") return;
    ultimoScrollRef.current = window.scrollY;

    const aoRolar = () => {
      if (menuMaisAberto) return;
      const atual = window.scrollY;
      const anterior = ultimoScrollRef.current;

      if (atual > 36 && atual > anterior + 6) {
        setIlhaCompacta(true);
      } else if (atual < anterior - 8 || atual <= 16) {
        setIlhaCompacta(false);
      }
      ultimoScrollRef.current = atual;
    };

    window.addEventListener("scroll", aoRolar, { passive: true });
    return () => window.removeEventListener("scroll", aoRolar);
  }, [menuMaisAberto]);

  // No iOS Safari / PWA, fechar o teclado virtual pode deixar o fixed bottom-0 dessincronizado até o próximo scroll
  useEffect(() => {
    if (typeof window === "undefined") return;
    let timerId = 0;

    const realinharViewportIos = () => {
      window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        const ativo = document.activeElement;
        const emInput =
          ativo instanceof HTMLInputElement ||
          ativo instanceof HTMLTextAreaElement ||
          ativo instanceof HTMLSelectElement;
        if (emInput) return;
        const vv = window.visualViewport;
        if (vv && Math.abs(vv.offsetTop) > 1) {
          window.scrollBy(0, 0);
        }
      }, 60);
    };

    const vv = window.visualViewport;
    vv?.addEventListener("resize", realinharViewportIos);
    window.addEventListener("focusout", realinharViewportIos);

    return () => {
      window.clearTimeout(timerId);
      vv?.removeEventListener("resize", realinharViewportIos);
      window.removeEventListener("focusout", realinharViewportIos);
    };
  }, [pathname]);

  const itensPrincipaisDesktop: NavItem[] = [
    { href: "/inicio", label: "Início", icon: "inicio" },
    { href: "/lista", label: "Lista", icon: "lista" },
    { href: "/minha-inscricao", label: "Minha inscrição", icon: "inscricao" },
    { href: "/times", label: "Times", icon: "times" },
    ...(mostrarPartidas
      ? [{ href: "/partidas", label: "Partidas", icon: "partidas" as const }]
      : []),
    ...(mostrarRanking
      ? [{ href: "/ranking", label: "Ranking", icon: "ranking" as const }]
      : []),
  ];

  const itensAdminDesktop: NavItem[] = [
    ...(podeGestaoEfetivo
      ? [{ href: "/gestao", label: "Gestão do grupo", icon: "gestao" as const }]
      : []),
    ...(isSuperadmin
      ? [{ href: "/superadmin", label: "Superadmin", icon: "admin" as const }]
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
      href: "/perfil",
      label: "Meu perfil",
      descricao: "Apelido, posição e senha",
      icon: "perfil",
    },
    {
      href: "/minha-inscricao",
      label: "Minha inscrição",
      descricao: "Confirmar vaga e Pix",
      icon: "inscricao",
    },
    ...(mostrarRanking
      ? [
          {
            href: "/ranking",
            label: "Ranking",
            descricao: "Artilharia e vitórias",
            icon: "ranking" as const,
          },
        ]
      : []),
    {
      href: "#feedback",
      label: "Ajuda e sugestões",
      descricao: "Enviar erro ou ideia",
      icon: "feedback",
    },
    ...(podeGestaoEfetivo
      ? [
          {
            href: "/gestao",
            label: "Gestão",
            descricao: "ADM e FISCAL",
            icon: "gestao" as const,
          },
        ]
      : []),
    ...(isSuperadmin
      ? [
          {
            href: "/superadmin",
            label: "Superadmin",
            descricao: "Grupos e usuários",
            icon: "admin" as const,
          },
        ]
      : []),
  ];

  const inicialUsuario = (nomeUsuario?.trim()?.[0] || "J").toUpperCase();

  async function alternarModo(novoModo: "superadmin" | "jogador") {
    if (alternandoModo || novoModo === modoVisualizacao) return;
    setAlternandoModo(true);
    drawerPushAtivoRef.current = false;
    setMenuMaisAberto(false);
    try {
      const res = await fetch("/api/me/modo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modo: novoModo }),
      });
      if (!res.ok) {
        setAlternandoModo(false);
        return;
      }

      // Preserva o grupo ativo selecionado entre modos (se o usuário não fizer parte
      // dele no novo modo, os seletores fazem fallback seguro para o primeiro grupo)
      const grupoQuery = new URLSearchParams(window.location.search).get("grupoId");
      if (grupoQuery) {
        salvarGrupoAtivo(grupoQuery);
      }
      try {
        window.sessionStorage.removeItem("futebol_app_pendentes_adiados_v1");
      } catch {
        // ignora
      }

      // Navegação completa garante remontagem imediata de todos os Client/Server Components,
      // sem herdar permissões, dados em memória ou cache do router do outro modo.
      const saindoDeAreaRestrita =
        novoModo === "jogador" &&
        (pathname.startsWith("/superadmin") || pathname.startsWith("/gestao"));
      const destino = saindoDeAreaRestrita
        ? "/inicio"
        : `${pathname}${window.location.search}`;

      window.location.assign(destino);
    } catch {
      setAlternandoModo(false);
    }
  }

  async function sair() {
    if (saindo) return;
    setSaindo(true);
    try {
      window.sessionStorage.removeItem("futebol_app_pendentes_adiados_v1");
    } catch {
      // ignora
    }
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      drawerPushAtivoRef.current = false;
      setMenuMaisAberto(false);
      router.replace("/login");
      router.refresh();
    } finally {
      setSaindo(false);
    }
  }

  function isAtivo(href: string) {
    return (
      pathname === href ||
      (href !== "/inicio" &&
        pathname.startsWith(href.split("/").slice(0, 2).join("/")))
    );
  }

  function ehAbaPrincipal(href: string) {
    return (
      href === "/inicio" ||
      href === "/lista" ||
      href === "/times" ||
      href === "/partidas" ||
      href === "/ranking"
    );
  }

  function aoClicarNav(href: string) {
    drawerPushAtivoRef.current = false;
    setMenuMaisAberto(false);
    setIlhaCompacta(false);
    if (typeof window === "undefined") return;
    if (pathname === href) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      window.scrollTo(0, 0);
    }
  }

  const maisAtivo =
    menuMaisAberto || itensMaisMobile.some((item) => isAtivo(item.href));

  return (
    <>
      {/* Barra lateral no computador (ativada em >=1024px para manter tablet retrato em layout expandido) */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#e2e8f0] bg-white px-4 py-3.5 text-[#0f172a] dark:border-[#1e3a6e] dark:bg-[#021849] dark:text-white lg:sticky lg:top-0 lg:flex lg:h-screen">
        <Link
          href="/inicio"
          replace
          onClick={() => aoClicarNav("/inicio")}
          className="mb-3.5 flex items-center gap-3 rounded-xl px-1 py-0.5 transition hover:opacity-95"
        >
          <BrandBadge />
          <div className="min-w-0">
            <p className="truncate text-base font-extrabold tracking-tight text-[#0f172a] dark:text-white">
              Peneira FC
            </p>
            <p className="truncate text-xs font-medium text-[#0066e6] dark:text-[#38c6ff]">
              {grupos.length === 1 ? grupos[0].nome : "Seu jogo organizado"}
            </p>
          </div>
        </Link>

        <GrupoSeletorTopo grupos={grupos} variant="sidebar" />

        <div className="flex flex-1 flex-col gap-3 overflow-y-auto pr-0.5">
          <div>
            <p className="mb-1 px-3 text-xs font-bold uppercase tracking-widest text-[#5a6270] dark:text-[#9fb3d1]">
              Dia de jogo
            </p>
            <nav className="flex flex-col gap-0.5">
              {itensPrincipaisDesktop.map((item) => {
                const ativo = isAtivo(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    replace={ehAbaPrincipal(item.href)}
                    onClick={() => aoClicarNav(item.href)}
                    className={`flex min-h-[2.375rem] items-center gap-3 rounded-xl px-3 py-1.5 text-sm font-medium transition ${
                      ativo
                        ? "bg-[#0066e6] font-semibold text-white shadow-sm"
                        : "text-[#334155] hover:bg-[#f1f5f9] hover:text-[#0f172a] dark:text-[#c5d5e9] dark:hover:bg-[#0a2a6b] dark:hover:text-white"
                    }`}
                  >
                    <NavIcon
                      name={item.icon}
                      className={`h-4.5 w-4.5 shrink-0 ${
                        ativo
                          ? "text-white dark:text-[#38c6ff]"
                          : "text-[#64748b] dark:text-[#8ca5c4]"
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
              <p className="mb-1 px-3 text-xs font-bold uppercase tracking-widest text-[#5a6270] dark:text-[#9fb3d1]">
                Administração
              </p>
              {podeVerPendentesEfetivo && totalPendentesVisivel > 0 && (
                <button
                  type="button"
                  onClick={abrirModalPendentes}
                  className="mb-1.5 flex w-full items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-left transition hover:bg-amber-100 dark:border-amber-400/50 dark:bg-amber-500/15 dark:hover:bg-amber-500/25"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-400 text-[#021849]">
                      <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
                      </span>
                      <Bell className="h-3.5 w-3.5" strokeWidth={ICON_STROKE} aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-extrabold text-amber-900 dark:text-amber-200">
                        Aprovar pendentes
                      </span>
                      <span className="block truncate text-xs text-amber-700 dark:text-amber-100/90">
                        {totalPendentesVisivel === 1
                          ? "1 aguardando"
                          : `${totalPendentesVisivel} aguardando`}
                      </span>
                    </span>
                  </span>
                  <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-red-500 px-1.5 text-xs font-extrabold text-white">
                    {totalPendentesVisivel}
                  </span>
                </button>
              )}
              <nav className="flex flex-col gap-0.5">
                {itensAdminDesktop.map((item) => {
                  const ativo = isAtivo(item.href);
                  const mostrarBadge =
                    item.href === "/gestao" && totalPendentesVisivel > 0;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => aoClicarNav(item.href)}
                      className={`flex min-h-[2.375rem] items-center justify-between gap-3 rounded-xl px-3 py-1.5 text-sm font-medium transition ${
                        ativo
                          ? "bg-[#0066e6] font-semibold text-white shadow-sm"
                          : "text-[#334155] hover:bg-[#f1f5f9] hover:text-[#0f172a] dark:text-[#c5d5e9] dark:hover:bg-[#0a2a6b] dark:hover:text-white"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <NavIcon
                          name={item.icon}
                          className={`h-4.5 w-4.5 shrink-0 ${
                            ativo
                              ? "text-white dark:text-[#38c6ff]"
                              : "text-[#64748b] dark:text-[#8ca5c4]"
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {mostrarBadge && (
                        <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-red-500 px-1.5 text-xs font-extrabold text-white">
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
          <div className="mt-2.5 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-2 dark:border-[#3c506f]/60 dark:bg-[#0a2a6b]/55">
            <p className="mb-1 px-1 text-[0.6875rem] font-bold uppercase tracking-widest text-[#5a6270] dark:text-[#9fb3d1]">
              Modo de acesso
            </p>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#e2e8f0]/70 p-1 dark:bg-[#021849]/75">
              <button
                type="button"
                disabled={alternandoModo}
                onClick={() => alternarModo("jogador")}
                className={`min-h-9 rounded-md px-2 py-1.5 text-xs font-bold transition disabled:opacity-60 ${
                  modoVisualizacao === "jogador"
                    ? "bg-[#0066e6] text-white shadow-sm"
                    : "text-[#475569] hover:text-[#0f172a] dark:text-[#c5d5e9] dark:hover:text-white"
                }`}
              >
                Jogador
              </button>
              <button
                type="button"
                disabled={alternandoModo}
                onClick={() => alternarModo("superadmin")}
                className={`min-h-9 rounded-md px-2 py-1.5 text-xs font-bold transition disabled:opacity-60 ${
                  modoVisualizacao === "superadmin"
                    ? "bg-[#0066e6] text-white shadow-sm"
                    : "text-[#475569] hover:text-[#0f172a] dark:text-[#c5d5e9] dark:hover:text-white"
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
        <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-2 dark:border-[#3c506f]/60 dark:bg-[#0a2a6b]/70">
          <Link
            href="/perfil"
            onClick={() => aoClicarNav("/perfil")}
            className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1 transition ${
              isAtivo("/perfil")
                ? "bg-[#e8f4ff] ring-1 ring-[#bfdbfe] dark:bg-[#0066e6]/40 dark:ring-[#38c6ff]/40"
                : "hover:bg-[#eef1f6] dark:hover:bg-[#021849]/50"
            }`}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0066e6] text-xs font-bold text-white ring-1 ring-[#bfdbfe] dark:ring-[#38c6ff]/40">
              {inicialUsuario}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-[#0f172a] dark:text-white">
                {nomeUsuario}
              </p>
              <p className="text-xs text-[#0066e6] dark:text-[#38c6ff]">Meu perfil</p>
            </div>
          </Link>
          <button
            type="button"
            disabled={saindo}
            onClick={sair}
            title="Sair da conta"
            aria-label="Sair da conta"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#d5dbe6] bg-white text-[#475569] transition hover:bg-[#f1f5f9] hover:text-[#0f172a] disabled:opacity-50 dark:border-[#3c506f] dark:bg-[#021849]/60 dark:text-[#c5d5e9] dark:hover:bg-[#021849] dark:hover:text-white"
          >
            <NavIcon name="sair" className="h-4 w-4" />
          </button>
        </div>
      </aside>

      {/* Cabeçalho fixo no celular/tablet (<1024px) */}
      <header className="fixed inset-x-0 top-0 z-30 box-content flex h-14 items-center justify-between border-b border-[#e2e8f0] bg-white px-4 pt-[env(safe-area-inset-top)] text-[#0f172a] shadow-xs dark:border-[#24437a] dark:bg-[#071633] dark:text-white dark:shadow-[0_4px_20px_rgba(0,0,0,0.55)] lg:hidden">
        <Link
          href="/inicio"
          replace
          onClick={() => aoClicarNav("/inicio")}
          className="flex min-h-11 min-w-0 items-center gap-2.5"
        >
          <BrandBadge />
          <div className="min-w-0">
            <span className="block truncate text-sm font-extrabold tracking-tight text-[#0f172a] dark:text-white">
              Peneira FC
            </span>
            <span className="block truncate text-xs font-medium text-[#0066e6] dark:text-[#38c6ff]">
              {grupos.length === 1 ? grupos[0].nome : "Seu jogo organizado"}
            </span>
          </div>
        </Link>
        <div className="flex shrink-0 items-center gap-2">
          <GrupoSeletorTopo grupos={grupos} variant="mobile" />
          {podeVerPendentesEfetivo && totalPendentesVisivel > 0 && (
            <button
              type="button"
              onClick={() => {
                setMenuMaisAberto(false);
                abrirModalPendentes();
              }}
              aria-label={`Abrir ${totalPendentesVisivel} aprovações pendentes`}
              className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-amber-300 bg-amber-50 text-amber-700 transition active:scale-95 dark:border-amber-300/60 dark:bg-amber-400/20 dark:text-amber-200"
            >
              <Bell className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
              <span className="absolute top-0 right-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[0.6875rem] font-extrabold text-white ring-2 ring-white dark:ring-[#0a2a6b]">
                {totalPendentesVisivel}
              </span>
            </button>
          )}
          <Link
            href="/perfil"
            onClick={() => aoClicarNav("/perfil")}
            aria-label="Abrir meu perfil"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0066e6] text-sm font-bold text-white ring-2 ring-[#bfdbfe] transition active:scale-95 dark:ring-[#38c6ff]/40"
          >
            {inicialUsuario}
          </Link>
        </div>
      </header>

      {/* Painel deslizante "Mais" no celular/tablet (<1024px) */}
      {menuMaisAberto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mais opções do menu"
          className="fixed inset-0 z-30 lg:hidden"
        >
          <button
            type="button"
            tabIndex={-1}
            aria-label="Fechar menu"
            onClick={() => setMenuMaisAberto(false)}
            className="absolute inset-x-0 top-0 -bottom-96 bg-[#021849]/50 backdrop-blur-[2px]"
          />
          <div
            ref={drawerMaisRef}
            tabIndex={-1}
            className="absolute inset-x-0 bottom-0 max-h-[calc(100dvh-4.5rem)] overflow-y-auto overscroll-contain rounded-t-3xl border-t border-[#e2e8f0] bg-white px-4 pt-3 pb-[calc(6.25rem+env(safe-area-inset-bottom))] shadow-2xl dark:border-[#1e3a6e] dark:bg-[#0b1e47]"
          >
            <div className="mx-auto w-full max-w-xl">
            <div className="mx-auto mb-3.5 h-1 w-10 rounded-full bg-[#cbd5e1] dark:bg-[#274884]" />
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
                <p className="mb-1.5 px-1 text-xs font-bold uppercase tracking-wider text-[#5a6270]">
                  Modo de acesso
                </p>
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#e2e8f0]/70 p-1">
                  <button
                    type="button"
                    disabled={alternandoModo}
                    onClick={() => alternarModo("jogador")}
                    className={`min-h-11 rounded-lg px-3 py-1.5 text-xs font-bold transition disabled:opacity-60 ${
                      modoVisualizacao === "jogador"
                        ? "bg-[#0066e6] text-white shadow-sm"
                        : "text-[#5a6270] dark:text-[#cbd5e1]"
                    }`}
                  >
                    Jogador
                  </button>
                  <button
                    type="button"
                    disabled={alternandoModo}
                    onClick={() => alternarModo("superadmin")}
                    className={`min-h-11 rounded-lg px-3 py-1.5 text-xs font-bold transition disabled:opacity-60 ${
                      modoVisualizacao === "superadmin"
                        ? "bg-[#0066e6] text-white shadow-sm dark:ring-1 dark:ring-[#38c6ff]/50"
                        : "text-[#5a6270] dark:text-[#cbd5e1]"
                    }`}
                  >
                    Superadmin
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 min-[360px]:gap-2.5">
              {itensMaisMobile.map((item, idx) => {
                const expandirUltimoMais =
                  itensMaisMobile.length % 2 === 1 &&
                  idx === itensMaisMobile.length - 1;
                if (item.icon === "feedback") {
                  return (
                    <button
                      key={item.href}
                      type="button"
                      onClick={() => {
                        setMenuMaisAberto(false);
                        setFeedbackInicial(null);
                        setFeedbackChave((k) => k + 1);
                        setFeedbackAberto(true);
                      }}
                      className={`relative flex min-h-14 items-start gap-2.5 rounded-2xl border border-[#e2e8f0] bg-[#f8fafc] p-3 text-left transition active:bg-[#f1f5f9] ${
                        expandirUltimoMais ? "min-[360px]:col-span-2" : ""
                      }`}
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#021849] ring-1 ring-[#e2e8f0]">
                        <NavIcon name={item.icon} className="h-4.5 w-4.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold leading-snug text-[#1a1a2e]">
                          {item.label}
                        </p>
                        {item.descricao && (
                          <p className="mt-0.5 text-xs leading-snug text-[#5a6270]">
                            {item.descricao}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                }

                const ativo = isAtivo(item.href);
                const mostrarBadge =
                  item.href === "/gestao" && totalPendentesVisivel > 0;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    replace={ehAbaPrincipal(item.href)}
                    onClick={() => aoClicarNav(item.href)}
                    className={`relative flex min-h-14 items-start gap-2.5 rounded-2xl border p-3 transition ${
                      expandirUltimoMais ? "min-[360px]:col-span-2" : ""
                    } ${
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
                      <NavIcon name={item.icon} className="h-4.5 w-4.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold leading-snug text-[#1a1a2e]">
                        {item.label}
                      </p>
                      {item.descricao && (
                        <p className="mt-0.5 text-xs leading-snug text-[#5a6270]">
                          {mostrarBadge
                            ? `${totalPendentesVisivel} pendente${totalPendentesVisivel > 1 ? "s" : ""}`
                            : item.descricao}
                        </p>
                      )}
                    </div>
                    {mostrarBadge && (
                      <span className="absolute top-2 right-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[0.6875rem] font-extrabold text-white">
                        {totalPendentesVisivel}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>

            <button
              type="button"
              disabled={saindo}
              onClick={sair}
              className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700 transition active:bg-red-100 disabled:opacity-60 dark:border-red-400/50 dark:bg-red-500/20 dark:text-red-200 dark:hover:bg-red-500/30"
            >
              <NavIcon name="sair" className="h-4 w-4" />
              {saindo ? "Saindo..." : "Sair da conta"}
            </button>
            </div>
          </div>
        </div>
      )}

      {/* Navegação inferior flutuante em ilha ("Liquid Glass") no celular/tablet (<1024px) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 flex justify-center px-3 lg:hidden">
        <nav
          aria-label="Navegação principal"
          className={`pointer-events-auto grid max-w-lg grid-cols-5 items-center rounded-full border px-1.5 py-1.5 backdrop-blur-xl transition-all duration-300 ease-out border-white/75 bg-[#faf9f6]/80 shadow-[0_12px_32px_rgba(2,24,73,0.14),inset_0_1px_0_rgba(255,255,255,0.85)] dark:border-[#38c6ff]/25 dark:bg-[#071633]/80 dark:shadow-[0_14px_36px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.08)] ${
            ilhaCompacta ? "w-[86%]" : "w-full"
          }`}
        >
          {abasMobile.map((item) => {
            const ativo = !menuMaisAberto && isAtivo(item.href);

            // Botão central de destaque: Partidas (estilo app esportivo, elevado e colorido)
            if (item.href === "/partidas") {
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  replace
                  onClick={() => aoClicarNav(item.href)}
                  aria-current={ativo ? "page" : undefined}
                  className="relative flex min-w-0 flex-col items-center justify-end rounded-full text-xs transition-all duration-300 active:scale-95"
                >
                  <span
                    className={`flex items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#0066e6] via-[#1a7cf0] to-[#38c6ff] text-white ring-4 ring-white transition-all duration-300 dark:ring-[#071633] ${
                      ilhaCompacta ? "-mt-3 h-10 w-10" : "-mt-5 h-12 w-12"
                    } ${
                      ativo
                        ? "scale-105 shadow-[0_6px_20px_rgba(56,198,255,0.55)]"
                        : "shadow-[0_4px_14px_rgba(0,102,230,0.35)]"
                    }`}
                  >
                    {!erroIconePartidas ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src="/icone-peneira-partidas.png"
                        alt=""
                        aria-hidden="true"
                        onError={() => setErroIconePartidas(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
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
                    )}
                  </span>
                  <span
                    className={`overflow-hidden truncate transition-all duration-300 text-[0.6875rem] ${
                      ilhaCompacta
                        ? "mt-0 max-h-0 opacity-0"
                        : "mt-0.5 max-h-4 opacity-100"
                    } ${
                      ativo
                        ? "font-extrabold text-[#0066e6] dark:text-[#38c6ff]"
                        : "font-semibold text-[#5a6270] dark:text-[#9fb3d1]"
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
                replace
                onClick={() => aoClicarNav(item.href)}
                aria-current={ativo ? "page" : undefined}
                className={`relative flex min-w-0 flex-col items-center justify-center rounded-full py-1.5 text-xs transition-all duration-300 active:scale-95 ${
                  ativo
                    ? "bg-[#0066e6]/15 font-extrabold text-[#0066e6] dark:bg-[#0066e6] dark:text-white dark:shadow-[0_4px_12px_rgba(0,102,230,0.35)]"
                    : "font-medium text-[#475569] hover:text-[#0f172a] dark:text-[#9fb3d1] dark:hover:text-white"
                }`}
              >
                <span className="flex items-center justify-center">
                  <NavIcon
                    name={item.icon}
                    className={`transition-transform ${
                      ativo ? "h-[1.3125rem] w-[1.3125rem] stroke-[2.3]" : "h-5 w-5 stroke-[1.8]"
                    }`}
                  />
                </span>
                <span
                  className={`overflow-hidden truncate transition-all duration-300 text-[0.6875rem] ${
                    ilhaCompacta
                      ? "mt-0 max-h-0 opacity-0"
                      : "mt-0.5 max-h-4 opacity-100"
                  }`}
                >
                  {item.label}
                </span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setIlhaCompacta(false);
              setMenuMaisAberto((v) => !v);
            }}
            aria-expanded={menuMaisAberto}
            className={`relative flex min-w-0 flex-col items-center justify-center rounded-full py-1.5 text-xs transition-all duration-300 active:scale-95 ${
              maisAtivo
                ? "bg-[#0066e6]/15 font-extrabold text-[#0066e6] dark:bg-[#0066e6] dark:text-white dark:shadow-[0_4px_12px_rgba(0,102,230,0.35)]"
                : "font-medium text-[#475569] hover:text-[#0f172a] dark:text-[#9fb3d1] dark:hover:text-white"
            }`}
          >
            <span className="relative flex items-center justify-center">
              <NavIcon
                name="mais"
                className={`transition-transform ${
                  maisAtivo ? "h-[1.3125rem] w-[1.3125rem] stroke-[2.3]" : "h-5 w-5 stroke-[1.8]"
                }`}
              />
              {podeVerPendentesEfetivo && totalPendentesVisivel > 0 && (
                <span className="absolute -top-1 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[0.6875rem] font-extrabold text-white ring-2 ring-white dark:ring-[#071633]">
                  {totalPendentesVisivel}
                </span>
              )}
            </span>
            <span
              className={`overflow-hidden truncate transition-all duration-300 text-[0.6875rem] ${
                ilhaCompacta
                  ? "mt-0 max-h-0 opacity-0"
                  : "mt-0.5 max-h-4 opacity-100"
              }`}
            >
              Mais
            </span>
          </button>
        </nav>
      </div>

      <FeedbackModal
        key={feedbackChave}
        aberto={feedbackAberto}
        dadosIniciais={feedbackInicial}
        onFechar={() => {
          setFeedbackAberto(false);
          setFeedbackInicial(null);
        }}
      />
    </>
  );
}
