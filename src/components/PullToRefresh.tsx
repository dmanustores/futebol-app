"use client";

import { useEffect, useRef, useState } from "react";

const LIMITE_DISPARO_PX = 72;
const MAX_PUXADA_PX = 110;

export function PullToRefresh() {
  const [distancia, setDistancia] = useState(0);
  const [atualizando, setAtualizando] = useState(false);

  const inicioYRef = useRef<number | null>(null);
  const ativoRef = useRef(false);
  const distanciaRef = useRef(0);
  const atualizandoRef = useRef(false);

  useEffect(() => {
    function podeIniciar(target: EventTarget | null): boolean {
      if (atualizandoRef.current) return false;
      if (window.scrollY > 2) return false;
      if (target instanceof Element) {
        // Não interfere em modais, mapas ou selects/inputs
        if (
          target.closest(
            '[role="dialog"], .leaflet-container, input, textarea, select',
          )
        ) {
          return false;
        }
      }
      return true;
    }

    function onTouchStart(e: TouchEvent) {
      if (e.touches.length !== 1) return;
      if (!podeIniciar(e.target)) {
        ativoRef.current = false;
        inicioYRef.current = null;
        return;
      }
      inicioYRef.current = e.touches[0].clientY;
      ativoRef.current = true;
      distanciaRef.current = 0;
    }

    function onTouchMove(e: TouchEvent) {
      if (!ativoRef.current || inicioYRef.current === null || atualizandoRef.current) {
        return;
      }
      if (window.scrollY > 2) {
        ativoRef.current = false;
        distanciaRef.current = 0;
        setDistancia(0);
        return;
      }

      const delta = e.touches[0].clientY - inicioYRef.current;
      if (delta <= 0) {
        if (distanciaRef.current !== 0) {
          distanciaRef.current = 0;
          setDistancia(0);
        }
        return;
      }

      // Resistência elástica suave para parecer nativo
      const puxada = Math.min(MAX_PUXADA_PX, Math.round(delta * 0.5));
      distanciaRef.current = puxada;
      setDistancia(puxada);

      if (puxada > 8 && e.cancelable) {
        e.preventDefault();
      }
    }

    function onTouchEnd() {
      if (!ativoRef.current) return;
      ativoRef.current = false;
      inicioYRef.current = null;

      if (distanciaRef.current >= LIMITE_DISPARO_PX && !atualizandoRef.current) {
        atualizandoRef.current = true;
        setAtualizando(true);
        setDistancia(56);
        window.location.reload();
      } else {
        distanciaRef.current = 0;
        setDistancia(0);
      }
    }

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });

    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
    };
  }, []);

  const visivel = distancia > 6 || atualizando;
  if (!visivel) return null;

  const pronto = distancia >= LIMITE_DISPARO_PX;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[calc(3.8rem+env(safe-area-inset-top))] z-30 flex justify-center lg:hidden"
      style={{
        transform: `translateY(${Math.min(distancia * 0.45, 42)}px)`,
        transition: atualizando ? "transform 180ms ease-out" : "none",
      }}
    >
      <div className="flex items-center gap-2 rounded-full border border-[#bfdbfe] bg-white px-3.5 py-1.5 text-xs font-bold text-[#021849] shadow-lg">
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full border-2 border-[#0066e6] border-t-transparent ${
            atualizando ? "animate-spin" : ""
          }`}
          style={
            atualizando
              ? undefined
              : { transform: `rotate(${Math.min(distancia * 4, 360)}deg)` }
          }
        />
        <span>
          {atualizando
            ? "Atualizando..."
            : pronto
              ? "Solte para atualizar"
              : "Puxe para atualizar"}
        </span>
      </div>
    </div>
  );
}
