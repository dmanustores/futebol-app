"use client";

import Link from "next/link";
import { Building2, Megaphone, MessageSquare, Users } from "lucide-react";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";

const CARDS_SUPERADMIN = [
  {
    href: "/superadmin/grupos",
    label: "Grupos",
    descricao: "Criar, editar e gerenciar",
    icon: "grupos" as const,
  },
  {
    href: "/superadmin/usuarios",
    label: "Usuários",
    descricao: "Contas, senhas e acessos",
    icon: "usuarios" as const,
  },
  {
    href: "/superadmin/novidades",
    label: "Novidades",
    descricao: "Comunicados globais",
    icon: "novidades" as const,
  },
  {
    href: "/superadmin/feedbacks",
    label: "Feedbacks",
    descricao: "Relatos e radar de erros",
    icon: "feedbacks" as const,
  },
];

function SuperadminCardIcon({
  name,
}: {
  name: (typeof CARDS_SUPERADMIN)[number]["icon"];
}) {
  const props = {
    size: ICON_SIZE.md,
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

export default function SuperadminHubPage() {
  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#d5dbe6] bg-gradient-to-br from-white via-[#f8fbff] to-[#eaf2ff] p-5 text-[#0f172a] shadow-sm dark:border-[#1e3a6e] dark:from-[#021849] dark:via-[#06204f] dark:to-[#0a2a6b] dark:text-white">
        <p className="text-[0.6875rem] font-bold uppercase tracking-widest text-[#0066e6] dark:text-[#38c6ff]">
          Administração Global
        </p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#0f172a] dark:text-white">
          Painel Superadmin
        </h1>
        <p className="mt-1 text-xs text-[#475569] dark:text-[#c5d5e9]">
          Escolha a área global que deseja gerenciar na plataforma.
        </p>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {CARDS_SUPERADMIN.map((card) => (
          <Link
            key={card.href}
            href={card.href}
            className="group relative flex flex-col justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 transition hover:border-[#cbd5e1] active:scale-[0.98]"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e8f4ff] text-[#0066e6]">
                <SuperadminCardIcon name={card.icon} />
              </span>
              <span className="text-xs font-bold text-[#475569] transition group-hover:translate-x-0.5 group-hover:text-[#0066e6]">
                →
              </span>
            </div>

            <div className="min-w-0">
              <p className="text-sm leading-snug font-extrabold text-[#1a1a2e]">
                {card.label}
              </p>
              <p className="mt-0.5 text-xs leading-snug text-[#5a6270]">
                {card.descricao}
              </p>
            </div>
          </Link>
        ))}
      </section>
    </div>
  );
}
