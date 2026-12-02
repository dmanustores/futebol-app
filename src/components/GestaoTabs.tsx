"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePendentesNotificacao } from "@/src/components/PendentesNotificacaoProvider";

const ABAS = [
  { href: "/gestao/pendentes", label: "Pendentes" },
  { href: "/gestao/membros", label: "Membros" },
  { href: "/gestao/sorteio", label: "Sorteio" },
  { href: "/gestao/financeiro", label: "Financeiro" },
  { href: "/gestao/presenca", label: "Presença" },
  { href: "/gestao/logs", label: "Logs" },
  { href: "/gestao/configuracoes", label: "Configurações" },
];

export function GestaoTabs() {
  const pathname = usePathname();
  const { total: totalPendentes } = usePendentesNotificacao();
  const ativoRef = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    ativoRef.current?.scrollIntoView({
      inline: "center",
      block: "nearest",
      behavior: "smooth",
    });
  }, [pathname]);

  return (
    <div className="no-scrollbar mb-6 flex gap-2 overflow-x-auto pb-1 md:flex-wrap md:overflow-visible">
      {ABAS.map((aba) => {
        const ativo = pathname === aba.href;
        const mostrarBadge =
          aba.href === "/gestao/pendentes" && totalPendentes > 0;
        return (
          <Link
            key={aba.href}
            ref={ativo ? ativoRef : undefined}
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
  );
}
