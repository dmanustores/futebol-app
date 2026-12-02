"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ABAS = [
  { href: "/superadmin/grupos", label: "Grupos" },
  { href: "/superadmin/usuarios", label: "Usuários" },
  { href: "/superadmin/novidades", label: "Novidades" },
];

export function SuperadminNav() {
  const pathname = usePathname();

  return (
    <div className="no-scrollbar mb-6 flex gap-2 overflow-x-auto pb-1">
      {ABAS.map((aba) => {
        const ativo =
          pathname === aba.href || pathname.startsWith(`${aba.href}/`);
        return (
          <Link
            key={aba.href}
            href={aba.href}
            className={`shrink-0 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              ativo
                ? "bg-[#021849] text-white shadow-sm"
                : "border border-[#e2e8f0] bg-white text-[#5a6270] hover:border-[#cbd5e1] hover:text-[#021849]"
            }`}
          >
            {aba.label}
          </Link>
        );
      })}
    </div>
  );
}
