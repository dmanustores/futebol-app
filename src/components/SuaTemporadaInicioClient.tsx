"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PlanoBadge } from "@/src/components/PlanoBadge";
import { useGrupoSalvo } from "@/src/components/GrupoSeletorTopo";
import { resolverGrupoId, useGrupos } from "@/src/components/GruposProvider";
import type { EstatisticasTemporada } from "@/src/domain/temporada";

interface Props {
  grupos: Array<{ id: string; nome: string }>;
  statsPorGrupo: Record<string, EstatisticasTemporada>;
  statsFallback: EstatisticasTemporada;
}

function SuaTemporadaConteudo({
  grupos,
  statsPorGrupo,
  statsFallback,
}: Props) {
  const searchParams = useSearchParams();
  const grupoSalvo = useGrupoSalvo();
  const grupoIdQuery = searchParams.get("grupoId") ?? "";

  const grupoAtivoId = resolverGrupoId(grupos, grupoIdQuery, grupoSalvo);
  const statsTemporada =
    (grupoAtivoId ? statsPorGrupo[grupoAtivoId] : undefined) ?? statsFallback;

  const hrefPerfil = grupoAtivoId
    ? `/perfil?grupoId=${encodeURIComponent(grupoAtivoId)}`
    : "/perfil";

  const { grupos: gruposCtx } = useGrupos();
  const grupoCtxAtivo = gruposCtx.find((g) => g.id === grupoAtivoId);
  const nomeGrupoAtivo =
    grupos.find((g) => g.id === grupoAtivoId)?.nome ?? statsTemporada.grupoNome;
  const situacaoPlano = grupoCtxAtivo?.situacaoPlano;

  return (
    <section className="flex flex-1 flex-col justify-between rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-xs">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-widest text-[#0066e6]">
            Temporada {statsTemporada.ano}
          </p>
          {nomeGrupoAtivo ? (
            <div className="flex items-center gap-2">
              <h2 className="truncate text-base font-extrabold tracking-tight text-[#1a1a2e]">
                {nomeGrupoAtivo}
              </h2>
              {situacaoPlano && (
                <PlanoBadge
                  planoEfetivo={situacaoPlano.planoEfetivo}
                  emTrial={situacaoPlano.emTrial}
                />
              )}
            </div>
          ) : null}
        </div>
        <Link
          href={hrefPerfil}
          className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-3.5 py-2 text-xs font-bold text-[#0066e6] transition hover:bg-[#d6ebff]"
        >
          Ver carta →
        </Link>
      </div>

      <div className="mt-4 grid grid-cols-4 gap-2">
        <div className="rounded-xl bg-[#f4f7fc] px-2 py-2.5 text-center dark:bg-[#071633]">
          <p className="font-mono text-lg font-black text-[#1a1a2e] dark:text-[#f1f5f9]">
            {statsTemporada.rodadas}
          </p>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#5a6270] dark:text-[#9fb3d1]">
            Rodadas
          </p>
          {statsTemporada.posicoes?.rodadas && (
            <p className="mt-0.5 font-mono text-[11px] font-bold text-[#0066e6] dark:text-[#38c6ff]">
              {statsTemporada.posicoes.rodadas}º
            </p>
          )}
        </div>
        <div className="rounded-xl bg-[#f4f7fc] px-2 py-2.5 text-center dark:bg-[#071633]">
          <p className="font-mono text-lg font-black text-[#0066e6] dark:text-[#38c6ff]">
            {statsTemporada.gols}
          </p>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#5a6270] dark:text-[#9fb3d1]">
            Gols
          </p>
          {statsTemporada.posicoes?.gols && (
            <p className="mt-0.5 font-mono text-[11px] font-bold text-[#0066e6] dark:text-[#38c6ff]">
              {statsTemporada.posicoes.gols}º
            </p>
          )}
        </div>
        <div className="rounded-xl bg-[#f4f7fc] px-2 py-2.5 text-center dark:bg-[#071633]">
          <p className="font-mono text-lg font-black text-[#1a1a2e] dark:text-[#f1f5f9]">
            {statsTemporada.assistencias}
          </p>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#5a6270] dark:text-[#9fb3d1]">
            Assist.
          </p>
          {statsTemporada.posicoes?.assistencias && (
            <p className="mt-0.5 font-mono text-[11px] font-bold text-[#0066e6] dark:text-[#38c6ff]">
              {statsTemporada.posicoes.assistencias}º
            </p>
          )}
        </div>
        <div className="rounded-xl bg-[#f4f7fc] px-2 py-2.5 text-center dark:bg-[#071633]">
          <p className="font-mono text-lg font-black text-emerald-600 dark:text-emerald-400">
            {statsTemporada.vitorias}
          </p>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#5a6270] dark:text-[#9fb3d1]">
            Vitórias
          </p>
          {statsTemporada.posicoes?.vitorias && (
            <p className="mt-0.5 font-mono text-[11px] font-bold text-[#0066e6] dark:text-[#38c6ff]">
              {statsTemporada.posicoes.vitorias}º
            </p>
          )}
        </div>
      </div>

      {statsTemporada.partidas > 0 ? (
        <div className="mt-3.5">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="font-semibold text-[#5a6270]">
              Aproveitamento em {statsTemporada.partidas}{" "}
              {statsTemporada.partidas === 1 ? "partida" : "partidas"}
            </span>
            <span className="font-extrabold text-[#0066e6]">
              {statsTemporada.aproveitamento}%
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#e2e8f0] dark:bg-[#132c61]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#0066e6] to-[#38c6ff] transition-all"
              style={{
                width: `${Math.min(100, statsTemporada.aproveitamento)}%`,
              }}
            />
          </div>
        </div>
      ) : (
        <p className="mt-3 text-xs text-[#5a6270]">
          Suas estatísticas de gols, assistências e vitórias aparecem aqui
          conforme as partidas da temporada forem encerradas.
        </p>
      )}
    </section>
  );
}

export function SuaTemporadaInicioClient(props: Props) {
  return (
    <Suspense fallback={null}>
      <SuaTemporadaConteudo {...props} />
    </Suspense>
  );
}
