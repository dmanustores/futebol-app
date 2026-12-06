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
  const containerClass = telaCheia
    ? "flex min-h-[60vh] flex-1 flex-col items-center justify-center gap-3 p-8"
    : compacto
      ? "flex flex-col items-center justify-center gap-2.5 py-8"
      : "flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#e2e8f0] bg-white px-6 py-10 shadow-xs";

  return (
    <div className={containerClass} role="status" aria-live="polite">
      <div className="relative flex h-12 w-12 items-center justify-center">
        <span
          aria-hidden="true"
          className="absolute inset-0 animate-spin motion-reduce:animate-none rounded-full border-2 border-[#0066e6]/20 border-t-[#0066e6] border-r-[#38c6ff]"
        />
        <span
          aria-hidden="true"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-[#e8f4ff] text-[#021849] dark:bg-[#0f2554] dark:text-[#38c6ff]"
        >
          <svg
            aria-hidden="true"
            className="h-5 w-5 animate-[spin_2.6s_linear_infinite] motion-reduce:animate-none"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="9.5" />
            <polygon points="12 7.5 15.8 10.3 14.3 14.8 9.7 14.8 8.2 10.3" />
            <path d="M12 2.5v5" />
            <path d="M21.2 9.2 15.8 10.3" />
            <path d="M17.8 19.6 14.3 14.8" />
            <path d="M6.2 19.6 9.7 14.8" />
            <path d="M2.8 9.2 8.2 10.3" />
          </svg>
        </span>
      </div>
      {mensagem && (
        <p className="text-xs font-semibold tracking-wide text-[#5a6270] dark:text-[#9fb3d1]">
          {mensagem}
        </p>
      )}
    </div>
  );
}
