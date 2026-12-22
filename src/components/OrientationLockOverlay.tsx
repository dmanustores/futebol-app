export function OrientationLockOverlay() {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Aviso de orientação de tela"
      className="orientation-lock-overlay fixed inset-0 z-[9999] hidden flex-col items-center justify-center bg-[#eef4ff]/95 px-6 text-center text-[#021849] backdrop-blur-xl dark:bg-[#021849]/95 dark:text-white"
    >
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#005fcc]/25 bg-[#005fcc]/10 text-[#005fcc] shadow-lg dark:border-[#60a5fa]/35 dark:bg-[#005fcc]/25 dark:text-[#60a5fa]">
        <svg
          className="h-8 w-8 animate-tilt-portrait"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="6" y="2" width="12" height="20" rx="2.5" />
          <line x1="10.5" y1="18.5" x2="13.5" y2="18.5" />
        </svg>
      </div>
      <h2 className="text-lg font-bold tracking-tight">
        Gire o celular para continuar
      </h2>
      <p className="mt-1.5 max-w-[300px] text-sm text-[#3f4a5c] dark:text-slate-300">
        O Peneira FC foi desenhado para uso na vertical (modo retrato).
      </p>
    </div>
  );
}
