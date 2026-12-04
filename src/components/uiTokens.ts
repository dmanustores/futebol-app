export const ICON_SIZE = {
  sm: 16,
  md: 20,
  lg: 24,
} as const;

export const ICON_STROKE = 2;

export const BUTTON_BASE =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition duration-150 active:scale-[0.99] disabled:opacity-55";

export const BUTTON_VARIANTS = {
  primary:
    "bg-[#0066e6] text-white shadow-sm hover:bg-[#0052bd]",
  secondary:
    "border border-[#cbd5e1] bg-white text-[#1a1a2e] hover:bg-[#f1f5f9] dark:border-[#274884] dark:bg-[#0d1e3d] dark:text-[#f1f5f9] dark:hover:bg-[#18366b]",
  danger:
    "bg-red-600 text-white shadow-sm hover:bg-red-700",
  dangerOutline:
    "border border-red-300 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-400/50 dark:bg-red-500/20 dark:text-red-200 dark:hover:bg-red-500/30",
  ghost:
    "text-[#475569] hover:bg-[#f1f5f9] hover:text-[#1a1a2e] dark:text-[#cbd5e1] dark:hover:bg-[#18366b] dark:hover:text-white",
} as const;
