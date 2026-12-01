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
    <div className="mb-6 flex flex-wrap gap-2 border-b border-zinc-200 pb-3">
      {ABAS.map((aba) => {
        const ativo = pathname === aba.href;
        return (
          <Link
            key={aba.href}
            href={aba.href}
            className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
              ativo
                ? "bg-emerald-600 text-white"
                : "bg-white text-zinc-700 hover:bg-zinc-100"
            }`}
          >
            {aba.label}
          </Link>
        );
      })}
    </div>
  );
}
