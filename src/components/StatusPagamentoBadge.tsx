"use client";

import { AlertTriangle, Banknote, CheckCircle2, Clock3, XCircle } from "lucide-react";
import { ICON_STROKE } from "@/src/components/uiTokens";

export type StatusPagamentoVisual =
  | "pago"
  | "local"
  | "pendente"
  | "contestado"
  | "nao_pago"
  | "mensalista";

interface ConfigBadge {
  texto: string;
  classe: string;
}

const CONFIG_BADGES: Record<StatusPagamentoVisual, ConfigBadge> = {
  pago: {
    texto: "Pago (Pix)",
    classe: "border-emerald-200 bg-emerald-100 text-emerald-800",
  },
  local: {
    texto: "No local",
    classe: "border-blue-200 bg-blue-100 text-blue-800",
  },
  pendente: {
    texto: "Pix pendente",
    classe: "border-amber-200 bg-amber-100 text-amber-900",
  },
  contestado: {
    texto: "Contestado",
    classe: "border-red-200 bg-red-100 text-red-700",
  },
  nao_pago: {
    texto: "Não Pagou",
    classe: "border-red-200 bg-red-100 text-red-700",
  },
  mensalista: {
    texto: "Mensalista",
    classe: "border-emerald-200 bg-emerald-100 text-emerald-800 dark:border-emerald-700/60 dark:bg-emerald-950/60 dark:text-emerald-300",
  },
};

function IconeStatusPagamento({ status }: { status: StatusPagamentoVisual }) {
  const props = {
    size: 13,
    strokeWidth: ICON_STROKE,
    className: "shrink-0",
    "aria-hidden": true as const,
  };
  switch (status) {
    case "pago":
    case "mensalista":
      return <CheckCircle2 {...props} />;
    case "local":
      return <Banknote {...props} />;
    case "pendente":
      return <Clock3 {...props} />;
    case "contestado":
      return <AlertTriangle {...props} />;
    case "nao_pago":
      return <XCircle {...props} />;
  }
}

/**
 * Badge de status de pagamento sempre acompanhada de cor + ícone + texto (WCAG / PRD 6.1).
 */
export function StatusPagamentoBadge({
  status,
  textoCustom,
  className = "",
}: {
  status: StatusPagamentoVisual;
  textoCustom?: string;
  className?: string;
}) {
  const cfg = CONFIG_BADGES[status];
  return (
    <span
      className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${cfg.classe} ${className}`.trim()}
    >
      <IconeStatusPagamento status={status} />
      <span>{textoCustom ?? cfg.texto}</span>
    </span>
  );
}

export { IconeStatusPagamento };
