"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type">;

export function PasswordInput({ className = "", ...props }: PasswordInputProps) {
  const [visivel, setVisivel] = useState(false);

  return (
    <div className="relative mt-1">
      <input
        {...props}
        type={visivel ? "text" : "password"}
        className={`block min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] py-2.5 pr-12 pl-3.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20 ${className}`}
      />
      <button
        type="button"
        onClick={() => setVisivel((v) => !v)}
        aria-label={visivel ? "Ocultar senha" : "Mostrar senha"}
        title={visivel ? "Ocultar senha" : "Mostrar senha"}
        className="absolute inset-y-0 right-0 flex min-w-11 items-center justify-center px-3 text-[#5a6270] transition hover:text-[#1a1a2e]"
      >
        {visivel ? (
          <EyeOff size={ICON_SIZE.md} strokeWidth={ICON_STROKE} aria-hidden="true" />
        ) : (
          <Eye size={ICON_SIZE.md} strokeWidth={ICON_STROKE} aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
