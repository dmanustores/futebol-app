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
    <div className="mb-6 grid grid-cols-3 gap-2 pb-1 md:flex md:flex-wrap">
      {ABAS.map((aba) => {
        const ativo =
          pathname === aba.href || pathname.startsWith(`${aba.href}/`);
        return (
          <Link
            key={aba.href}
            href={aba.href}
            className={`inline-flex min-h-11 items-center justify-center rounded-xl px-3 py-2 text-center text-sm font-semibold transition md:px-4 ${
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
