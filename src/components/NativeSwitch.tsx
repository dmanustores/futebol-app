"use client";

interface NativeSwitchProps {
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  ariaLabel: string;
}

export function NativeSwitch({
  checked,
  onChange,
  disabled = false,
  ariaLabel,
}: NativeSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onChange}
      className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38c6ff] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-55 ${
        checked
          ? "bg-[#0066e6] shadow-inner"
          : "bg-[#cbd5e1] dark:bg-[#1e3a6e]"
      }`}
    >
      <span
        aria-hidden="true"
        className={`switch-thumb pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
          checked ? "translate-x-5" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}
