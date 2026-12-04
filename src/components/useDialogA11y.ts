"use client";

import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE_SELECTOR = [
  'a[href]:not([tabindex="-1"])',
  'button:not(:disabled):not([tabindex="-1"])',
  'input:not(:disabled):not([type="hidden"]):not([tabindex="-1"])',
  'select:not(:disabled):not([tabindex="-1"])',
  'textarea:not(:disabled):not([tabindex="-1"])',
  '[tabindex]:not([tabindex="-1"])',
].join(",");

interface UseDialogA11yOptions {
  aberto: boolean;
  onFechar: () => void;
  containerRef: RefObject<HTMLElement | null>;
  initialFocusRef?: RefObject<HTMLElement | null>;
  bloquearFechar?: boolean;
}

/**
 * Gerencia teclado em modais e drawers:
 * - fecha com Escape (quando não bloqueado por envio)
 * - mantém Tab / Shift+Tab preso dentro do diálogo (focus trap)
 * - move foco inicial ao abrir e restaura foco anterior ao fechar
 */
export function useDialogA11y({
  aberto,
  onFechar,
  containerRef,
  initialFocusRef,
  bloquearFechar = false,
}: UseDialogA11yOptions) {
  const onFecharRef = useRef(onFechar);
  useEffect(() => {
    onFecharRef.current = onFechar;
  }, [onFechar]);

  useEffect(() => {
    if (!aberto) return;

    const elementoAnterior =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const rafId = window.requestAnimationFrame(() => {
      if (initialFocusRef?.current) {
        initialFocusRef.current.focus();
        return;
      }
      const container = containerRef.current;
      if (!container) return;
      const primeiro = container.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      if (primeiro) {
        primeiro.focus();
      } else {
        container.focus();
      }
    });

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (!bloquearFechar) {
          e.preventDefault();
          onFecharRef.current();
        }
        return;
      }

      if (e.key !== "Tab") return;
      const container = containerRef.current;
      if (!container) return;

      const focaveis = Array.from(
        container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);

      if (focaveis.length === 0) {
        e.preventDefault();
        return;
      }

      const primeiro = focaveis[0];
      const ultimo = focaveis[focaveis.length - 1];
      const ativo = document.activeElement;

      if (e.shiftKey) {
        if (ativo === primeiro || !container.contains(ativo)) {
          e.preventDefault();
          ultimo.focus();
        }
      } else if (ativo === ultimo || !container.contains(ativo)) {
        e.preventDefault();
        primeiro.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener("keydown", handleKeyDown);
      if (elementoAnterior && document.contains(elementoAnterior)) {
        elementoAnterior.focus();
      }
    };
  }, [aberto, bloquearFechar, containerRef, initialFocusRef]);
}
