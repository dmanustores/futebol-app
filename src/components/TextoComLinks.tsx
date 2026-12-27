"use client";

import { Fragment, useState } from "react";
import { Check, Copy } from "lucide-react";
import { ICON_STROKE } from "@/src/components/uiTokens";

const REGEX_URL = /(https?:\/\/[^\s<>"']+)/gi;

function separarPontuacaoFinalUrl(bruto: string): {
  url: string;
  sufixo: string;
} {
  let url = bruto;
  let sufixo = "";
  while (url.length > 0 && /[.,;:!?)]$/.test(url)) {
    const ultimo = url.slice(-1);
    if (ultimo === ")" && (url.match(/\(/g)?.length ?? 0) >= (url.match(/\)/g)?.length ?? 0)) {
      break;
    }
    sufixo = ultimo + sufixo;
    url = url.slice(0, -1);
  }
  return { url, sufixo };
}

async function copiarTextoSeguro(texto: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    // Fallback abaixo
  }
  try {
    const area = document.createElement("textarea");
    area.value = texto;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

function BotaoCopiarUrl({ url }: { url: string }) {
  const [copiado, setCopiado] = useState(false);

  async function aoCopiar(e: React.MouseEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();
    const ok = await copiarTextoSeguro(url);
    if (!ok) return;
    setCopiado(true);
    window.setTimeout(() => setCopiado(false), 2000);
  }

  return (
    <button
      type="button"
      onClick={(e) => void aoCopiar(e)}
      title={copiado ? "Link copiado!" : "Copiar link"}
      aria-label={copiado ? "Link copiado" : `Copiar link ${url}`}
      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold transition ${
        copiado
          ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300"
          : "border-[#bfdbfe] bg-[#eef6ff] text-[#0066e6] hover:bg-[#dbeafe] dark:border-[#1e3a6e] dark:bg-[#0d2147] dark:text-[#7cc4ff]"
      }`}
    >
      {copiado ? (
        <Check size={11} strokeWidth={2.4} aria-hidden="true" />
      ) : (
        <Copy size={11} strokeWidth={ICON_STROKE} aria-hidden="true" />
      )}
      <span>{copiado ? "Copiado" : "Copiar"}</span>
    </button>
  );
}

function renderizarTrechoSemUrl(
  trecho: string,
  chaveBase: string,
  formatarNegritoMural: boolean,
  ehInicioLinha: boolean,
) {
  if (!formatarNegritoMural) {
    return <Fragment key={chaveBase}>{trecho}</Fragment>;
  }

  const partes = trecho.split(/(\*[^*\n]+\*)/g);
  return partes.map((parte, idxParte) => {
    if (parte.startsWith("*") && parte.endsWith("*") && parte.length > 2) {
      return (
        <strong
          key={`${chaveBase}-${idxParte}`}
          className="font-bold text-[#021849] dark:text-white"
        >
          {parte.slice(1, -1)}
        </strong>
      );
    }

    const matchTime = parte.match(/^(\s*Time\s+[^:\n]{1,25}:)(.*)$/i);
    if (ehInicioLinha && idxParte === 0 && matchTime) {
      return (
        <Fragment key={`${chaveBase}-${idxParte}`}>
          <strong className="font-bold text-[#021849] dark:text-white">
            {matchTime[1]}
          </strong>
          {matchTime[2]}
        </Fragment>
      );
    }

    return <Fragment key={`${chaveBase}-${idxParte}`}>{parte}</Fragment>;
  });
}

/**
 * Renderiza texto preservando quebras de linha, formatação opcional de mural (*negrito* e Time X:)
 * e transformando URLs http/https em links clicáveis acompanhados de botão Copiar.
 */
export function TextoComLinks({
  texto,
  formatarNegritoMural = false,
}: {
  texto: string;
  formatarNegritoMural?: boolean;
}) {
  const linhas = texto.split("\n");

  return (
    <>
      {linhas.map((linha, idxLinha) => {
        const segmentos = linha.split(REGEX_URL);
        return (
          <Fragment key={idxLinha}>
            {segmentos.map((seg, idxSeg) => {
              if (/^https?:\/\//i.test(seg)) {
                const { url, sufixo } = separarPontuacaoFinalUrl(seg);
                return (
                  <Fragment key={`${idxLinha}-${idxSeg}`}>
                    <span className="inline-flex flex-wrap items-center gap-1.5 align-baseline">
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="break-all font-semibold text-[#0066e6] underline decoration-[#0066e6]/50 underline-offset-2 hover:text-[#0052bd] dark:text-[#7cc4ff] dark:decoration-[#7cc4ff]/50"
                      >
                        {url}
                      </a>
                      <BotaoCopiarUrl url={url} />
                    </span>
                    {sufixo}
                  </Fragment>
                );
              }

              return renderizarTrechoSemUrl(
                seg,
                `${idxLinha}-${idxSeg}`,
                formatarNegritoMural,
                idxSeg === 0,
              );
            })}
            {idxLinha < linhas.length - 1 && <br />}
          </Fragment>
        );
      })}
    </>
  );
}
