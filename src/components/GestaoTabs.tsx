"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CheckCircle2,
  ChevronLeft,
  CreditCard,
  FileText,
  Settings,
  Shield,
  UserPlus,
  Users,
} from "lucide-react";
import { usePendentesNotificacao } from "@/src/components/PendentesNotificacaoProvider";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";

export type GestaoIconKey =
  | "pendentes"
  | "membros"
  | "sorteio"
  | "financeiro"
  | "presenca"
  | "logs"
  | "configuracoes";

export const ABAS_GESTAO: Array<{
  href: string;
  label: string;
  descricao: string;
  icon: GestaoIconKey;
}> = [
  {
    href: "/gestao/pendentes",
    label: "Pendentes",
    descricao: "Aprovar e convite",
    icon: "pendentes",
  },
  {
    href: "/gestao/sorteio",
    label: "Sorteio",
    descricao: "Montar 3 times",
    icon: "sorteio",
  },
  {
    href: "/gestao/configuracoes",
    label: "Configurações do Grupo",
    descricao: "Dados, regras, coletes e bot",
    icon: "configuracoes",
  },
  {
    href: "/gestao/membros",
    label: "Membros",
    descricao: "Notas e papéis",
    icon: "membros",
  },
  {
    href: "/gestao/presenca",
    label: "Presença",
    descricao: "Faltas e avisos",
    icon: "presenca",
  },
  {
    href: "/gestao/financeiro",
    label: "Financeiro",
    descricao: "Pix e caixa mensal",
    icon: "financeiro",
  },
  {
    href: "/gestao/logs",
    label: "Logs",
    descricao: "Auditoria do grupo",
    icon: "logs",
  },
];

export function GestaoIcon({
  name,
  className = "h-5 w-5",
}: {
  name: GestaoIconKey;
  className?: string;
}) {
  switch (name) {
    case "pendentes":
      return <UserPlus className={className} strokeWidth={ICON_STROKE} aria-hidden="true" />;
    case "membros":
      return <Users className={className} strokeWidth={ICON_STROKE} aria-hidden="true" />;
    case "sorteio":
      return <Shield className={className} strokeWidth={ICON_STROKE} aria-hidden="true" />;
    case "financeiro":
      return <CreditCard className={className} strokeWidth={ICON_STROKE} aria-hidden="true" />;
    case "presenca":
      return <CheckCircle2 className={className} strokeWidth={ICON_STROKE} aria-hidden="true" />;
    case "logs":
      return <FileText className={className} strokeWidth={ICON_STROKE} aria-hidden="true" />;
    case "configuracoes":
      return <Settings className={className} strokeWidth={ICON_STROKE} aria-hidden="true" />;
  }
}

export function GestaoTabs() {
  const pathname = usePathname();
  const { total: totalPendentes } = usePendentesNotificacao();

  if (pathname === "/gestao") return null;

  const abaAtual = ABAS_GESTAO.find((a) => a.href === pathname) ?? ABAS_GESTAO[0];

  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <Link
        href="/gestao"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#e2e8f0] bg-white px-3.5 py-2 text-xs font-bold text-[#1a1a2e] shadow-xs transition hover:border-[#cbd5e1] active:scale-[0.98]"
      >
        <ChevronLeft
          size={ICON_SIZE.sm}
          strokeWidth={ICON_STROKE}
          className="text-[#0066e6]"
          aria-hidden="true"
        />
        <span>Voltar para Gestão</span>
        {totalPendentes > 0 && pathname !== "/gestao/pendentes" && (
          <span className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-xs font-extrabold text-white">
            {totalPendentes}
          </span>
        )}
      </Link>

      <span className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-[#e8f4ff] px-3 py-1.5 text-xs font-extrabold text-[#0066e6]">
        <GestaoIcon name={abaAtual.icon} className="h-4 w-4" />
        <span>{abaAtual.label}</span>
      </span>
    </div>
  );
}

export function GestaoVoltarRodape() {
  const pathname = usePathname();
  const [temRolagem, setTemRolagem] = useState(false);

  useEffect(() => {
    if (pathname === "/gestao") return;

    function verificarRolagem() {
      const alturaConteudo = document.documentElement.scrollHeight;
      const alturaVisivel = window.innerHeight;
      setTemRolagem(alturaConteudo > alturaVisivel + 120);
    }

    const observer = new ResizeObserver(verificarRolagem);
    observer.observe(document.body);
    window.addEventListener("resize", verificarRolagem);
    const timer = window.setTimeout(verificarRolagem, 150);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", verificarRolagem);
      window.clearTimeout(timer);
    };
  }, [pathname]);

  if (pathname === "/gestao" || !temRolagem) return null;

  return (
    <div className="mt-6">
      <Link
        href="/gestao"
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-[#e2e8f0] bg-white px-4 py-3 text-sm font-bold text-[#1a1a2e] shadow-xs transition hover:border-[#cbd5e1] active:scale-[0.98] md:inline-flex md:w-auto md:px-5 md:py-2.5 md:text-xs"
      >
        <ChevronLeft
          size={ICON_SIZE.sm}
          strokeWidth={ICON_STROKE}
          className="text-[#0066e6]"
          aria-hidden="true"
        />
        <span>Voltar para Gestão</span>
      </Link>
    </div>
  );
}
