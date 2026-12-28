"use client";

import { memo, useEffect, useState } from "react";
import { Pause } from "lucide-react";
import { obterNomeTime, type NomesTimesJogo } from "@/src/domain/coletes";
import type { RegraEmpate, TimeLetra } from "@/src/domain/partidas";

export interface DadosCronometroPartida {
  id: string;
  numero: number;
  status: "em_andamento" | "pausada" | "encerrada";
  duracao_segundos: number;
  segundos_acumulados: number;
  retomada_em: string | null;
  time_defensor: TimeLetra | null;
}

export function calcularSegundosCorridos(
  p: Pick<
    DadosCronometroPartida,
    "status" | "duracao_segundos" | "segundos_acumulados" | "retomada_em"
  >,
  agoraMs: number,
): number {
  const base = Number(p.segundos_acumulados) || 0;
  if (p.status !== "em_andamento" || !p.retomada_em) {
    return Math.min(p.duracao_segundos, base);
  }
  const delta = Math.max(
    0,
    Math.floor((agoraMs - new Date(p.retomada_em).getTime()) / 1000),
  );
  return Math.min(p.duracao_segundos, base + delta);
}

function formatarMinSeg(segundos: number): string {
  const total = Math.max(0, Math.floor(segundos));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

interface CronometroPartidaCardProps {
  partidaAtiva: DadosCronometroPartida;
  regraEmpate: RegraEmpate;
  nomesTimes: NomesTimesJogo;
  podeControlar?: boolean;
  processando?: boolean;
  onAlternarStatus?: (acao: "pausar" | "retomar") => void;
}

/**
 * Cronômetro isolado em componente próprio para que os ticks de 500ms
 * não re-renderizem placares, brasões, timeline e tabela em `PartidasClient`.
 */
export const CronometroPartidaCard = memo(function CronometroPartidaCard({
  partidaAtiva,
  regraEmpate,
  nomesTimes,
  podeControlar = false,
  processando = false,
  onAlternarStatus,
}: CronometroPartidaCardProps) {
  const [agoraMs, setAgoraMs] = useState(() => Date.now());

  useEffect(() => {
    if (partidaAtiva.status !== "em_andamento") return;
    const atualizar = () => setAgoraMs(Date.now());
    const id = setInterval(atualizar, 500);
    const aoVoltarTela = () => {
      if (document.visibilityState === "visible") atualizar();
    };
    document.addEventListener("visibilitychange", aoVoltarTela);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", aoVoltarTela);
    };
  }, [partidaAtiva.id, partidaAtiva.status, partidaAtiva.retomada_em]);

  const duracao = Math.max(1, partidaAtiva.duracao_segundos);
  const segundosAtuais = calcularSegundosCorridos(partidaAtiva, agoraMs);
  const tempoEsgotado = segundosAtuais >= partidaAtiva.duracao_segundos;
  const segundosRestantes = Math.max(0, duracao - segundosAtuais);
  const progressoPct = Math.min(
    100,
    Math.round((segundosAtuais / duracao) * 100),
  );
  const ultimoMinuto = !tempoEsgotado && segundosRestantes <= 60;
  const retaFinal = !tempoEsgotado && segundosRestantes <= 15;
  const pausada = partidaAtiva.status === "pausada";

  const defensor = partidaAtiva.time_defensor;
  let linhaPrincipal: string;
  let linhaDetalhe: string | null = null;

  if (regraEmpate === "manual") {
    linhaPrincipal = "Em caso de empate";
    linhaDetalhe = "(ADM/FISCAL define quem sai)";
  } else if (regraEmpate === "saem_os_dois") {
    linhaPrincipal = "Em caso de empate, saem os 2 times";
    linhaDetalhe = "(Entram os 2 times de fora)";
  } else if (partidaAtiva.numero === 1 || !defensor) {
    linhaPrincipal = "Em caso de empate, decide no Par ou Ímpar";
    linhaDetalhe =
      partidaAtiva.numero === 1
        ? "(1ª partida · sem vencedor anterior)"
        : "(Sem vencedor anterior)";
  } else if (regraEmpate === "sai_quem_entrou_por_ultimo") {
    linhaPrincipal = `Em caso de empate, fica ${obterNomeTime(defensor, nomesTimes)}`;
    linhaDetalhe = "(Sai Quem Entrou Agora)";
  } else {
    linhaPrincipal = `Em caso de empate, sai ${obterNomeTime(defensor, nomesTimes)}`;
    linhaDetalhe = "(Vencedor Anterior)";
  }

  return (
    <div className="space-y-2">
      <div
        className={`rounded-2xl border px-4 py-3.5 transition ${
          tempoEsgotado
            ? "border-red-300 bg-red-50/70"
            : pausada
              ? "border-amber-300 bg-amber-50 dark:border-amber-400/50 dark:bg-amber-500/15"
              : retaFinal
                ? "border-red-200 bg-red-50/40"
                : ultimoMinuto
                  ? "border-amber-200 bg-amber-50/40"
                  : "border-[#e2e8f0] bg-[#f8fafc]"
        }`}
      >
        <div className="flex items-center justify-center gap-2">
          {podeControlar && onAlternarStatus && !tempoEsgotado ? (
            <>
              <button
                type="button"
                disabled={processando || !pausada}
                onClick={() => {
                  if (pausada) onAlternarStatus("retomar");
                }}
                aria-pressed={!pausada}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[0.6875rem] font-extrabold uppercase tracking-wider transition ${
                  !pausada
                    ? "cursor-default bg-red-600 text-white shadow-sm"
                    : "border border-red-300 bg-white text-red-700 hover:bg-red-50 disabled:opacity-60 dark:border-red-500/40 dark:bg-[#0c1d3a] dark:text-red-300 dark:hover:bg-red-500/15"
                }`}
              >
                <span
                  className={`switch-thumb h-1.5 w-1.5 rounded-full ${
                    !pausada ? "animate-pulse bg-white" : "bg-red-500"
                  }`}
                />
                <span>Ao vivo</span>
              </button>

              <button
                type="button"
                disabled={processando || pausada}
                onClick={() => {
                  if (!pausada) onAlternarStatus("pausar");
                }}
                aria-pressed={pausada}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[0.6875rem] font-extrabold uppercase tracking-wider transition ${
                  pausada
                    ? "cursor-default bg-orange-500 text-white shadow-sm"
                    : "border border-orange-300 bg-white text-orange-700 hover:bg-orange-50 disabled:opacity-60 dark:border-orange-500/40 dark:bg-[#0c1d3a] dark:text-orange-300 dark:hover:bg-orange-500/15"
                }`}
              >
                <Pause size={11} strokeWidth={2.5} aria-hidden="true" />
                <span>{pausada ? "Pausada" : "Pausar"}</span>
              </button>
            </>
          ) : (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[0.6875rem] font-extrabold uppercase tracking-wider ${
                tempoEsgotado
                  ? "bg-red-600 text-white"
                  : pausada
                    ? "bg-orange-500 text-white"
                    : "bg-red-600 text-white"
              }`}
            >
              {!pausada && !tempoEsgotado && (
                <span className="switch-thumb h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
              )}
              {pausada && !tempoEsgotado && (
                <Pause size={11} strokeWidth={2.5} aria-hidden="true" />
              )}
              {tempoEsgotado
                ? "Tempo esgotado"
                : pausada
                  ? "Pausada"
                  : "Ao vivo"}
            </span>
          )}
        </div>

        <div className="mt-3 flex flex-col items-center justify-center text-center">
          <span
            className={`font-mono text-5xl font-black leading-none tracking-tight tabular-nums sm:text-6xl ${
              tempoEsgotado || (!pausada && retaFinal)
                ? "text-red-600"
                : pausada
                  ? "text-amber-700 dark:text-amber-300"
                  : ultimoMinuto
                    ? "text-amber-600"
                    : "text-[#021849]"
            }`}
          >
            {formatarMinSeg(segundosAtuais)}
          </span>
          {!tempoEsgotado && (
            <p
              className={`mt-2 text-xs font-bold tracking-wide ${
                pausada || ultimoMinuto ? "text-amber-700" : "text-[#5a6270]"
              }`}
            >
              Faltam {formatarMinSeg(segundosRestantes)}
              {pausada ? " · cronômetro pausado" : ""}
            </p>
          )}
        </div>

        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#e2e8f0]">
          <div
            style={{ width: `${progressoPct}%` }}
            className={`h-full rounded-full transition-all duration-500 ${
              tempoEsgotado || (!pausada && retaFinal)
                ? "bg-red-600"
                : pausada || ultimoMinuto
                  ? "bg-amber-400"
                  : "bg-[#0066e6]"
            }`}
          />
        </div>

        <div className="mt-3 text-center">
          <p className="text-xs font-bold leading-snug text-[#0066e6]">
            <span className="block">{linhaPrincipal}</span>
            {linhaDetalhe && (
              <span className="mt-0.5 block text-xs font-semibold text-[#021849]/80">
                {linhaDetalhe}
              </span>
            )}
          </p>
        </div>
      </div>
    </div>
  );
});
