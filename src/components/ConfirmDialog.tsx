"use client";

import { useRef, useState, type ReactNode } from "react";
import { AlertTriangle, HelpCircle, X } from "lucide-react";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import { useDialogA11y } from "@/src/components/useDialogA11y";

export interface ConfirmDialogProps {
  aberto: boolean;
  titulo: string;
  descricao: string;
  labelConfirmar?: string;
  labelCancelar?: string;
  variante?: "destrutivo" | "primario";
  processando?: boolean;
  comCampoMotivo?: boolean;
  labelCampoMotivo?: string;
  placeholderCampoMotivo?: string;
  motivoObrigatorio?: boolean;
  motivoInicial?: string;
  desabilitarConfirmar?: boolean;
  children?: ReactNode;
  onCancelar: () => void;
  onConfirmar: (motivo?: string) => void | Promise<void>;
}

/**
 * Modal padrão de confirmação/entrada de motivo para substituir window.confirm/prompt.
 * Fecha com Escape, prende foco (focus trap) e inicia foco no botão seguro (Cancelar).
 */
export function ConfirmDialog(props: ConfirmDialogProps) {
  if (!props.aberto) return null;
  return <ConfirmDialogConteudo {...props} />;
}

function ConfirmDialogConteudo({
  aberto,
  titulo,
  descricao,
  labelConfirmar = "Confirmar",
  labelCancelar = "Cancelar",
  variante = "destrutivo",
  processando = false,
  comCampoMotivo = false,
  labelCampoMotivo = "Motivo",
  placeholderCampoMotivo = "Descreva o motivo...",
  motivoObrigatorio = false,
  motivoInicial = "",
  desabilitarConfirmar = false,
  children,
  onCancelar,
  onConfirmar,
}: ConfirmDialogProps) {
  const [motivo, setMotivo] = useState(motivoInicial);
  const [erroMotivo, setErroMotivo] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const cancelarRef = useRef<HTMLButtonElement>(null);
  const inputMotivoRef = useRef<HTMLInputElement>(null);

  useDialogA11y({
    aberto,
    onFechar: onCancelar,
    containerRef,
    initialFocusRef: comCampoMotivo ? inputMotivoRef : cancelarRef,
    bloquearFechar: processando,
  });

  const isDestrutivo = variante === "destrutivo";

  async function handleConfirmar(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (processando) return;
    if (comCampoMotivo && motivoObrigatorio && !motivo.trim()) {
      setErroMotivo("Informe um motivo para continuar.");
      inputMotivoRef.current?.focus();
      return;
    }
    await onConfirmar(comCampoMotivo ? motivo.trim() : undefined);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-titulo"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#021849]/60 p-4 backdrop-blur-[2px] sm:items-center"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Fechar janela"
        disabled={processando}
        onClick={onCancelar}
        className="fixed inset-0 cursor-default"
      />
      <div
        ref={containerRef}
        tabIndex={-1}
        className="relative z-10 w-full max-w-md space-y-4 rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-2xl dark:border-[#1e3a6e] dark:bg-[#0d1e3d]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                isDestrutivo
                  ? "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-200"
                  : "bg-[#e8f4ff] text-[#0066e6] dark:bg-[#0066e6]/25 dark:text-[#7cc4ff]"
              }`}
            >
              {isDestrutivo ? (
                <AlertTriangle size={ICON_SIZE.md} strokeWidth={ICON_STROKE} />
              ) : (
                <HelpCircle size={ICON_SIZE.md} strokeWidth={ICON_STROKE} />
              )}
            </span>
            <div className="space-y-1">
              <h3
                id="confirm-dialog-titulo"
                className="text-lg font-extrabold leading-snug text-[#1a1a2e] dark:text-white"
              >
                {titulo}
              </h3>
              <p className="text-sm leading-relaxed text-[#475569] dark:text-[#cbd5e1]">
                {descricao}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Fechar confirmação"
            disabled={processando}
            onClick={onCancelar}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#475569] transition hover:bg-[#f1f5f9] hover:text-[#1a1a2e] dark:text-[#cbd5e1] dark:hover:bg-[#18366b]"
          >
            <X size={ICON_SIZE.md} strokeWidth={ICON_STROKE} />
          </button>
        </div>

        {comCampoMotivo ? (
          <form onSubmit={handleConfirmar} className="space-y-3">
            <div>
              <label
                htmlFor="confirm-dialog-motivo"
                className="mb-1.5 block text-sm font-semibold text-[#1a1a2e] dark:text-white"
              >
                {labelCampoMotivo}
              </label>
              <input
                ref={inputMotivoRef}
                id="confirm-dialog-motivo"
                type="text"
                value={motivo}
                onChange={(e) => {
                  setMotivo(e.target.value);
                  if (erroMotivo) setErroMotivo(null);
                }}
                placeholder={placeholderCampoMotivo}
                disabled={processando}
                className="h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-base text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:bg-white sm:text-sm"
              />
              {erroMotivo && (
                <p className="mt-1.5 text-sm font-medium text-red-700 dark:text-red-300">
                  {erroMotivo}
                </p>
              )}
            </div>

            {children}

            <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-end">
              <button
                ref={cancelarRef}
                type="button"
                disabled={processando}
                onClick={onCancelar}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#cbd5e1] bg-white px-4 py-2.5 text-sm font-semibold text-[#1a1a2e] transition hover:bg-[#f1f5f9] disabled:opacity-55 dark:border-[#274884] dark:bg-[#08183a] dark:text-[#f1f5f9] dark:hover:bg-[#18366b]"
              >
                {labelCancelar}
              </button>
              <button
                type="submit"
                disabled={processando || desabilitarConfirmar}
                className={`inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-sm transition disabled:opacity-55 ${
                  isDestrutivo
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-[#0066e6] hover:bg-[#0052bd]"
                }`}
              >
                {processando ? "Processando..." : labelConfirmar}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-3">
            {children}
            <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-end">
              <button
                ref={cancelarRef}
                type="button"
                disabled={processando}
                onClick={onCancelar}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#cbd5e1] bg-white px-4 py-2.5 text-sm font-semibold text-[#1a1a2e] transition hover:bg-[#f1f5f9] disabled:opacity-55 dark:border-[#274884] dark:bg-[#08183a] dark:text-[#f1f5f9] dark:hover:bg-[#18366b]"
              >
                {labelCancelar}
              </button>
              <button
                type="button"
                disabled={processando || desabilitarConfirmar}
                onClick={() => void handleConfirmar()}
                className={`inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-sm transition disabled:opacity-55 ${
                  isDestrutivo
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-[#0066e6] hover:bg-[#0052bd]"
                }`}
              >
                {processando ? "Processando..." : labelConfirmar}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
