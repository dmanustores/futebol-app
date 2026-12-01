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
    <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
      <Toast mensagem={toastMsg} tipo="sucesso" onFechar={fecharToast} />
      <h2 className="text-base font-bold tracking-tight text-[#1a1a2e]">
        Privacidade e LGPD
      </h2>
      <p className="mt-1 text-xs text-[#5a6270]">
        Consulte nossa política curta de uso de dados, retenção de 90 dias e
        direito de exclusão.
      </p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/termos"
          className="text-xs font-bold text-[#007a38] hover:underline"
        >
          Ler Termo de Consentimento →
        </Link>
        {aceitouEm ? (
          <span className="rounded-full bg-[#e8f4ee] px-3 py-1 text-[11px] font-bold text-[#007a38]">
            ✓ Termo aceito
          </span>
        ) : (
          <button
            type="button"
            disabled={salvando}
            onClick={aceitar}
            className="rounded-xl bg-[#007a38] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#00602c] disabled:opacity-60"
          >
            {salvando ? "Salvando..." : "Aceitar termo"}
          </button>
        )}
      </div>
    </section>
  );
}
