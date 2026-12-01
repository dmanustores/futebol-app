"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

interface Props {
  nomeUsuario: string;
  podeGestao: boolean;
  isSuperadmin: boolean;
}

type IconKey =
  | "inicio"
  | "lista"
  | "inscricao"
  | "times"
  | "partidas"
  | "gestao"
  | "admin"
  | "perfil";

function NavIcon({ name, className = "h-5 w-5" }: { name: IconKey; className?: string }) {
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
  }
}

function BrandBadge() {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#007a38] text-white shadow-sm ring-1 ring-[#8de6ad]/30">
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <polygon points="12 7.5 15.8 10.2 14.4 14.7 9.6 14.7 8.2 10.2" />
        <path d="M12 3v4.5M20.5 9.2l-4.7 1M17.3 19.3l-2.9-4.6M6.7 19.3l2.9-4.6M3.5 9.2l4.7 1" />
      </svg>
    </span>
  );
}

export function AppNav({ nomeUsuario, podeGestao, isSuperadmin }: Props) {
  const pathname = usePathname();
  const router = useRouter();

  const itens: { href: string; label: string; icon: IconKey }[] = [
    { href: "/inicio", label: "Início", icon: "inicio" },
    { href: "/lista", label: "Lista", icon: "lista" },
    { href: "/minha-inscricao", label: "Inscrição", icon: "inscricao" },
    { href: "/times", label: "Times", icon: "times" },
    { href: "/partidas", label: "Partidas", icon: "partidas" },
    ...(podeGestao ? [{ href: "/gestao/pendentes", label: "Gestão", icon: "gestao" as const }] : []),
    ...(isSuperadmin ? [{ href: "/superadmin/grupos", label: "Admin", icon: "admin" as const }] : []),
    { href: "/perfil", label: "Perfil", icon: "perfil" },
  ];

  const inicialUsuario = (nomeUsuario?.trim()?.[0] || "J").toUpperCase();

  async function sair() {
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

  return (
    <>
      {/* Barra lateral no computador */}
      <aside className="hidden w-64 shrink-0 flex-col bg-[#03173d] px-4 py-5 text-white md:flex">
        <div className="mb-7 flex items-center gap-3 px-1">
          <BrandBadge />
          <div className="min-w-0">
            <p className="truncate text-base font-bold tracking-tight text-white">
              Lista de Futebol
            </p>
            <p className="text-[11px] font-medium text-[#8de6ad]">
              Seu racha organizado
            </p>
          </div>
        </div>

        <nav className="flex flex-1 flex-col gap-1">
          {itens.map((item) => {
            const ativo = isAtivo(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  ativo
                    ? "bg-[#007a38] text-white shadow-sm"
                    : "text-[#c5d5e9] hover:bg-[#0a2a5e] hover:text-white"
                }`}
              >
                <NavIcon
                  name={item.icon}
                  className={`h-[18px] w-[18px] shrink-0 ${
                    ativo ? "text-[#8de6ad]" : "text-[#8ca5c4]"
                  }`}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-6 rounded-xl border border-[#3c506f]/60 bg-[#0a2a5e]/70 p-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#007a38]/30 text-xs font-bold text-[#8de6ad] ring-1 ring-[#8de6ad]/40">
              {inicialUsuario}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white">
                {nomeUsuario}
              </p>
              <p className="text-[11px] text-[#8ca5c4]">Conectado</p>
            </div>
          </div>
          <button
            type="button"
            onClick={sair}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-[#3c506f] bg-[#03173d]/60 px-3 py-1.5 text-xs font-medium text-[#c5d5e9] transition hover:bg-[#03173d] hover:text-white"
          >
            Sair da conta
          </button>
        </div>
      </aside>

      {/* Cabeçalho no celular */}
      <header className="sticky top-0 z-20 flex items-center justify-between bg-gradient-to-r from-[#03173d] to-[#0a2a5e] px-4 py-3 text-white shadow-sm md:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <BrandBadge />
          <div className="min-w-0">
            <span className="block truncate text-sm font-bold tracking-tight text-white">
              Lista de Futebol
            </span>
            <span className="block truncate text-[11px] text-[#8de6ad]">
              {nomeUsuario}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={sair}
          className="rounded-lg border border-[#3c506f] bg-[#03173d]/50 px-3 py-1.5 text-xs font-medium text-[#c5d5e9] transition hover:bg-[#03173d] hover:text-white"
        >
          Sair
        </button>
      </header>

      {/* Navegação inferior no celular */}
      <nav
        aria-label="Navegação principal"
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-[#e2e8f0] bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(3,23,61,0.06)] backdrop-blur md:hidden"
      >
        <div className="no-scrollbar flex w-full overflow-x-auto">
          {itens.map((item) => {
            const ativo = isAtivo(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex min-w-[60px] flex-1 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium transition ${
                  ativo
                    ? "text-[#007a38]"
                    : "text-[#5a6270] hover:text-[#03173d]"
                }`}
              >
                {ativo && (
                  <span className="absolute top-0 h-0.5 w-8 rounded-b-full bg-[#007a38]" />
                )}
                <NavIcon
                  name={item.icon}
                  className={`h-5 w-5 ${ativo ? "stroke-[2.3]" : "stroke-[1.8]"}`}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
