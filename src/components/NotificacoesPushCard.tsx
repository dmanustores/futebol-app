"use client";

import { useCallback, useEffect, useState } from "react";
import { Toast } from "@/src/components/Toast";

function base64UrlParaUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + pad).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const arr = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i++) {
    arr[i] = raw.charCodeAt(i);
  }
  return arr;
}

export function NotificacoesPushCard() {
  const [isIosNaoInstalado, setIsIosNaoInstalado] = useState(false);
  const [suportaPush, setSuportaPush] = useState(false);
  const [configurado, setConfigurado] = useState(false);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [inscrito, setInscrito] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [processando, setProcessando] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTipo, setToastTipo] = useState<"sucesso" | "erro">("sucesso");
  const fecharToast = useCallback(() => setToastMsg(null), []);

  useEffect(() => {
    let ativo = true;
    const ua = window.navigator.userAgent || "";
    const ios = /iPad|iPhone|iPod/.test(ua);
    const standalone =
      window.matchMedia?.("(display-mode: standalone)")?.matches ||
      Boolean((window.navigator as { standalone?: boolean }).standalone);

    const suportado =
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window;

    fetch("/api/push/inscrever")
      .then((r) => r.json())
      .then((data) => {
        if (!ativo) return;
        setIsIosNaoInstalado(ios && !standalone);
        setSuportaPush(suportado);
        setConfigurado(Boolean(data.configurado));
        setPublicKey(data.publicKey ?? null);
        setInscrito(Boolean(data.inscrito));
      })
      .catch(() => {})
      .finally(() => {
        if (ativo) setCarregando(false);
      });

    return () => {
      ativo = false;
    };
  }, []);

  async function ativarPush() {
    if (!publicKey) return;
    setProcessando(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setToastTipo("erro");
        setToastMsg("Permissão de notificação negada no navegador.");
        return;
      }

      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: base64UrlParaUint8Array(publicKey),
      });

      const subJson = sub.toJSON();
      const res = await fetch("/api/push/inscrever", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: subJson.endpoint,
          keys: subJson.keys,
        }),
      });
      if (!res.ok) {
        throw new Error("Não foi possível salvar a inscrição push.");
      }

      setInscrito(true);
      setToastTipo("sucesso");
      setToastMsg("Notificações ativadas!");
    } catch (err) {
      setToastTipo("erro");
      setToastMsg(
        err instanceof Error ? err.message : "Falha ao ativar notificações.",
      );
    } finally {
      setProcessando(false);
    }
  }

  async function desativarPush() {
    setProcessando(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push/inscrever", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setInscrito(false);
      setToastTipo("sucesso");
      setToastMsg("Notificações desativadas.");
    } finally {
      setProcessando(false);
    }
  }

  if (carregando) return null;

  return (
    <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4">
      <Toast mensagem={toastMsg} tipo={toastTipo} onFechar={fecharToast} />

      {isIosNaoInstalado ? (
        <div className="space-y-1 text-xs text-[#5a6270]">
          <p className="font-bold text-[#1a1a2e]">
            Receba avisos no iPhone
          </p>
          <p>
            No iPhone (iOS 16.4+), para ativar notificações push, toque em{" "}
            <strong className="text-[#1a1a2e]">Compartilhar</strong> no Safari,
            escolha{" "}
            <strong className="text-[#1a1a2e]">
              Adicionar à Tela de Início
            </strong>{" "}
            e abra o app pelo ícone instalado.
          </p>
        </div>
      ) : !suportaPush ? (
        <p className="text-xs text-[#5a6270]">
          Este navegador não suporta notificações push.
        </p>
      ) : !configurado ? (
        <p className="text-xs text-[#5a6270]">
          Notificações push ainda não configuradas (chaves VAPID pendentes no
          servidor).
        </p>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[#1a1a2e]">
              Notificações no celular
            </p>
            <p className="text-xs text-[#5a6270]">
              {inscrito
                ? "Ativadas neste dispositivo."
                : "Receba avisos de lista aberta, promoção e times sorteados."}
            </p>
          </div>
          <button
            type="button"
            disabled={processando}
            onClick={inscrito ? desativarPush : ativarPush}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition disabled:opacity-60 ${
              inscrito
                ? "border border-[#e2e8f0] bg-white text-[#5a6270] hover:bg-[#f5f7fa]"
                : "bg-[#007a38] text-white shadow-sm hover:bg-[#00602c]"
            }`}
          >
            {processando
              ? "Aguarde..."
              : inscrito
                ? "Desativar"
                : "Ativar avisos"}
          </button>
        </div>
      )}
    </section>
  );
}
