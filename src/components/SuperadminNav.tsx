"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, ChevronLeft, Megaphone, MessageSquare, Users } from "lucide-react";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";

const ABAS = [
  { href: "/superadmin/grupos", label: "Grupos", icon: "grupos" as const },
  { href: "/superadmin/usuarios", label: "Usuários", icon: "usuarios" as const },
  { href: "/superadmin/novidades", label: "Novidades", icon: "novidades" as const },
  { href: "/superadmin/feedbacks", label: "Feedbacks", icon: "feedbacks" as const },
];

function SuperadminBadgeIcon({ name }: { name: (typeof ABAS)[number]["icon"] }) {
  const props = {
    size: ICON_SIZE.sm,
    strokeWidth: ICON_STROKE,
    "aria-hidden": true as const,
  };
  switch (name) {
    case "grupos":
      return <Building2 {...props} />;
    case "usuarios":
      return <Users {...props} />;
    case "novidades":
      return <Megaphone {...props} />;
    case "feedbacks":
      return <MessageSquare {...props} />;
  }
}

export function SuperadminNav() {
  const pathname = usePathname();
  const atual = ABAS.find(
    (aba) => pathname === aba.href || pathname.startsWith(`${aba.href}/`),
  );

  // No hub (/superadmin), exibe apenas o Painel Superadmin com cards
  if (!atual) {
    return null;
  }

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <Link
        href="/superadmin"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#e2e8f0] bg-white px-4 py-2 text-xs font-bold text-[#021849] shadow-xs transition hover:border-[#cbd5e1] hover:bg-[#f8fafc] active:scale-[0.98]"
      >
        <ChevronLeft size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
        <span>Voltar para Superadmin</span>
      </Link>

      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e8f4ff] px-3 py-1.5 text-xs font-bold text-[#0066e6]">
        <SuperadminBadgeIcon name={atual.icon} />
        <span>{atual.label}</span>
      </span>
    </div>
  );
}
