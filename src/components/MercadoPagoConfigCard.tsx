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
    <section className="space-y-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 dark:border-[#1c3259] dark:bg-[#07152e]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
            <CreditCard size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} />
          </span>
          <div>
            <h3 className="text-sm font-extrabold text-[#1a1a2e] dark:text-[#f1f5f9]">
              Mercado Pago (Opcional · Baixa Automática)
            </h3>
            <p className="text-[11px] text-[#5a6270] dark:text-[#94a3b8]">
              Conecte a conta MP do grupo para confirmar Pix na hora sem comprovante.
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3 text-xs dark:border-[#1e3a6e] dark:bg-[#0b1e42]">
        {carregando ? (
          <p className="text-[#5a6270] dark:text-[#9fb3d1]">
            Verificando conexão com Mercado Pago...
          </p>
        ) : conectado && conta ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 size={16} />
              <div>
                <p className="font-bold">
                  Conectado: {conta.mp_nickname || conta.mp_email || `ID ${conta.mp_user_id}`}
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
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50 dark:border-red-800/60 dark:bg-red-950/40 dark:text-red-300"
            >
              <Link2Off size={14} />
              Desconectar
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <p className="text-[#5a6270] dark:text-[#9fb3d1]">
              {servidorConfigurado
                ? "Nenhuma conta Mercado Pago conectada neste grupo."
                : "Aguardando configuração de MP_CLIENT_ID / MP_CLIENT_SECRET no servidor para liberar o login."}
            </p>
            <button
              type="button"
              disabled={!servidorConfigurado || processando || disabled}
              onClick={conectar}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#009ee3] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#0086c3] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ExternalLink size={14} />
              {processando ? "Redirecionando..." : "Conectar Mercado Pago"}
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label
          className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition ${
            mpPixAtivo
              ? "border-[#0066e6] bg-[#e8f4ff]/60 dark:border-[#38c6ff] dark:bg-[#0d224a]"
              : "border-[#e2e8f0] bg-[#f8fafc] dark:border-[#1e3a6e] dark:bg-[#0b1e42]"
          } ${!conectado || disabled ? "cursor-not-allowed opacity-60" : ""}`}
        >
          <input
            type="checkbox"
            checked={mpPixAtivo}
            disabled={!conectado || disabled}
            onChange={(e) => onChangeMpPixAtivo(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[#cbd5e1] accent-[#0066e6]"
          />
          <div className="min-w-0">
            <span className="block text-xs font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
              Pix automático (Mercado Pago)
            </span>
            <span className="mt-0.5 block text-[11px] text-[#5a6270] dark:text-[#9fb3d1]">
              Taxa MP: ~0,99% por Pix confirmado na hora (tarifa vigente da conta MP).
            </span>
          </div>
        </label>

        <label
          className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition ${
            mpCartaoAtivo
              ? "border-[#0066e6] bg-[#e8f4ff]/60 dark:border-[#38c6ff] dark:bg-[#0d224a]"
              : "border-[#e2e8f0] bg-[#f8fafc] dark:border-[#1e3a6e] dark:bg-[#0b1e42]"
          } ${!conectado || disabled ? "cursor-not-allowed opacity-60" : ""}`}
        >
          <input
            type="checkbox"
            checked={mpCartaoAtivo}
            disabled={!conectado || disabled}
            onChange={(e) => onChangeMpCartaoAtivo(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[#cbd5e1] accent-[#0066e6]"
          />
          <div className="min-w-0">
            <span className="block text-xs font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
              Cartão online (Mercado Pago)
            </span>
            <span className="mt-0.5 block text-[11px] text-[#5a6270] dark:text-[#9fb3d1]">
              Taxa MP: ~3,98% a 4,98% conforme prazo da conta MP.
            </span>
          </div>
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
    </section>
  );
}
