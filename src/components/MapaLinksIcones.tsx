"use client";

import { obterLinksMapa } from "@/src/schemas/grupos";

interface MapaLinksIconesProps {
  localUrl?: string | null;
  localLat?: number | null;
  localLng?: number | null;
  localNome?: string | null;
  variant?: "light" | "dark";
}

export function MapaLinksIcones({
  localUrl,
  localLat,
  localLng,
  localNome,
  variant = "light",
}: MapaLinksIconesProps) {
  const { googleMapsUrl, wazeUrl } = obterLinksMapa({
    localUrl,
    localLat,
    localLng,
    localNome,
  });

  if (!googleMapsUrl && !wazeUrl) return null;

  const baseClass =
    variant === "dark"
      ? "tap-target inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-white/10 transition hover:bg-white/20"
      : "tap-target inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#e2e8f0] bg-white transition hover:bg-[#f4f7fc] dark:border-[#1e3a6e] dark:bg-[#0d1e3d] dark:hover:bg-[#132952]";

  return (
    <span className="inline-flex shrink-0 items-center gap-1.5">
      {googleMapsUrl && (
        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          title="Abrir no Google Maps"
          aria-label="Abrir no Google Maps"
          className={baseClass}
        >
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <path
              fill="#EA4335"
              d="M12 2C8.13 2 5 5.13 5 9c0 1.74.5 3.37 1.41 4.84.95 1.54 2.2 2.86 3.16 4.4.47.75.81 1.45 1.17 2.26.26.55.47 1.5 1.26 1.5s1-.95 1.26-1.5c.37-.81.7-1.51 1.17-2.26.96-1.53 2.21-2.85 3.16-4.4C18.5 12.37 19 10.74 19 9c0-3.87-3.13-7-7-7z"
            />
            <circle cx="12" cy="9" r="2.75" fill="#FFFFFF" />
          </svg>
        </a>
      )}
      {wazeUrl && (
        <a
          href={wazeUrl}
          target="_blank"
          rel="noopener noreferrer"
          title="Abrir no Waze"
          aria-label="Abrir no Waze"
          className={baseClass}
        >
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <path
              fill="#33CCFF"
              d="M12.3 3C7.2 3 3.5 6.4 3.5 10.9c0 1.8.6 3.5 1.7 4.8-.2.8-.7 1.6-1.4 2.1-.3.2-.1.7.3.7 1.4 0 2.6-.5 3.5-1.1 1.4.7 3 1.1 4.7 1.1 5.1 0 9.2-3.4 9.2-7.8C21.5 6.4 17.4 3 12.3 3z"
            />
            <circle cx="9.6" cy="10.2" r="1.15" fill="#1A1A2E" />
            <circle cx="15" cy="10.2" r="1.15" fill="#1A1A2E" />
            <path
              d="M9.3 13.3c.8.9 2 1.4 3.2 1.4s2.4-.5 3.1-1.4"
              fill="none"
              stroke="#1A1A2E"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            <circle cx="8.2" cy="18.7" r="1.5" fill="#1A1A2E" />
            <circle cx="16.2" cy="18.7" r="1.5" fill="#1A1A2E" />
          </svg>
        </a>
      )}
    </span>
  );
}
