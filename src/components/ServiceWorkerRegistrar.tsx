"use client";

import { useEffect } from "react";

/**
 * Registra o Service Worker (`/sw.js`) globalmente para garantir
 * o funcionamento da tela offline (`public/offline.html`) em todos os aparelhos,
 * mesmo quando o usuário ainda não ativou notificações Push.
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    const registrar = () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Falha silenciosa em ambientes sem suporte ou bloqueio de privacidade
      });
    };

    if (document.readyState === "complete") {
      registrar();
      return;
    }

    window.addEventListener("load", registrar, { once: true });
    return () => {
      window.removeEventListener("load", registrar);
    };
  }, []);

  return null;
}
