"use client";

import { useEffect, useRef, useState } from "react";
import { Shirt, X } from "lucide-react";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import { useDialogA11y } from "@/src/components/useDialogA11y";
import type { FormaRecenteRodada, PosicoesTemporada } from "@/src/domain/temporada";

interface PerfilColegaDados {
  membroId: string;
  apelido: string;
  posicao: "linha" | "goleiro";
  numeroCamisa: number | null;
  grupoNome: string;
  ano: number;
  rodadas: number;
  partidas: number;
  vitorias: number;
  empates: number;
  derrotas: number;
  gols: number;
  assistencias: number;
  participacoesGol: number;
  aproveitamento: number;
  golsSofridos: number;
  partidasGoleiro: number;
  mediaGolsSofridos: number;
  posicoes: PosicoesTemporada;
  formaRecente: FormaRecenteRodada[];
}

function formatarDataCurta(dataIso: string): string {
  const partes = dataIso.split("-");
  if (partes.length !== 3) return dataIso;
  return `${partes[2]}/${partes[1]}`;
}

export function ColegaPerfilModal({
  grupoId,
  membroId,
  onFechar,
}: {
  grupoId: string;
  membroId: string | null;
  onFechar: () => void;
}) {
  const aberto = Boolean(membroId);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [perfil, setPerfil] = useState<PerfilColegaDados | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const fecharRef = useRef<HTMLButtonElement>(null);

  useDialogA11y({
    aberto,
    onFechar,
    containerRef,
    initialFocusRef: fecharRef,
  });

  useEffect(() => {
    if (!membroId || !grupoId) return;
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch(
          `/api/grupos/${grupoId}/membros/${membroId}/perfil`,
          { signal: controller.signal },
        );
        const json = (await res.json()) as {
          perfil?: PerfilColegaDados;
          erro?: string;
        };
        if (controller.signal.aborted) return;
        if (!res.ok || !json.perfil) {
          setErro(json.erro || "Não foi possível carregar o perfil.");
          setPerfil(null);
          return;
        }
        setErro(null);
        setPerfil(json.perfil);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setErro("Erro de conexão ao carregar perfil.");
      } finally {
        if (!controller.signal.aborted) setCarregando(false);
      }
    })();

    return () => controller.abort();
  }, [grupoId, membroId]);

  if (!aberto) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Perfil do jogador"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onFechar();
      }}
    >
      <div
        ref={containerRef}
        className="w-full max-w-md overflow-hidden rounded-t-3xl border border-[#e2e8f0] bg-white shadow-2xl sm:rounded-3xl dark:border-[#1e3a6e] dark:bg-[#0d1e3d]"
      >
        {/* Cabeçalho */}
        <div className="flex items-center justify-between gap-3 border-b border-[#e2e8f0] bg-gradient-to-r from-[#f8fbff] to-[#eef5ff] px-5 py-4 text-[#0f172a] dark:border-[#1e3a6e] dark:from-[#021849] dark:via-[#06204f] dark:to-[#0a2a6b] dark:text-white">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#0066e6] dark:text-[#38c6ff]">
              Perfil do jogador
            </p>
            <h2 className="break-words text-lg font-extrabold text-[#0f172a] dark:text-white">
              {perfil ? perfil.apelido : "Carregando..."}
            </h2>
          </div>
          <button
            ref={fecharRef}
            type="button"
            onClick={onFechar}
            aria-label="Fechar perfil"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#d5dbe6] bg-white text-[#475569] transition-colors hover:bg-[#f1f5f9] dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
          >
            <X size={ICON_SIZE.md} strokeWidth={ICON_STROKE} aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[75vh] space-y-4 overflow-y-auto p-5">
          {carregando || (!perfil && !erro) ? (
            <div className="space-y-3" aria-busy="true">
              <div className="h-16 animate-pulse rounded-2xl bg-[#f8fafc] motion-reduce:animate-none dark:bg-[#071633]" />
              <div className="h-28 animate-pulse rounded-2xl bg-[#f8fafc] motion-reduce:animate-none dark:bg-[#071633]" />
            </div>
          ) : erro ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-[#fecaca]">
              {erro}
            </div>
          ) : perfil ? (
            <>
              {/* Identificação pública */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#e2e8f0] bg-[#f8fafc] px-4 py-3 dark:border-[#1e3a6e] dark:bg-[#071633]">
                <div>
                  <p className="text-xs font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
                    {perfil.posicao === "goleiro" ? "Goleiro" : "Linha"} ·{" "}
                    {perfil.grupoNome}
                  </p>
                  <p className="font-mono text-xs text-[#5a6270] dark:text-[#9fb3d1]">
                    Temporada {perfil.ano} · {perfil.aproveitamento}% aprov.
                  </p>
                </div>
                {perfil.numeroCamisa !== null && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0066e6] px-3 py-1 font-mono text-xs font-extrabold text-white">
                    <Shirt size={14} strokeWidth={ICON_STROKE} aria-hidden="true" />
                    #{perfil.numeroCamisa}
                  </span>
                )}
              </div>

              {/* Grade de números + posições */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl border border-[#e2e8f0] bg-white p-3 text-center dark:border-[#1e3a6e] dark:bg-[#071633]">
                  <p className="font-mono text-lg font-black text-[#1a1a2e] dark:text-[#f1f5f9]">
                    {perfil.rodadas}
                  </p>
                  <p className="text-[11px] font-bold uppercase text-[#5a6270] dark:text-[#9fb3d1]">
                    Rodadas
                  </p>
                  {perfil.posicoes.rodadas && (
                    <p className="mt-0.5 font-mono text-[11px] font-bold text-[#0066e6] dark:text-[#38c6ff]">
                      {perfil.posicoes.rodadas}º
                    </p>
                  )}
                </div>
                <div className="rounded-xl border border-[#e2e8f0] bg-white p-3 text-center dark:border-[#1e3a6e] dark:bg-[#071633]">
                  <p className="font-mono text-lg font-black text-[#0066e6] dark:text-[#38c6ff]">
                    {perfil.gols}
                  </p>
                  <p className="text-[11px] font-bold uppercase text-[#5a6270] dark:text-[#9fb3d1]">
                    Gols
                  </p>
                  {perfil.posicoes.gols && (
                    <p className="mt-0.5 font-mono text-[11px] font-bold text-[#0066e6] dark:text-[#38c6ff]">
                      {perfil.posicoes.gols}º
                    </p>
                  )}
                </div>
                <div className="rounded-xl border border-[#e2e8f0] bg-white p-3 text-center dark:border-[#1e3a6e] dark:bg-[#071633]">
                  <p className="font-mono text-lg font-black text-[#1a1a2e] dark:text-[#f1f5f9]">
                    {perfil.assistencias}
                  </p>
                  <p className="text-[11px] font-bold uppercase text-[#5a6270] dark:text-[#9fb3d1]">
                    Assist.
                  </p>
                  {perfil.posicoes.assistencias && (
                    <p className="mt-0.5 font-mono text-[11px] font-bold text-[#0066e6] dark:text-[#38c6ff]">
                      {perfil.posicoes.assistencias}º
                    </p>
                  )}
                </div>
                <div className="rounded-xl border border-[#e2e8f0] bg-white p-3 text-center dark:border-[#1e3a6e] dark:bg-[#071633]">
                  <p className="font-mono text-lg font-black text-emerald-600 dark:text-emerald-300">
                    {perfil.vitorias}
                  </p>
                  <p className="text-[11px] font-bold uppercase text-[#5a6270] dark:text-[#9fb3d1]">
                    Vitórias
                  </p>
                  {perfil.posicoes.vitorias && (
                    <p className="mt-0.5 font-mono text-[11px] font-bold text-[#0066e6] dark:text-[#38c6ff]">
                      {perfil.posicoes.vitorias}º
                    </p>
                  )}
                </div>
                <div className="rounded-xl border border-[#e2e8f0] bg-white p-3 text-center dark:border-[#1e3a6e] dark:bg-[#071633]">
                  <p className="font-mono text-lg font-black text-[#1a1a2e] dark:text-[#f1f5f9]">
                    {perfil.partidas}
                  </p>
                  <p className="text-[11px] font-bold uppercase text-[#5a6270] dark:text-[#9fb3d1]">
                    Partidas
                  </p>
                </div>
                <div className="rounded-xl border border-[#e2e8f0] bg-white p-3 text-center dark:border-[#1e3a6e] dark:bg-[#071633]">
                  <p className="font-mono text-lg font-black text-[#1a1a2e] dark:text-[#f1f5f9]">
                    {perfil.partidasGoleiro > 0
                      ? perfil.mediaGolsSofridos.toFixed(2).replace(".", ",")
                      : perfil.participacoesGol}
                  </p>
                  <p className="text-[11px] font-bold uppercase text-[#5a6270] dark:text-[#9fb3d1]">
                    {perfil.partidasGoleiro > 0 ? "GS/J" : "G + A"}
                  </p>
                </div>
              </div>

              {/* Forma recente (últimas 5 rodadas) */}
              <div>
                <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[#5a6270] dark:text-[#9fb3d1]">
                  Forma recente (últimas rodadas)
                </p>
                {perfil.formaRecente.length === 0 ? (
                  <p className="text-xs text-[#5a6270] dark:text-[#9fb3d1]">
                    Sem rodadas consolidadas neste ano ainda.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {perfil.formaRecente.map((r) => (
                      <li
                        key={r.dataJogo}
                        className="flex items-center justify-between rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-xs dark:border-[#1e3a6e] dark:bg-[#071633]"
                      >
                        <span className="font-mono font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
                          {formatarDataCurta(r.dataJogo)}
                        </span>
                        <span className="font-mono text-[#5a6270] dark:text-[#9fb3d1]">
                          {r.vitorias}V · {r.empates}E · {r.derrotas}D
                        </span>
                        <span className="font-mono font-bold text-[#0066e6] dark:text-[#38c6ff]">
                          {r.papel === "goleiro"
                            ? `${r.golsSofridos} GS`
                            : `${r.gols}G · ${r.assistencias}A`}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
