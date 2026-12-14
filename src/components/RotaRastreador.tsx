"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const STORAGE_ROTAS_KEY = "peneira_fc_rotas_recentes_v1";
const MAX_ROTAS_RECENTES = 5;

export function lerRotasRecentes(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const bruto = window.sessionStorage.getItem(STORAGE_ROTAS_KEY);
    if (!bruto) return [];
    const parsed: unknown = JSON.parse(bruto);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === "string" && item.startsWith("/"))
      .slice(0, MAX_ROTAS_RECENTES);
  } catch {
    return [];
  }
}

export function RotaRastreador() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname || !pathname.startsWith("/")) return;
    try {
      const atuais = lerRotasRecentes().filter((r) => r !== pathname);
      const atualizadas = [pathname, ...atuais].slice(0, MAX_ROTAS_RECENTES);
      window.sessionStorage.setItem(
        STORAGE_ROTAS_KEY,
        JSON.stringify(atualizadas),
      );
    } catch {
      // ignora em modo privado ou storage bloqueado
    }

    if (window.location.hash) return;
    window.scrollTo(0, 0);
    const rafId = window.requestAnimationFrame(() => {
      window.scrollTo(0, 0);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [pathname]);

  return null;
}
