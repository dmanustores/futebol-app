"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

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

  return (
    <div className="no-scrollbar mb-6 flex gap-2 overflow-x-auto pb-1">
      {ABAS.map((aba) => {
        const ativo = pathname === aba.href;
        return (
          <Link
            key={aba.href}
            href={aba.href}
            className={`shrink-0 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              ativo
                ? "bg-[#03173d] text-white shadow-sm"
                : "border border-[#e2e8f0] bg-white text-[#5a6270] hover:border-[#cbd5e1] hover:text-[#03173d]"
            }`}
          >
            {aba.label}
          </Link>
        );
      })}
    </div>
  );
}
