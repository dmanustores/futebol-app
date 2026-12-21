"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, CreditCard, Link2Off, ExternalLink } from "lucide-react";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";

interface ContaMpInfo {
  mp_user_id: string;
  mp_email: string | null;
  mp_nickname: string | null;
  conectado_em: string;
}

interface MercadoPagoConfigCardProps {
  grupoId: string;
  disabled?: boolean;
  mpPixAtivo: boolean;
  mpCartaoAtivo: boolean;
  mpTaxaModo: "absorver" | "repassar";
  onChangeMpPixAtivo: (ativo: boolean) => void;
  onChangeMpCartaoAtivo: (ativo: boolean) => void;
  onChangeMpTaxaModo: (modo: "absorver" | "repassar") => void;
  onFeedback?: (msg: { tipo: "ok" | "erro"; texto: string }) => void;
}

export function MercadoPagoConfigCard({
  grupoId,
  disabled,
  mpPixAtivo,
  mpCartaoAtivo,
  mpTaxaModo,
  onChangeMpPixAtivo,
  onChangeMpCartaoAtivo,
  onChangeMpTaxaModo,
  onFeedback,
}: MercadoPagoConfigCardProps) {
  const [carregando, setCarregando] = useState(true);
  const [servidorConfigurado, setServidorConfigurado] = useState(false);
  const [conectado, setConectado] = useState(false);
  const [conta, setConta] = useState<ContaMpInfo | null>(null);
  const [processando, setProcessando] = useState(false);

  useEffect(() => {
    let ativo = true;
    fetch(`/api/grupos/${grupoId}/mercadopago`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!ativo || !res.ok) return;
        setServidorConfigurado(Boolean(data.servidorConfigurado));
        setConectado(Boolean(data.conectado));
        setConta(data.conta ?? null);
      })
      .catch(() => {})
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [grupoId]);

  async function conectar() {
    if (processando || disabled) return;
    setProcessando(true);
    try {
      const res = await fetch(`/api/grupos/${grupoId}/mercadopago/conectar`);
      const data = await res.json();
      if (!res.ok || !data.url) {
        onFeedback?.({
          tipo: "erro",
          texto: data.erro || "Não foi possível iniciar a conexão com o Mercado Pago.",
        });
        setProcessando(false);
        return;
      }
      window.location.assign(data.url);
    } catch {
      onFeedback?.({ tipo: "erro", texto: "Erro de conexão ao iniciar OAuth." });
      setProcessando(false);
    }
  }

  async function desconectar() {
    if (processando || disabled) return;
    setProcessando(true);
    try {
      const res = await fetch(`/api/grupos/${grupoId}/mercadopago`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        onFeedback?.({
          tipo: "erro",
          texto: data.erro || "Não foi possível desconectar o Mercado Pago.",
        });
        return;
      }
      setConectado(false);
      setConta(null);
      onChangeMpPixAtivo(false);
      onChangeMpCartaoAtivo(false);
      onFeedback?.({
        tipo: "ok",
        texto: "Conta Mercado Pago desconectada deste grupo.",
      });
    } catch {
      onFeedback?.({ tipo: "erro", texto: "Erro de conexão." });
    } finally {
      setProcessando(false);
    }
  }

  return (
    <div className="space-y-2.5 border-t border-[#e2e8f0] pt-3.5 dark:border-[#1c3259]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
            <CreditCard size={15} strokeWidth={ICON_STROKE} />
          </span>
          <span className="text-xs font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
            Baixa automática (Mercado Pago)
          </span>
        </div>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
            conectado
              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
              : "bg-slate-100 text-[#5a6270] dark:bg-[#0b1e42] dark:text-[#9fb3d1]"
          }`}
        >
          {conectado ? "Conectado" : "Opcional"}
        </span>
      </div>

      {carregando ? (
        <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3 text-xs text-[#5a6270] dark:border-[#1e3a6e] dark:bg-[#0b1e42] dark:text-[#9fb3d1]">
          Verificando conexão com Mercado Pago...
        </div>
      ) : conectado && conta ? (
        <>
          <div className="divide-y divide-[#e2e8f0] overflow-hidden rounded-xl border border-[#e2e8f0] bg-[#f8fafc] dark:divide-[#1e3a6e] dark:border-[#1e3a6e] dark:bg-[#0b1e42]">
            <label
              className={`flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 transition ${
                mpPixAtivo
                  ? "bg-[#e8f4ff]/70 dark:bg-[#0d224a]"
                  : "hover:bg-white/60 dark:hover:bg-[#0f2550]/60"
              } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={mpPixAtivo}
                  disabled={disabled}
                  onChange={(e) => onChangeMpPixAtivo(e.target.checked)}
                  className="h-4 w-4 shrink-0 accent-[#0066e6]"
                />
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
                    Pix automático
                  </span>
                  <span className="block text-[11px] text-[#5a6270] dark:text-[#9fb3d1]">
                    Confirma na hora sem comprovante
                  </span>
                </span>
              </span>
              <span className="shrink-0 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                ~0,99%
              </span>
            </label>

            <label
              className={`flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 transition ${
                mpCartaoAtivo
                  ? "bg-[#e8f4ff]/70 dark:bg-[#0d224a]"
                  : "hover:bg-white/60 dark:hover:bg-[#0f2550]/60"
              } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={mpCartaoAtivo}
                  disabled={disabled}
                  onChange={(e) => onChangeMpCartaoAtivo(e.target.checked)}
                  className="h-4 w-4 shrink-0 accent-[#0066e6]"
                />
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
                    Cartão online
                  </span>
                  <span className="block text-[11px] text-[#5a6270] dark:text-[#9fb3d1]">
                    Conforme prazo da conta MP
                  </span>
                </span>
              </span>
              <span className="shrink-0 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                ~3,98% a 4,98%
              </span>
            </label>
          </div>

          {(mpPixAtivo || mpCartaoAtivo) && (
            <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3 text-xs dark:border-[#1e3a6e] dark:bg-[#0b1e42]">
              <span className="mb-1.5 block font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
                Quem paga a taxa do Mercado Pago?
              </span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onChangeMpTaxaModo("absorver")}
                  className={`rounded-xl border px-3 py-2 text-left transition ${
                    mpTaxaModo === "absorver"
                      ? "border-[#0066e6] bg-[#e8f4ff] font-bold text-[#0052bd] dark:border-[#38c6ff] dark:bg-[#0d224a] dark:text-[#38c6ff]"
                      : "border-[#cbd5e1] bg-white text-[#5a6270] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#9fb3d1]"
                  }`}
                >
                  Grupo absorve a taxa
                  <span className="mt-0.5 block text-[11px] font-normal">
                    Jogador paga o valor exato; caixa recebe o líquido.
                  </span>
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onChangeMpTaxaModo("repassar")}
                  className={`rounded-xl border px-3 py-2 text-left transition ${
                    mpTaxaModo === "repassar"
                      ? "border-[#0066e6] bg-[#e8f4ff] font-bold text-[#0052bd] dark:border-[#38c6ff] dark:bg-[#0d224a] dark:text-[#38c6ff]"
                      : "border-[#cbd5e1] bg-white text-[#5a6270] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#9fb3d1]"
                  }`}
                >
                  Repassar taxa ao jogador
                  <span className="mt-0.5 block text-[11px] font-normal">
                    Acréscimo exibido ao jogador antes do pagamento.
                  </span>
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2.5 text-xs dark:border-[#1e3a6e] dark:bg-[#0b1e42]">
            <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 size={15} />
              <div>
                <p className="font-bold">
                  {conta.mp_nickname || conta.mp_email || `Conta ID ${conta.mp_user_id}`}
                </p>
                {conta.mp_email && (
                  <p className="text-[11px] opacity-80">{conta.mp_email}</p>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={processando || disabled}
              onClick={desconectar}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-700 hover:bg-red-100 disabled:opacity-50 dark:border-red-800/60 dark:bg-red-950/40 dark:text-red-300"
            >
              <Link2Off size={13} />
              Desconectar
            </button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3 text-xs dark:border-[#1e3a6e] dark:bg-[#0b1e42]">
          <div className="min-w-0 space-y-0.5">
            <p className="text-[#1a1a2e] dark:text-[#f1f5f9]">
              {servidorConfigurado
                ? "Confirma Pix na hora sem envio de comprovante."
                : "Aguardando configuração de MP_CLIENT_ID / MP_CLIENT_SECRET no servidor."}
            </p>
            <p className="text-[11px] text-[#5a6270] dark:text-[#9fb3d1]">
              Taxas MP: Pix ~0,99% · Cartão ~3,98% a 4,98%
            </p>
          </div>
          <button
            type="button"
            disabled={!servidorConfigurado || processando || disabled}
            onClick={conectar}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-[#009ee3] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#0086c3] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ExternalLink size={14} />
            {processando ? "Redirecionando..." : "Conectar Mercado Pago"}
          </button>
        </div>
      )}
    </div>
  );
}
