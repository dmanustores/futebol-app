"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import { TextoComLinks } from "@/src/components/TextoComLinks";
import { useDialogA11y } from "@/src/components/useDialogA11y";
import { obterComunicadosPendentesDeduplicado } from "@/src/lib/comunicados-cache";
import { formatarDataHoraFuso } from "@/src/domain/tempo";

interface ComunicadoPendente {
  id: string;
  titulo: string;
  mensagem: string;
  versao: string | null;
  criado_em?: string;
}

/**
 * Exibe um modal único agrupando as novidades recentes do sistema
 * que o usuário ainda não visualizou.
 */
export function NovidadeModalClient() {
  const [comunicados, setComunicados] = useState<ComunicadoPendente[]>([]);
  const [fechando, setFechando] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);
  const cancelarRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let ativo = true;
    obterComunicadosPendentesDeduplicado()
      .then((data) => {
        if (!ativo || !data) return;
        const lista: ComunicadoPendente[] = Array.isArray(data.comunicados)
          ? (data.comunicados as ComunicadoPendente[])
          : data.comunicado
            ? [data.comunicado as ComunicadoPendente]
            : [];
        setComunicados(lista);
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, []);

  const confirmarEAtualizar = useCallback(
    async (recarregar: boolean) => {
      if (comunicados.length === 0 || fechando) return;
      setFechando(true);
      try {
        await fetch("/api/me/comunicado-pendente", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            comunicadoIds: comunicados.map((c) => c.id),
          }),
        });
      } catch {
        // Mesmo em falha de rede, libera a tela para o usuário
      }
      setComunicados([]);
      setFechando(false);
      if (recarregar) {
        window.location.reload();
      }
    },
    [comunicados, fechando],
  );

  useDialogA11y({
    aberto: comunicados.length > 0,
    onFechar: () => void confirmarEAtualizar(false),
    containerRef: modalRef,
    initialFocusRef: cancelarRef,
    bloquearFechar: fechando,
  });

  if (comunicados.length === 0) return null;

  const varias = comunicados.length > 1;
  const unica = comunicados[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Novidades do sistema"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#021849]/60 p-4 backdrop-blur-[2px] sm:items-center"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="w-full max-w-md space-y-4 rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-2xl dark:border-[#1e3a6e] dark:bg-[#0d1e3d]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e8f4ff] px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-[#0066e6] dark:bg-[#0066e6]/25 dark:text-[#7cc4ff]">
            <Sparkles size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
            {varias ? "Novidades do sistema" : "Novidade no app"}
          </span>
          {varias && (
            <span className="text-xs font-semibold text-[#475569] dark:text-[#9fb3d1]">
              {comunicados.length} atualizações
            </span>
          )}
        </div>

        {varias ? (
          <ul className="max-h-[52vh] space-y-3 overflow-y-auto pr-1">
            {comunicados.map((item) => (
              <li
                key={item.id}
                className="space-y-1.5 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3.5 dark:border-[#1e3a6e] dark:bg-[#09162e]"
              >
                <h2 className="text-sm font-bold text-[#021849] dark:text-white">
                  {item.titulo}
                </h2>
                <p className="whitespace-pre-line text-xs leading-relaxed text-[#475569] dark:text-[#cbd5e1]">
                  <TextoComLinks texto={item.mensagem} />
                </p>
                {(item.versao || item.criado_em) && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {item.versao && (
                      <span className="rounded-full bg-[#e8f4ff] px-2 py-0.5 text-[11px] font-semibold text-[#0066e6] dark:bg-[#0066e6]/25 dark:text-[#7cc4ff]">
                        {item.versao}
                      </span>
                    )}
                    {item.criado_em && (
                      <span className="text-[11px] capitalize text-[#64748b] dark:text-[#94a3b8]">
                        {formatarDataHoraFuso(item.criado_em)}
                      </span>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-[#021849] dark:text-white">
              {unica.titulo}
            </h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-[#475569] dark:text-[#cbd5e1]">
              <TextoComLinks texto={unica.mensagem} />
            </p>
            {(unica.versao || unica.criado_em) && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {unica.versao && (
                  <span className="rounded-full bg-[#e8f4ff] px-2 py-0.5 text-[11px] font-semibold text-[#0066e6] dark:bg-[#0066e6]/25 dark:text-[#7cc4ff]">
                    {unica.versao}
                  </span>
                )}
                {unica.criado_em && (
                  <span className="text-[11px] capitalize text-[#64748b] dark:text-[#94a3b8]">
                    {formatarDataHoraFuso(unica.criado_em)}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2 pt-1 sm:flex-row-reverse">
          <button
            type="button"
            disabled={fechando}
            onClick={() => void confirmarEAtualizar(true)}
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-[#0066e6] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0052bd] disabled:opacity-60"
          >
            {fechando
              ? "Atualizando..."
              : varias
                ? "Atualizar e ver novidades"
                : "Atualizar e ver novidade"}
          </button>
          <button
            ref={cancelarRef}
            type="button"
            disabled={fechando}
            onClick={() => void confirmarEAtualizar(false)}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#cbd5e1] px-4 py-2.5 text-sm font-medium text-[#1a1a2e] transition hover:bg-[#f8fafc] disabled:opacity-60 dark:border-[#334155] dark:text-[#e2e8f0] dark:hover:bg-[#1e293b]"
          >
            Agora não
          </button>
        </div>
      </div>
    </div>
  );
}
