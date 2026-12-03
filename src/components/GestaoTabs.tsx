"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePendentesNotificacao } from "@/src/components/PendentesNotificacaoProvider";

type GestaoIconKey =
  | "pendentes"
  | "membros"
  | "sorteio"
  | "financeiro"
  | "presenca"
  | "logs"
  | "configuracoes";

const ABAS: Array<{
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

function GestaoIcon({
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
  const [menuAberto, setMenuAberto] = useState(false);

  const abaAtual = ABAS.find((a) => a.href === pathname) ?? ABAS[0];

  return (
    <>
      {/* Celular: botão limpo que abre o painel deslizante em grade 2 colunas (sem corte lateral) */}
      <div className="mb-5 md:hidden">
        <button
          type="button"
          onClick={() => setMenuAberto(true)}
          aria-expanded={menuAberto}
          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-white px-4 py-3 text-left shadow-xs transition active:bg-[#f4f7fc]"
        >
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#021849] text-white">
              <GestaoIcon name={abaAtual.icon} />
            </span>
            <span className="min-w-0">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#5a6270]">
                Painel de Gestão
              </span>
              <span className="flex items-center gap-2 text-sm font-extrabold text-[#1a1a2e]">
                <span className="truncate">{abaAtual.label}</span>
                {totalPendentes > 0 && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[10px] font-extrabold text-white">
                    {totalPendentes}
                  </span>
                )}
              </span>
            </span>
          </span>

          <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#e8f4ff] px-3 py-1.5 text-xs font-bold text-[#0066e6]">
            Menu
            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </span>
        </button>
      </div>

      {/* Painel deslizante da Gestão no celular (mesmo padrão visual do menu Mais) */}
      {menuAberto && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            aria-label="Fechar menu de gestão"
            onClick={() => setMenuAberto(false)}
            className="absolute inset-0 bg-[#021849]/50 backdrop-blur-[2px]"
          />
          <div className="absolute inset-x-0 bottom-0 rounded-t-3xl border-t border-[#e2e8f0] bg-white px-4 pt-3 pb-[max(1.5rem,calc(env(safe-area-inset-bottom)+1rem))] shadow-2xl dark:border-[#1e3a6e] dark:bg-[#0b1e47]">
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[#cbd5e1] dark:bg-[#274884]" />
            <div className="mb-3 flex items-center justify-between px-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[#5a6270]">
                Menu da Gestão
              </p>
              <button
                type="button"
                onClick={() => setMenuAberto(false)}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-[#5a6270] hover:bg-[#f4f7fc]"
              >
                Fechar
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {ABAS.map((aba) => {
                const ativo = pathname === aba.href;
                const mostrarBadge =
                  aba.href === "/gestao/pendentes" && totalPendentes > 0;
                return (
                  <Link
                    key={aba.href}
                    href={aba.href}
                    onClick={() => setMenuAberto(false)}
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
                      <GestaoIcon name={aba.icon} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#1a1a2e]">
                        {aba.label}
                      </p>
                      <p className="truncate text-[11px] text-[#5a6270]">
                        {mostrarBadge
                          ? `${totalPendentes} pendente${totalPendentes > 1 ? "s" : ""}`
                          : aba.descricao}
                      </p>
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
          </div>
        </div>
      )}

      {/* Computador: pílulas completas sem corte */}
      <div className="mb-6 hidden flex-wrap gap-2 pb-1 md:flex">
        {ABAS.map((aba) => {
          const ativo = pathname === aba.href;
          const mostrarBadge =
            aba.href === "/gestao/pendentes" && totalPendentes > 0;
          return (
            <Link
              key={aba.href}
              href={aba.href}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                ativo
                  ? "bg-[#021849] text-white shadow-sm"
                  : "border border-[#e2e8f0] bg-white text-[#5a6270] hover:border-[#cbd5e1] hover:text-[#021849]"
              }`}
            >
              <span>{aba.label}</span>
              {mostrarBadge && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-extrabold text-white">
                  {totalPendentes}
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </>
  );
}
