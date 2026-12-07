"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/src/components/ConfirmDialog";
import { Toast } from "@/src/components/Toast";

export function TermoPerfilCard({
  aceitouEmInicial,
  isSuperadmin = false,
}: {
  aceitouEmInicial: string | null;
  isSuperadmin?: boolean;
}) {
  const router = useRouter();
  const [aceitouEm, setAceitouEm] = useState(aceitouEmInicial);
  const [salvando, setSalvando] = useState(false);
  const [dialogoExclusao, setDialogoExclusao] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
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

  async function excluirConta() {
    setExcluindo(true);
    try {
      const res = await fetch("/api/me/excluir-conta", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível excluir sua conta.");
        setDialogoExclusao(false);
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão ao excluir conta.");
      setDialogoExclusao(false);
    } finally {
      setExcluindo(false);
    }
  }

  return (
    <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 dark:border-[#1e3a6e] dark:bg-[#0d1e3d]">
      <Toast mensagem={toastMsg} tipo={toastTipo} onFechar={fecharToast} />
      <h2 className="text-base font-bold tracking-tight text-[#1a1a2e] dark:text-[#f1f5f9]">
        Privacidade e LGPD
      </h2>
      <p className="mt-1 text-xs text-[#5a6270] dark:text-[#9fb3d1]">
        Consulte nossa política curta de uso de dados, retenção e direito de
        exclusão.
      </p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/termos"
          className="tap-target text-xs font-bold text-[#0066e6] hover:underline dark:text-[#38c6ff]"
        >
          Ler Termo de Consentimento →
        </Link>
        {aceitouEm ? (
          <span className="rounded-full bg-[#e8f4ff] px-3 py-1 text-xs font-bold text-[#0066e6] dark:bg-[#0066e6]/20 dark:text-[#38c6ff]">
            ✓ Termo aceito
          </span>
        ) : (
          <button
            type="button"
            disabled={salvando}
            onClick={aceitar}
            className="inline-flex min-h-11 items-center rounded-xl bg-[#0066e6] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#0052bd] disabled:opacity-60"
          >
            {salvando ? "Salvando..." : "Aceitar termo"}
          </button>
        )}
      </div>

      {!isSuperadmin && (
        <div className="mt-4 border-t border-[#e2e8f0] pt-4 dark:border-[#1e3a6e]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
                Excluir minha conta
              </p>
              <p className="text-[11px] text-[#5a6270] dark:text-[#9fb3d1]">
                Anonimiza seu nome, telefone e e-mail imediatamente e encerra sua
                sessão.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDialogoExclusao(true)}
              className="inline-flex min-h-11 items-center rounded-xl border border-red-300 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 transition-colors hover:bg-red-100 dark:border-red-400/50 dark:bg-red-500/20 dark:text-red-200 dark:hover:bg-red-500/30"
            >
              Excluir minha conta
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        aberto={dialogoExclusao}
        titulo="Excluir sua conta permanentemente?"
        descricao="Seu nome, telefone e e-mail serão anonimizados e suas sessões revogadas na hora. Registros financeiros permanecem pelo prazo legal e estatísticas ficam sem nome."
        labelConfirmar="Sim, excluir minha conta"
        labelCancelar="Cancelar"
        variante="destrutivo"
        processando={excluindo}
        onCancelar={() => setDialogoExclusao(false)}
        onConfirmar={excluirConta}
      />
    </section>
  );
}
