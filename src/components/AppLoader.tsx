import { useId } from "react";

interface AppLoaderProps {
  mensagem?: string;
  compacto?: boolean;
  telaCheia?: boolean;
}

export function AppLoader({
  mensagem = "Carregando...",
  compacto = false,
  telaCheia = false,
}: AppLoaderProps) {
  const gradId = useId();

  const containerClass = telaCheia
    ? "flex min-h-[60vh] flex-1 flex-col items-center justify-center gap-3.5 p-8"
    : compacto
      ? "flex flex-col items-center justify-center gap-3 py-8"
      : "flex flex-col items-center justify-center gap-3.5 rounded-2xl border border-[#cbd5e1] bg-white px-6 py-10 shadow-xs dark:border-[#1e3a5f]/70 dark:bg-[#0b1933]/85";

  return (
    <div className={containerClass} role="status" aria-live="polite">
      <div className="relative flex h-16 w-16 items-center justify-center">
        {/* Brilho ambiente sutil */}
        <span
          aria-hidden="true"
          className="animate-peneira-glow absolute inset-1 rounded-full bg-[#38c6ff]/20 blur-md dark:bg-[#38c6ff]/25"
        />

        {/* Arco orbital SVG com gradiente e traço fluido */}
        <svg
          aria-hidden="true"
          viewBox="0 0 64 64"
          className="animate-peneira-ring absolute inset-0 h-full w-full"
        >
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#0066e6" />
              <stop offset="60%" stopColor="#38c6ff" />
              <stop offset="100%" stopColor="#0066e6" stopOpacity="0.15" />
            </linearGradient>
          </defs>
          <circle
            cx="32"
            cy="32"
            r="27"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            className="text-[#0066e6]/12 dark:text-[#38c6ff]/15"
          />
          <circle
            cx="32"
            cy="32"
            r="27"
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth="3"
            strokeLinecap="round"
            className="animate-peneira-dash"
          />
        </svg>

        {/* Medalhão central com o ícone oficial do Peneira FC */}
        <span
          aria-hidden="true"
          className="animate-peneira-ball relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-[#0066e6]/20 bg-[#e8f4ff] shadow-sm dark:border-[#38c6ff]/30 dark:bg-[#0f2554]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icone-peneira-partidas.png"
            alt=""
            className="h-full w-full object-cover"
          />
        </span>
      </div>

      {mensagem && (
        <p className="text-xs font-semibold tracking-wide text-[#475569] dark:text-[#9fb3d1]">
          {mensagem}
        </p>
      )}
    </div>
  );
}
