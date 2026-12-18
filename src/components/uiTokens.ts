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

export const SURFACE_TOKENS = {
  hero: "border border-[#d5dbe6] bg-gradient-to-br from-white via-[#f8fbff] to-[#eaf2ff] text-[#0f172a] shadow-sm dark:border-[#1e3a6e] dark:from-[#021849] dark:via-[#06204f] dark:to-[#0a2a6b] dark:text-white",
  heroSubtitle: "text-[#475569] dark:text-[#c5d5e9]",
  heroMuted: "text-[#5a6270] dark:text-[#9fb3d1]",
  heroBadge:
    "border border-[#bfdbfe] bg-[#e8f4ff] text-[#0052bd] dark:border-[#38c6ff]/30 dark:bg-[#0066e6]/30 dark:text-[#38c6ff]",
  modalHeader:
    "border-b border-[#e2e8f0] bg-gradient-to-r from-[#f8fbff] to-[#eef5ff] text-[#0f172a] dark:border-[#1e3a6e] dark:from-[#021849] dark:via-[#06204f] dark:to-[#0a2a6b] dark:text-white",
  tabActive: "bg-[#0066e6] text-white shadow-sm",
} as const;
