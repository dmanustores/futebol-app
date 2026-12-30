"use client";

import {
  createContext,
  useContext,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CheckCircle2,
  ChevronLeft,
  CreditCard,
  Crown,
  FileText,
  Settings,
  Shield,
  UserPlus,
  Users,
} from "lucide-react";
import { usePendentesNotificacao } from "@/src/components/PendentesNotificacaoProvider";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import { useTemRolagem } from "@/src/components/VoltarMais";

export interface GestaoVoltarOverride {
  label: string;
  onVoltar: () => void;
}

const GestaoNavContext = createContext<{
  voltarOverride: GestaoVoltarOverride | null;
  setVoltarOverride: (v: GestaoVoltarOverride | null) => void;
}>({
  voltarOverride: null,
  setVoltarOverride: () => {},
});

export function GestaoNavProvider({ children }: { children: ReactNode }) {
  const [voltarOverride, setVoltarOverride] =
    useState<GestaoVoltarOverride | null>(null);
  return (
    <GestaoNavContext.Provider value={{ voltarOverride, setVoltarOverride }}>
      {children}
    </GestaoNavContext.Provider>
  );
}

export function useGestaoVoltarOverride() {
  return useContext(GestaoNavContext);
}

export type GestaoIconKey =
  | "pendentes"
  | "membros"
  | "sorteio"
  | "financeiro"
  | "presenca"
  | "logs"
  | "configuracoes"
  | "plano";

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
    descricao: "Montar times e coletes",
    icon: "sorteio",
  },
  {
    href: "/gestao/configuracoes",
    label: "Configurações do Grupo",
    descricao: "Dados, regras e bot",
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
  {
    href: "/gestao/plano",
    label: "Plano do Racha",
    descricao: "Assinatura Basic / PRO",
    icon: "plano",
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
    case "plano":
      return <Crown className={className} strokeWidth={ICON_STROKE} aria-hidden="true" />;
  }
}

export function GestaoTabs() {
  const pathname = usePathname();
  const { total: totalPendentes } = usePendentesNotificacao();
  const { voltarOverride } = useGestaoVoltarOverride();

  if (pathname === "/gestao") return null;

  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      {voltarOverride ? (
        <button
          type="button"
          onClick={voltarOverride.onVoltar}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#e2e8f0] bg-white px-3.5 py-2 text-xs font-bold text-[#1a1a2e] shadow-xs transition hover:border-[#cbd5e1] active:scale-[0.98]"
        >
          <ChevronLeft
            size={ICON_SIZE.sm}
            strokeWidth={ICON_STROKE}
            className="text-[#0066e6]"
            aria-hidden="true"
          />
          <span>{voltarOverride.label}</span>
        </button>
      ) : (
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
      )}
    </div>
  );
}

export function GestaoVoltarRodape() {
  const pathname = usePathname();
  const { voltarOverride } = useGestaoVoltarOverride();
  const temRolagem = useTemRolagem(
    pathname !== "/gestao",
    `${pathname}:${voltarOverride?.label ?? ""}`,
  );

  if (pathname === "/gestao" || !temRolagem) return null;

  const classeBotao =
    "flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-[#e2e8f0] bg-white px-4 py-3 text-sm font-bold text-[#1a1a2e] shadow-xs transition hover:border-[#cbd5e1] active:scale-[0.98] md:inline-flex md:w-auto md:px-5 md:py-2.5 md:text-xs";

  return (
    <div className="mt-6">
      {voltarOverride ? (
        <button
          type="button"
          onClick={voltarOverride.onVoltar}
          className={classeBotao}
        >
          <ChevronLeft
            size={ICON_SIZE.sm}
            strokeWidth={ICON_STROKE}
            className="text-[#0066e6]"
            aria-hidden="true"
          />
          <span>{voltarOverride.label}</span>
        </button>
      ) : (
        <Link href="/gestao" className={classeBotao}>
          <ChevronLeft
            size={ICON_SIZE.sm}
            strokeWidth={ICON_STROKE}
            className="text-[#0066e6]"
            aria-hidden="true"
          />
          <span>Voltar para Gestão</span>
        </Link>
      )}
    </div>
  );
}
