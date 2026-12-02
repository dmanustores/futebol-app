"use client";

import { useEffect, useState } from "react";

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

  if (!comunicado) return null;

  async function confirmarEAtualizar(recarregar: boolean) {
    if (!comunicado) return;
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
    if (recarregar) {
      window.location.reload();
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Novidade no aplicativo"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 backdrop-blur-[1px] sm:items-center"
    >
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-2xl">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-emerald-800">
            Novidade no app
          </span>
          {comunicado.versao && (
            <span className="text-xs font-medium text-zinc-400">
              {comunicado.versao}
            </span>
          )}
        </div>

        <div>
          <h2 className="text-lg font-bold text-[#021849]">
            {comunicado.titulo}
          </h2>
          <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-[#5a6270]">
            {comunicado.mensagem}
          </p>
        </div>

        <div className="flex flex-col gap-2 pt-1 sm:flex-row-reverse">
          <button
            type="button"
            disabled={fechando}
            onClick={() => confirmarEAtualizar(true)}
            className="flex-1 rounded-xl bg-[#007a38] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#00612d] disabled:opacity-60"
          >
            {fechando ? "Atualizando..." : "Atualizar e ver novidade"}
          </button>
          <button
            type="button"
            disabled={fechando}
            onClick={() => confirmarEAtualizar(false)}
            className="rounded-xl border border-[#cbd5e1] px-4 py-2.5 text-sm font-medium text-[#5a6270] hover:bg-[#f8fafc] disabled:opacity-60"
          >
            Agora não
          </button>
        </div>
      </div>
    </div>
  );
}
