"use client";

import { AlertTriangle, Banknote, CheckCircle2, Clock3, XCircle } from "lucide-react";
import { ICON_STROKE } from "@/src/components/uiTokens";

export type StatusPagamentoVisual =
  | "pago"
  | "local"
  | "pendente"
  | "contestado"
  | "nao_pago";

interface ConfigBadge {
  texto: string;
  classe: string;
}

const CONFIG_BADGES: Record<StatusPagamentoVisual, ConfigBadge> = {
  pago: {
    texto: "Pago (Pix)",
    classe: "bg-emerald-100 text-emerald-800",
  },
  local: {
    texto: "No local",
    classe: "bg-blue-100 text-blue-800",
  },
  pendente: {
    texto: "Pix pendente",
    classe: "bg-amber-100 text-amber-800",
  },
  contestado: {
    texto: "Contestado",
    classe: "bg-red-100 text-red-700",
  },
  nao_pago: {
    texto: "Não pago",
    classe: "bg-red-100 text-red-700",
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
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${cfg.classe} ${className}`.trim()}
    >
      <IconeStatusPagamento status={status} />
      <span>{textoCustom ?? cfg.texto}</span>
    </span>
  );
}

export { IconeStatusPagamento };
