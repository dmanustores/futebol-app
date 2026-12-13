"use client";

import { FC } from "react";

interface BrandMarkProps {
  size?: number;
  className?: string;
  showText?: boolean;
}

export const BrandMark: FC<BrandMarkProps> = ({
  size = 40,
  className = "",
  showText = false,
}) => {
  const strokeWidth = Math.max(2, size * 0.075);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <clipPath id="ball-clip">
          <circle cx="50" cy="50" r="42" />
        </clipPath>
      </defs>

      {/* Círculo externo - contorno grosso azul-marinho */}
      <circle
        cx="50"
        cy="50"
        r="46"
        stroke="#021849"
        strokeWidth={strokeWidth * 1.5}
        fill="none"
      />

      {/* Fundo do círculo - branco aquecido */}
      <circle cx="50" cy="50" r="44" fill="#faf9f6" />

      {/* Bola de futebol estilizada (pentágonos) - azul elétrico */}
      <g clipPath="url(#ball-clip)" stroke="#0066e6" strokeWidth={strokeWidth} fill="none">
        {/* Pentágono central */}
        <path d="M50 20 L68 32 L60 54 L40 54 L32 32 Z" />
        {/* 5 pentágonos ao redor */}
        <path d="M68 32 L86 42 L76 62 L60 54 L68 32 Z" />
        <path d="M60 54 L76 62 L68 82 L40 82 L52 66 Z" />
        <path d="M40 54 L52 66 L32 82 L14 70 L24 50 Z" />
        <path d="M32 32 L24 50 L14 38 L14 38 L32 32 Z" />
        <path d="M32 32 L50 20 L68 32 L50 20 Z" />
      </g>

      {/* Letra "P" central - azul-marinho */}
      <text
        x="50"
        y="58"
        textAnchor="middle"
        dominantBaseline="middle"
        fontFamily="system-ui, -apple-system, sans-serif"
        fontSize={size * 0.52}
        fontWeight="900"
        fill="#021849"
        letterSpacing="-0.05em"
      >
        P
      </text>

      {showText && (
        <text
          x="50"
          y={size + size * 0.18}
          textAnchor="middle"
          dominantBaseline="hanging"
          fontFamily="system-ui, -apple-system, sans-serif"
          fontSize={size * 0.16}
          fontWeight="800"
          fill="#021849"
          letterSpacing="0.02em"
        >
          PENEIRA FC
        </text>
      )}
    </svg>
  );
};

export default BrandMark;