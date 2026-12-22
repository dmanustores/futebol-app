"use client";

import { useEffect } from "react";

const ZONA_BORDA_PX = 18;
const SELETOR_INTERATIVO =
  'button, a, input, select, textarea, label, summary, [role="button"], [role="link"], [role="switch"], [role="menuitem"], .leaflet-container';

/**
 * Reduz voltas acidentais ao raspar o dedo na borda lateral da tela (iOS Safari / PWA),
 * sem interferir em cliques de botões/links, campos de formulário, mapas ou rolagem normal.
 */
export function BloqueioSwipeBorda() {
  useEffect(() => {
    function aoTocarBorda(e: TouchEvent) {
      if (e.touches.length !== 1) return;

      const toque = e.touches[0];
      const largura = window.innerWidth;
      const naBorda =
        toque.pageX <= ZONA_BORDA_PX || toque.pageX >= largura - ZONA_BORDA_PX;

      if (!naBorda) return;

      if (e.target instanceof Element && e.target.closest(SELETOR_INTERATIVO)) {
        return;
      }

      if (e.cancelable) {
        e.preventDefault();
      }
    }

    window.addEventListener("touchstart", aoTocarBorda, { passive: false });
    return () => {
      window.removeEventListener("touchstart", aoTocarBorda);
    };
  }, []);

  return null;
}
