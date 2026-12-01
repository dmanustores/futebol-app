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
            className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
              ativo
                ? "bg-emerald-600 text-white"
                : "text-zinc-700 hover:bg-zinc-100"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
