"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useGrupoSalvo } from "@/src/components/GrupoSeletorTopo";
import { resolverGrupoId } from "@/src/components/GruposProvider";
import { SURFACE_TOKENS } from "@/src/components/uiTokens";

export interface HeroGrupoItem {
  id: string;
  nome: string;
  papel: string;
  fraseBoasVindas: string;
}

interface Props {
  primeiroNome: string;
  grupos: HeroGrupoItem[];
  fraseFallback: string;
}

function InicioHeroConteudo({ primeiroNome, grupos, fraseFallback }: Props) {
  const searchParams = useSearchParams();
  const grupoSalvo = useGrupoSalvo();
  const grupoIdQuery = searchParams.get("grupoId") ?? "";
  const grupoAtivoId = resolverGrupoId(grupos, grupoIdQuery, grupoSalvo);
  const grupoAtivo = grupos.find((g) => g.id === grupoAtivoId) ?? grupos[0] ?? null;

  return (
    <section
      className={`relative overflow-hidden rounded-2xl p-5 sm:p-6 ${SURFACE_TOKENS.hero}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0f172a] dark:text-white sm:text-3xl">
            Olá, {primeiroNome}!
          </h1>
          <p className={`max-w-2xl text-sm ${SURFACE_TOKENS.heroSubtitle}`}>
            {grupoAtivo?.fraseBoasVindas ?? fraseFallback}
          </p>
        </div>
        {grupoAtivo && (
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${SURFACE_TOKENS.heroBadge}`}
          >
            {grupoAtivo.papel}
          </span>
        )}
      </div>
    </section>
  );
}

export function InicioHeroClient(props: Props) {
  const primeiro = props.grupos[0] ?? null;
  return (
    <Suspense
      fallback={
        <section
          className={`relative overflow-hidden rounded-2xl p-5 sm:p-6 ${SURFACE_TOKENS.hero}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <h1 className="text-2xl font-extrabold tracking-tight text-[#0f172a] dark:text-white sm:text-3xl">
                Olá, {props.primeiroNome}!
              </h1>
              <p className={`max-w-2xl text-sm ${SURFACE_TOKENS.heroSubtitle}`}>
                {primeiro?.fraseBoasVindas ?? props.fraseFallback}
              </p>
            </div>
            {primeiro && (
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${SURFACE_TOKENS.heroBadge}`}
              >
                {primeiro.papel}
              </span>
            )}
          </div>
        </section>
      }
    >
      <InicioHeroConteudo {...props} />
    </Suspense>
  );
}
