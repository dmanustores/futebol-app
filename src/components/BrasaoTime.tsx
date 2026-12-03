"use client";

import { useId } from "react";
import {
  COR_HEX_FALLBACK_TIME,
  corHexEhClara,
  normalizarNomeColete,
  type NomesTimesJogo,
} from "@/src/domain/coletes";
import type { TimeLetra } from "@/src/domain/partidas";

interface PaletaBrasao {
  fundoTop: string;
  fundoBot: string;
  bordaExterna: string;
  bordaInterna: string;
  faixa: string;
  faixaDobra: string;
  faixaBorda: string;
  letra: string;
  sombraLetra: string;
}

const PALETAS_FIXAS: Record<string, PaletaBrasao> = {
  amarelo: {
    fundoTop: "#fde047",
    fundoBot: "#eab308",
    bordaExterna: "#ffffff",
    bordaInterna: "#18181b",
    faixa: "#18181b",
    faixaDobra: "#09090b",
    faixaBorda: "#fef08a",
    letra: "#18181b",
    sombraLetra: "rgba(255,255,255,0.35)",
  },
  vermelho: {
    fundoTop: "#ef4444",
    fundoBot: "#b91c1c",
    bordaExterna: "#ffffff",
    bordaInterna: "#7f1d1d",
    faixa: "#7f1d1d",
    faixaDobra: "#450a0a",
    faixaBorda: "#fef2f2",
    letra: "#ffffff",
    sombraLetra: "rgba(0,0,0,0.28)",
  },
  preto: {
    fundoTop: "#27272a",
    fundoBot: "#09090b",
    bordaExterna: "#ffffff",
    bordaInterna: "#eab308",
    faixa: "#eab308",
    faixaDobra: "#a16207",
    faixaBorda: "#fef08a",
    letra: "#fef08a",
    sombraLetra: "rgba(0,0,0,0.45)",
  },
  azul: {
    fundoTop: "#3b82f6",
    fundoBot: "#1d4ed8",
    bordaExterna: "#ffffff",
    bordaInterna: "#0f172a",
    faixa: "#0f172a",
    faixaDobra: "#020617",
    faixaBorda: "#bae6fd",
    letra: "#ffffff",
    sombraLetra: "rgba(0,0,0,0.28)",
  },
  laranja: {
    fundoTop: "#fb923c",
    fundoBot: "#ea580c",
    bordaExterna: "#ffffff",
    bordaInterna: "#7c2d12",
    faixa: "#7c2d12",
    faixaDobra: "#431407",
    faixaBorda: "#ffedd5",
    letra: "#ffffff",
    sombraLetra: "rgba(0,0,0,0.25)",
  },
  verde: {
    fundoTop: "#22c55e",
    fundoBot: "#15803d",
    bordaExterna: "#ffffff",
    bordaInterna: "#052e16",
    faixa: "#14532d",
    faixaDobra: "#052e16",
    faixaBorda: "#dcfce7",
    letra: "#ffffff",
    sombraLetra: "rgba(0,0,0,0.28)",
  },
  branco: {
    fundoTop: "#ffffff",
    fundoBot: "#e2e8f0",
    bordaExterna: "#ffffff",
    bordaInterna: "#021849",
    faixa: "#021849",
    faixaDobra: "#0f172a",
    faixaBorda: "#bfdbfe",
    letra: "#021849",
    sombraLetra: "rgba(255,255,255,0.6)",
  },
};

function ajustarLuminosidadeHex(hex: string, fator: number): string {
  const limpo = hex.replace("#", "");
  if (limpo.length !== 6) return hex;
  const r = parseInt(limpo.slice(0, 2), 16);
  const g = parseInt(limpo.slice(2, 4), 16);
  const b = parseInt(limpo.slice(4, 6), 16);

  const ajustar = (c: number) =>
    Math.max(
      0,
      Math.min(255, Math.round(fator >= 0 ? c + (255 - c) * fator : c * (1 + fator))),
    );

  return `#${ajustar(r).toString(16).padStart(2, "0")}${ajustar(g)
    .toString(16)
    .padStart(2, "0")}${ajustar(b).toString(16).padStart(2, "0")}`;
}

function obterPaletaBrasao(
  letra: TimeLetra,
  nomesTimes?: NomesTimesJogo | null,
): PaletaBrasao {
  const custom = nomesTimes?.[letra];
  if (custom) {
    const chave = normalizarNomeColete(custom.nome);
    if (PALETAS_FIXAS[chave]) {
      return PALETAS_FIXAS[chave];
    }

    const hex = custom.cor_hex;
    const clara = corHexEhClara(hex);
    return {
      fundoTop: ajustarLuminosidadeHex(hex, 0.14),
      fundoBot: ajustarLuminosidadeHex(hex, -0.14),
      bordaExterna: "#ffffff",
      bordaInterna: clara ? "#0f172a" : ajustarLuminosidadeHex(hex, -0.45),
      faixa: clara ? "#0f172a" : ajustarLuminosidadeHex(hex, -0.42),
      faixaDobra: clara ? "#020617" : ajustarLuminosidadeHex(hex, -0.6),
      faixaBorda: clara ? ajustarLuminosidadeHex(hex, 0.35) : "#ffffff",
      letra: clara ? "#0f172a" : "#ffffff",
      sombraLetra: clara ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.3)",
    };
  }

  // Fallback padrão para Time A / B / C quando não há colete definido
  if (letra === "A") return PALETAS_FIXAS.azul;
  if (letra === "B") return PALETAS_FIXAS.verde;
  const fallbackHex = COR_HEX_FALLBACK_TIME[letra];
  return {
    fundoTop: ajustarLuminosidadeHex(fallbackHex, 0.15),
    fundoBot: fallbackHex,
    bordaExterna: "#ffffff",
    bordaInterna: "#78350f",
    faixa: "#78350f",
    faixaDobra: "#451a03",
    faixaBorda: "#fef3c7",
    letra: "#ffffff",
    sombraLetra: "rgba(0,0,0,0.28)",
  };
}

interface BrasaoTimeProps {
  letra: TimeLetra;
  nomesTimes?: NomesTimesJogo | null;
  tamanho?: number;
}

export function BrasaoTime({
  letra,
  nomesTimes,
  tamanho = 62,
}: BrasaoTimeProps) {
  const uid = useId().replace(/:/g, "");
  const p = obterPaletaBrasao(letra, nomesTimes);
  const altura = Math.round(tamanho * 1.12);

  return (
    <svg
      width={tamanho}
      height={altura}
      viewBox="0 0 100 112"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0 drop-shadow-sm"
    >
      <defs>
        <linearGradient
          id={`grad-${uid}`}
          x1="50"
          y1="8"
          x2="50"
          y2="100"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={p.fundoTop} />
          <stop offset="100%" stopColor={p.fundoBot} />
        </linearGradient>
      </defs>

      {/* Contorno externo branco sutil (fundo 100% transparente fora) */}
      <path
        d="M50 4 C61 13 74 17 89 19 C89 55 81 82 50 104 C19 82 11 55 11 19 C26 17 39 13 50 4 Z"
        fill={p.bordaExterna}
        stroke="rgba(15,23,42,0.12)"
        strokeWidth="1.5"
      />

      {/* Corpo principal do escudo na cor do time */}
      <path
        d="M50 9 C60 17 72 21 84.5 22.8 C84.5 54 77.5 78 50 98.5 C22.5 78 15.5 54 15.5 22.8 C28 21 40 17 50 9 Z"
        fill={`url(#grad-${uid})`}
        stroke={p.bordaInterna}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />

      {/* Filete interno de brilho */}
      <path
        d="M50 13.5 C59 20.5 70 24.2 80.5 25.8 C80.5 52.5 74.5 73.5 50 92.8 C25.5 73.5 19.5 52.5 19.5 25.8 C30 24.2 41 20.5 50 13.5 Z"
        fill="none"
        stroke={p.faixaBorda}
        strokeOpacity="0.45"
        strokeWidth="1.2"
      />

      {/* Letra centralizada na área livre ACIMA da faixa */}
      <text
        x="50"
        y="48"
        textAnchor="middle"
        dominantBaseline="middle"
        fontFamily="system-ui, -apple-system, sans-serif"
        fontSize="34"
        fontWeight="900"
        fill={p.letra}
        style={{ filter: `drop-shadow(0 1px 1px ${p.sombraLetra})` }}
      >
        {letra}
      </text>

      {/* Pontas laterais dobradas da faixa */}
      <path
        d="M18 78 L6 85 L11 96 L25 89 Z"
        fill={p.faixaDobra}
        stroke={p.bordaExterna}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M82 78 L94 85 L89 96 L75 89 Z"
        fill={p.faixaDobra}
        stroke={p.bordaExterna}
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {/* Faixa curva principal na base do escudo */}
      <path
        d="M16 76 Q50 68 84 76 L81 91 Q50 83 19 91 Z"
        fill={p.faixa}
        stroke={p.bordaExterna}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />

      {/* Filete de destaque na faixa */}
      <path
        d="M21 79.5 Q50 72.5 79 79.5"
        fill="none"
        stroke={p.faixaBorda}
        strokeOpacity="0.7"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
