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
  const [toastTipo, setToastTipo] = useState<"sucesso" | "erro">("sucesso");
  const fecharToast = useCallback(() => setToastMsg(null), []);

  async function aceitar() {
    setSalvando(true);
    try {
      const res = await fetch("/api/me/aceitar-termo", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível registrar seu aceite.");
        return;
      }
      setAceitouEm(json.aceitou_termo_em);
      setToastTipo("sucesso");
      setToastMsg("Consentimento registrado!");
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão ao registrar aceite.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
      <Toast mensagem={toastMsg} tipo={toastTipo} onFechar={fecharToast} />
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
          className="tap-target text-xs font-bold text-[#0066e6] hover:underline"
        >
          Ler Termo de Consentimento →
        </Link>
        {aceitouEm ? (
          <span className="rounded-full bg-[#e8f4ff] px-3 py-1 text-xs font-bold text-[#0066e6]">
            ✓ Termo aceito
          </span>
        ) : (
          <button
            type="button"
            disabled={salvando}
            onClick={aceitar}
            className="inline-flex min-h-11 items-center rounded-xl bg-[#0066e6] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#0052bd] disabled:opacity-60"
          >
            {salvando ? "Salvando..." : "Aceitar termo"}
          </button>
        )}
      </div>
    </section>
  );
}
