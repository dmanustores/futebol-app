"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePendentesNotificacao } from "@/src/components/PendentesNotificacaoProvider";

export type GestaoIconKey =
  | "pendentes"
  | "membros"
  | "sorteio"
  | "financeiro"
  | "presenca"
  | "logs"
  | "configuracoes";

export const ABAS_GESTAO: Array<{
  href: string;
  label: string;
  descricao: string;
  icon: GestaoIconKey;
}> = [
  {
    href: "/gestao/pendentes",
    label: "Pendentes",
    descricao: "Aprovar e convite",
    icon: "pendentes",
  },
  {
    href: "/gestao/membros",
    label: "Membros",
    descricao: "Notas e papéis",
    icon: "membros",
  },
  {
    href: "/gestao/sorteio",
    label: "Sorteio",
    descricao: "Montar 3 times",
    icon: "sorteio",
  },
  {
    href: "/gestao/financeiro",
    label: "Financeiro",
    descricao: "Pix e caixa mensal",
    icon: "financeiro",
  },
  {
    href: "/gestao/presenca",
    label: "Presença",
    descricao: "Faltas e avisos",
    icon: "presenca",
  },
  {
    href: "/gestao/logs",
    label: "Logs",
    descricao: "Auditoria do grupo",
    icon: "logs",
  },
  {
    href: "/gestao/configuracoes",
    label: "Configurações",
    descricao: "Pix, local e bot",
    icon: "configuracoes",
  },
];

export function GestaoIcon({
  name,
  className = "h-[18px] w-[18px]",
}: {
  name: GestaoIconKey;
  className?: string;
}) {
  switch (name) {
    case "pendentes":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <line x1="19" y1="8" x2="19" y2="14" />
          <line x1="22" y1="11" x2="16" y2="11" />
        </svg>
      );
    case "membros":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "sorteio":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3 4 7v6c0 5 3.4 7.8 8 9 4.6-1.2 8-4 8-9V7l-8-4Z" />
          <path d="M12 3v19" />
        </svg>
      );
    case "financeiro":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <line x1="2" y1="10" x2="22" y2="10" />
        </svg>
      );
    case "presenca":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 12l2 2 4-4" />
          <circle cx="12" cy="12" r="9" />
        </svg>
      );
    case "logs":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="8" y1="13" x2="16" y2="13" />
          <line x1="8" y1="17" x2="13" y2="17" />
        </svg>
      );
    case "configuracoes":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
        </svg>
      );
  }
}

export function GestaoTabs() {
  const pathname = usePathname();
  const { total: totalPendentes } = usePendentesNotificacao();

  if (pathname === "/gestao") return null;

  const abaAtual = ABAS_GESTAO.find((a) => a.href === pathname) ?? ABAS_GESTAO[0];

  return (
    <div className="mb-5 flex items-center justify-between gap-3">
      <Link
        href="/gestao"
        className="inline-flex items-center gap-1.5 rounded-xl border border-[#e2e8f0] bg-white px-3.5 py-2 text-xs font-bold text-[#1a1a2e] shadow-xs transition hover:border-[#cbd5e1] active:scale-[0.98]"
      >
        <svg
          className="h-3.5 w-3.5 text-[#0066e6]"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="15 18 9 12 15 6" />
        </svg>
        <span>Voltar para Gestão</span>
        {totalPendentes > 0 && pathname !== "/gestao/pendentes" && (
          <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-extrabold text-white">
            {totalPendentes}
          </span>
        )}
      </Link>

      <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#e8f4ff] px-3 py-1.5 text-xs font-extrabold text-[#0066e6]">
        <GestaoIcon name={abaAtual.icon} className="h-3.5 w-3.5" />
        <span>{abaAtual.label}</span>
      </span>
    </div>
  );
}

export function GestaoVoltarRodape() {
  const pathname = usePathname();
  const [temRolagem, setTemRolagem] = useState(false);

  useEffect(() => {
    if (pathname === "/gestao") return;

    function verificarRolagem() {
      const alturaConteudo = document.documentElement.scrollHeight;
      const alturaVisivel = window.innerHeight;
      setTemRolagem(alturaConteudo > alturaVisivel + 120);
    }

    const observer = new ResizeObserver(verificarRolagem);
    observer.observe(document.body);
    window.addEventListener("resize", verificarRolagem);
    const timer = window.setTimeout(verificarRolagem, 150);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", verificarRolagem);
      window.clearTimeout(timer);
    };
  }, [pathname]);

  if (pathname === "/gestao" || !temRolagem) return null;

  return (
    <div className="mt-6">
      <Link
        href="/gestao"
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[#e2e8f0] bg-white px-4 py-3 text-sm font-bold text-[#1a1a2e] shadow-xs transition hover:border-[#cbd5e1] active:scale-[0.98] md:inline-flex md:w-auto md:px-5 md:py-2.5 md:text-xs"
      >
        <svg
          className="h-4 w-4 text-[#0066e6]"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="15 18 9 12 15 6" />
        </svg>
        <span>Voltar para Gestão</span>
      </Link>
    </div>
  );
}
