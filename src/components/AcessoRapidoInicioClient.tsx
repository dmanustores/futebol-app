"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Shield,
} from "lucide-react";
import { useGrupoSalvo } from "@/src/components/GrupoSeletorTopo";
import { resolverGrupoId } from "@/src/components/GruposProvider";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";

interface Props {
  grupos: Array<{ id: string; nome: string; mostrarPartidas?: boolean }>;
}

function AcessoRapidoConteudo({ grupos }: Props) {
  const searchParams = useSearchParams();
  const grupoSalvo = useGrupoSalvo();
  const grupoIdQuery = searchParams.get("grupoId") ?? "";

  const grupoAtivoId = resolverGrupoId(grupos, grupoIdQuery, grupoSalvo);
  const grupoAtivo = grupos.find((g) => g.id === grupoAtivoId) ?? grupos[0];
  const mostrarPartidas = grupoAtivo?.mostrarPartidas ?? true;
  const query = grupoAtivoId ? `?grupoId=${encodeURIComponent(grupoAtivoId)}` : "";

  return (
    <section className="space-y-3">
      <div className="px-1">
        <h2 className="text-base font-bold tracking-tight text-[#1a1a2e]">
          Acesso rápido
        </h2>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Link
          href={`/lista${query}`}
          className="group relative flex min-h-28 flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-[#0066e6] via-[#0055cc] to-[#023c94] p-4 text-white shadow-sm transition active:scale-[0.98] hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25 shadow-[0_0_12px_rgba(255,255,255,0.12)]">
              <ClipboardList
                size={ICON_SIZE.md}
                strokeWidth={ICON_STROKE}
                className="icon-futuristic-svg"
                aria-hidden="true"
              />
            </span>
            <ArrowRight
              size={ICON_SIZE.sm}
              strokeWidth={ICON_STROKE}
              className="text-white/80 transition group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </div>
          <div className="mt-3">
            <p className="text-sm font-extrabold tracking-tight text-white">
              Lista do jogo
            </p>
            <p className="mt-0.5 text-xs text-white/85">Vagas e presença</p>
          </div>
        </Link>

        <Link
          href={`/minha-inscricao${query}`}
          className="group relative flex min-h-28 flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-[#053b73] via-[#075094] to-[#0b6ec2] p-4 text-white shadow-sm transition active:scale-[0.98] hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25 shadow-[0_0_12px_rgba(255,255,255,0.12)]">
              <CheckCircle2
                size={ICON_SIZE.md}
                strokeWidth={ICON_STROKE}
                className="icon-futuristic-svg"
                aria-hidden="true"
              />
            </span>
            <ArrowRight
              size={ICON_SIZE.sm}
              strokeWidth={ICON_STROKE}
              className="text-white/80 transition group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </div>
          <div className="mt-3">
            <p className="text-sm font-extrabold tracking-tight text-white">
              Minha inscrição
            </p>
            <p className="mt-0.5 text-xs text-white/85">Confirmar e Pix</p>
          </div>
        </Link>

        <Link
          href={`/times${query}`}
          className={`group relative flex min-h-28 flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-[#0a3d91] via-[#0e4fb5] to-[#1668db] p-4 text-white shadow-sm transition active:scale-[0.98] hover:shadow-md ${
            mostrarPartidas ? "" : "col-span-2"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-[#38c6ff] ring-1 ring-[#38c6ff]/45 shadow-[0_0_14px_rgba(56,198,255,0.22)]">
              <Shield
                size={ICON_SIZE.md}
                strokeWidth={ICON_STROKE}
                className="icon-futuristic-svg"
                aria-hidden="true"
              />
            </span>
            <ArrowRight
              size={ICON_SIZE.sm}
              strokeWidth={ICON_STROKE}
              className="text-[#38c6ff] transition group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </div>
          <div className="mt-3">
            <p className="text-sm font-extrabold tracking-tight text-white">
              Times sorteados
            </p>
            <p className="mt-0.5 text-xs text-[#c5d5e9]">
              Escalação da rodada
            </p>
          </div>
        </Link>

        {mostrarPartidas && (
          <Link
            href={`/partidas${query}`}
            className="group relative flex min-h-28 flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-[#0d3b66] via-[#0f5288] to-[#1474b8] p-4 text-white shadow-sm transition active:scale-[0.98] hover:shadow-md"
          >
            <div className="flex items-center justify-between">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25 shadow-[0_0_12px_rgba(255,255,255,0.12)]">
                <Clock3
                  size={ICON_SIZE.md}
                  strokeWidth={ICON_STROKE}
                  className="icon-futuristic-svg"
                  aria-hidden="true"
                />
              </span>
              <ArrowRight
                size={ICON_SIZE.sm}
                strokeWidth={ICON_STROKE}
                className="text-white/80 transition group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </div>
            <div className="mt-3">
              <p className="text-sm font-extrabold tracking-tight text-white">
                Partidas ao vivo
              </p>
              <p className="mt-0.5 text-xs text-white/85">Placar e histórico</p>
            </div>
          </Link>
        )}
      </div>
    </section>
  );
}

export function AcessoRapidoInicioClient({ grupos }: Props) {
  if (grupos.length === 0) return null;

  return (
    <Suspense fallback={null}>
      <AcessoRapidoConteudo grupos={grupos} />
    </Suspense>
  );
}
