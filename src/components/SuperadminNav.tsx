"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";

const ROTAS_SUPERADMIN = [
  "/superadmin/grupos",
  "/superadmin/assinaturas",
  "/superadmin/usuarios",
  "/superadmin/novidades",
  "/superadmin/feedbacks",
];

export function SuperadminNav() {
  const pathname = usePathname();
  const emSubpagina = ROTAS_SUPERADMIN.some(
    (rota) => pathname === rota || pathname.startsWith(`${rota}/`),
  );

  // No hub (/superadmin), exibe apenas o Painel Superadmin com cards
  if (!emSubpagina) {
    return null;
  }

  return (
    <div className="mb-4 flex items-center">
      <Link
        href="/superadmin"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#e2e8f0] bg-white px-4 py-2 text-xs font-bold text-[#021849] shadow-xs transition hover:border-[#cbd5e1] hover:bg-[#f8fafc] active:scale-[0.98] dark:border-[#1e3a6e] dark:bg-[#081636] dark:text-[#e2e8f0] dark:hover:border-[#274884] dark:hover:bg-[#0b1e47]"
      >
        <ChevronLeft size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
        <span>Voltar para Superadmin</span>
      </Link>
    </div>
  );
}
