"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITENS = [
  { href: "/superadmin/grupos", label: "Grupos" },
  { href: "/superadmin/usuarios", label: "Usuários" },
];

export function SuperadminNav() {
  const pathname = usePathname();

  return (
    <nav className="flex gap-2 text-sm">
      {ITENS.map((item) => {
        const ativo =
          pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`rounded-xl px-3.5 py-1.5 text-sm font-semibold transition ${
              ativo
                ? "bg-[#007a38] text-white shadow-sm"
                : "text-[#c5d5e9] hover:bg-[#0a2a5e] hover:text-white"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
