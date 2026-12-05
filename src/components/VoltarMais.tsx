"use client";

import { useEffect, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";

/**
 * Detecta se a página atual possui rolagem vertical suficiente para justificar
 * exibir um botão "Voltar" também no rodapé.
 */
export function useTemRolagem(ativo: boolean = true, chave?: string) {
  const [temRolagem, setTemRolagem] = useState(false);

  useEffect(() => {
    if (!ativo) return;

    function verificarRolagem() {
      const alturaConteudo = document.documentElement.scrollHeight;
      const alturaVisivel = window.innerHeight;
      setTemRolagem(alturaConteudo > alturaVisivel + 120);
    }

    const observer = new ResizeObserver(verificarRolagem);
    observer.observe(document.body);
    window.addEventListener("resize", verificarRolagem);
    const timer = window.setTimeout(verificarRolagem, 150);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", verificarRolagem);
      window.clearTimeout(timer);
    };
  }, [ativo, chave]);

  return ativo ? temRolagem : false;
}

export function abrirMenuMais() {
  window.dispatchEvent(new CustomEvent("app:abrir-mais"));
}

export function VoltarMaisTopo() {
  return (
    <div className="mb-4 lg:hidden">
      <button
        type="button"
        onClick={abrirMenuMais}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#e2e8f0] bg-white px-3.5 py-2 text-xs font-bold text-[#1a1a2e] shadow-xs transition hover:border-[#cbd5e1] active:scale-[0.98]"
      >
        <ChevronLeft
          size={ICON_SIZE.sm}
          strokeWidth={ICON_STROKE}
          className="text-[#0066e6]"
          aria-hidden="true"
        />
        <span>Voltar para Mais</span>
      </button>
    </div>
  );
}

export function VoltarMaisRodape() {
  const temRolagem = useTemRolagem(true);

  if (!temRolagem) return null;

  return (
    <div className="mt-6 lg:hidden">
      <button
        type="button"
        onClick={abrirMenuMais}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-[#e2e8f0] bg-white px-4 py-3 text-sm font-bold text-[#1a1a2e] shadow-xs transition hover:border-[#cbd5e1] active:scale-[0.98] md:inline-flex md:w-auto md:px-5 md:py-2.5 md:text-xs"
      >
        <ChevronLeft
          size={ICON_SIZE.sm}
          strokeWidth={ICON_STROKE}
          className="text-[#0066e6]"
          aria-hidden="true"
        />
        <span>Voltar para Mais</span>
      </button>
    </div>
  );
}
