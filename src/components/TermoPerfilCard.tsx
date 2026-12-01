"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { Toast } from "@/src/components/Toast";

export function TermoPerfilCard({
  aceitouEmInicial,
}: {
  aceitouEmInicial: string | null;
}) {
  const [aceitouEm, setAceitouEm] = useState(aceitouEmInicial);
  const [salvando, setSalvando] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const fecharToast = useCallback(() => setToastMsg(null), []);

  async function aceitar() {
    setSalvando(true);
    try {
      const res = await fetch("/api/me/aceitar-termo", { method: "POST" });
      const json = await res.json();
      if (res.ok) {
        setAceitouEm(json.aceitou_termo_em);
        setToastMsg("Consentimento registrado!");
      }
    } finally {
      setSalvando(false);
    }
  }

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
      <Toast mensagem={toastMsg} tipo="sucesso" onFechar={fecharToast} />
      <h2 className="text-base font-semibold text-zinc-900">
        Privacidade e LGPD
      </h2>
      <p className="mt-1 text-xs text-zinc-500">
        Consulte nossa política curta de uso de dados, retenção de 90 dias e
        direito de exclusão.
      </p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/termos"
          className="text-xs font-semibold text-emerald-700 hover:underline"
        >
          Ler Termo de Consentimento →
        </Link>
        {aceitouEm ? (
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800">
            Termo aceito
          </span>
        ) : (
          <button
            type="button"
            disabled={salvando}
            onClick={aceitar}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {salvando ? "Salvando..." : "Aceitar termo"}
          </button>
        )}
      </div>
    </section>
  );
}
