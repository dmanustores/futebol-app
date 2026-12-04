"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import { useDialogA11y } from "@/src/components/useDialogA11y";

interface ComunicadoPendente {
  id: string;
  titulo: string;
  mensagem: string;
  versao: string | null;
}

/**
 * Exibe um modal discreto (sem layout shift) apenas quando o Superadmin
 * publica uma novidade grande e o usuário ainda não a visualizou.
 */
export function NovidadeModalClient() {
  const [comunicado, setComunicado] = useState<ComunicadoPendente | null>(null);
  const [fechando, setFechando] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);
  const cancelarRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let ativo = true;
    fetch("/api/me/comunicado-pendente")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!ativo || !data?.comunicado) return;
        setComunicado(data.comunicado);
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, []);

  const confirmarEAtualizar = useCallback(
    async (recarregar: boolean) => {
      if (!comunicado || fechando) return;
      setFechando(true);
      try {
        await fetch("/api/me/comunicado-pendente", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ comunicadoId: comunicado.id }),
        });
      } catch {
        // Mesmo em falha de rede, libera a tela para o usuário
      }
      setComunicado(null);
      setFechando(false);
      if (recarregar) {
        window.location.reload();
      }
    },
    [comunicado, fechando],
  );

  useDialogA11y({
    aberto: Boolean(comunicado),
    onFechar: () => void confirmarEAtualizar(false),
    containerRef: modalRef,
    initialFocusRef: cancelarRef,
    bloquearFechar: fechando,
  });

  if (!comunicado) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Novidade no aplicativo"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#021849]/60 p-4 backdrop-blur-[2px] sm:items-center"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="w-full max-w-md space-y-4 rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-2xl dark:border-[#1e3a6e] dark:bg-[#0d1e3d]"
      >
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e8f4ff] px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-[#0066e6] dark:bg-[#0066e6]/25 dark:text-[#7cc4ff]">
            <Sparkles size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} />
            Novidade no app
          </span>
          {comunicado.versao && (
            <span className="text-xs font-semibold text-[#475569] dark:text-[#9fb3d1]">
              {comunicado.versao}
            </span>
          )}
        </div>

        <div>
          <h2 className="text-lg font-bold text-[#021849]">
            {comunicado.titulo}
          </h2>
          <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-[#475569]">
            {comunicado.mensagem}
          </p>
        </div>

        <div className="flex flex-col gap-2 pt-1 sm:flex-row-reverse">
          <button
            type="button"
            disabled={fechando}
            onClick={() => void confirmarEAtualizar(true)}
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-[#0066e6] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0052bd] disabled:opacity-60"
          >
            {fechando ? "Atualizando..." : "Atualizar e ver novidade"}
          </button>
          <button
            ref={cancelarRef}
            type="button"
            disabled={fechando}
            onClick={() => void confirmarEAtualizar(false)}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#cbd5e1] px-4 py-2.5 text-sm font-medium text-[#1a1a2e] transition hover:bg-[#f8fafc] disabled:opacity-60"
          >
            Agora não
          </button>
        </div>
      </div>
    </div>
  );
}
