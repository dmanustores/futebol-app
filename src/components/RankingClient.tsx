"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Flame, Goal, Target, Trophy } from "lucide-react";
import type { LinhaRankingTemporada } from "@/src/domain/temporada";
import { AppLoader } from "@/src/components/AppLoader";
import { lerGrupoSalvo } from "@/src/components/GrupoSeletorTopo";
import { PageContainer } from "@/src/components/PageContainer";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import { VoltarMaisRodape, VoltarMaisTopo } from "@/src/components/VoltarMais";

interface GrupoItem {
  id: string;
  nome: string;
}

interface RankingResponse {
  grupo: { id: string; nome: string };
  ano: number;
  totalRodadasGrupo: number;
  totalPartidasGrupo: number;
  ranking: LinhaRankingTemporada[];
}

type FiltroRanking = "gols" | "assistencias" | "vitorias" | "participacoesGol";

const FILTROS: Array<{
  id: FiltroRanking;
  label: string;
  unidade: string;
  emoji: string;
}> = [
  { id: "gols", label: "Artilharia", unidade: "gols", emoji: "⚽" },
  { id: "assistencias", label: "Garçons", unidade: "assist.", emoji: "🎯" },
  { id: "vitorias", label: "Vitórias", unidade: "vit.", emoji: "🏆" },
  { id: "participacoesGol", label: "G + A", unidade: "part.", emoji: "🔥" },
];

function RankingFiltroIcone({ id }: { id: FiltroRanking }) {
  switch (id) {
    case "gols":
      return <Goal size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />;
    case "assistencias":
      return <Target size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />;
    case "vitorias":
      return <Trophy size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />;
    case "participacoesGol":
      return <Flame size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />;
  }
}

export function RankingClient() {
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");

  const [grupos, setGrupos] = useState<GrupoItem[]>([]);
  const [grupoId, setGrupoId] = useState(grupoIdQuery ?? "");
  const [dados, setDados] = useState<RankingResponse | null>(null);
  const [filtro, setFiltro] = useState<FiltroRanking>("gols");
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async (id: string, signal?: AbortSignal) => {
    setErro(null);
    try {
      const res = await fetch(`/api/grupos/${id}/ranking`, { signal });
      const json = (await res.json()) as RankingResponse & { erro?: string };
      if (signal?.aborted) return;
      if (!res.ok) {
        setErro(json.erro || "Não foi possível carregar o ranking.");
        setDados(null);
        return;
      }
      setDados(json);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setErro("Erro de conexão ao buscar ranking.");
    } finally {
      if (!signal?.aborted) setCarregando(false);
    }
  }, []);

  useEffect(() => {
    let ativo = true;
    fetch("/api/grupos")
      .then((r) => r.json())
      .then((data) => {
        if (!ativo) return;
        const lista = (data.grupos ?? []) as GrupoItem[];
        setGrupos(lista);
        if (lista.length > 0) {
          const salvo = lerGrupoSalvo();
          const inicial =
            lista.find((g) => g.id === grupoIdQuery)?.id ??
            lista.find((g) => g.id === salvo)?.id ??
            lista[0].id;
          setGrupoId(inicial);
        } else {
          setCarregando(false);
        }
      })
      .catch(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [grupoIdQuery]);

  useEffect(() => {
    if (!grupoId) return;
    const controller = new AbortController();
    (async () => {
      await carregar(grupoId, controller.signal);
    })();
    return () => controller.abort();
  }, [grupoId, carregar]);

  const listaOrdenada = useMemo(() => {
    if (!dados?.ranking) return [];
    return [...dados.ranking].sort((a, b) => {
      const diff = b[filtro] - a[filtro];
      if (diff !== 0) return diff;
      return (
        b.gols - a.gols ||
        b.assistencias - a.assistencias ||
        b.vitorias - a.vitorias ||
        b.rodadas - a.rodadas ||
        a.apelido.localeCompare(b.apelido, "pt-BR")
      );
    });
  }, [dados, filtro]);

  const filtroInfo = FILTROS.find((f) => f.id === filtro) ?? FILTROS[0];
  const podio = listaOrdenada.slice(0, 3);

  function gerarLinkWhatsappRanking(): string {
    if (!dados) return "#";
    const medalhas = ["🥇", "🥈", "🥉", "4º", "5º"];
    const linhas = listaOrdenada.slice(0, 5).map((item, idx) => {
      const valor = item[filtro];
      return `${medalhas[idx]} *${item.apelido}* — ${valor} ${filtroInfo.unidade}`;
    });
    const texto = [
      `${filtroInfo.emoji} *Ranking ${filtroInfo.label} — ${dados.grupo.nome} (${dados.ano})*`,
      "",
      ...linhas,
      "",
      "Organizado no Peneira FC ⚽",
    ].join("\n");
    return `https://wa.me/?text=${encodeURIComponent(texto)}`;
  }

  return (
    <PageContainer variante="padrao" className="space-y-5">
      <VoltarMaisTopo />
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
            Ranking da temporada
          </h1>
          <p className="text-xs text-[#5a6270]">
            {dados
              ? `${dados.grupo.nome} · Temporada ${dados.ano}`
              : "Artilharia, garçons e vitórias do grupo"}
          </p>
        </div>

        {grupos.length > 1 && (
          <select
            value={grupoId}
            onChange={(e) => {
              setCarregando(true);
              setGrupoId(e.target.value);
            }}
            aria-label="Selecionar grupo"
            className="rounded-xl border border-[#cbd5e1] bg-white px-3 py-2 text-xs font-semibold text-[#1a1a2e]"
          >
            {grupos.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nome}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Abas de filtro */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {FILTROS.map((f) => {
          const ativo = filtro === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFiltro(f.id)}
              className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold transition ${
                ativo
                  ? "bg-[#0066e6] text-white shadow-sm"
                  : "border border-[#e2e8f0] bg-white text-[#5a6270] hover:border-[#cbd5e1] hover:text-[#1a1a2e]"
              }`}
            >
              <RankingFiltroIcone id={f.id} />
              <span>{f.label}</span>
            </button>
          );
        })}
      </div>

      {carregando ? (
        <AppLoader mensagem="Carregando ranking da temporada..." />
      ) : erro ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
          {erro}
        </div>
      ) : !dados || listaOrdenada.length === 0 ? (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-8 text-center">
          <p className="text-base font-bold text-[#1a1a2e]">
            Nenhum dado na temporada {dados?.ano ?? new Date().getFullYear()} ainda
          </p>
          <p className="mt-1 text-xs text-[#5a6270]">
            Assim que as primeiras rodadas e partidas forem registradas, o pódio
            e a artilharia do grupo aparecerão aqui.
          </p>
        </div>
      ) : (
        <>
          {/* Hero com Pódio Top 3 */}
          <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#021849] via-[#06204f] to-[#0a2a6b] p-5 text-white shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[0.6875rem] font-bold uppercase tracking-widest text-[#38c6ff]">
                  Top 3 · {filtroInfo.label}
                </p>
                <p className="text-xs text-[#c5d5e9]">
                  {dados.totalRodadasGrupo}{" "}
                  {dados.totalRodadasGrupo === 1 ? "rodada" : "rodadas"} ·{" "}
                  {dados.totalPartidasGrupo}{" "}
                  {dados.totalPartidasGrupo === 1 ? "partida" : "partidas"}
                </p>
              </div>
              <a
                href={gerarLinkWhatsappRanking()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-600"
              >
                Compartilhar Top 5
              </a>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {podio.map((item, idx) => {
                const medalha = idx === 0 ? "🥇" : idx === 1 ? "🥈" : "🥉";
                const destaque =
                  idx === 0
                    ? "border-[#38c6ff]/60 bg-[#0066e6]/30 ring-1 ring-[#38c6ff]/30"
                    : "border-white/15 bg-white/8";
                return (
                  <div
                    key={item.membroId}
                    className={`flex flex-col items-center justify-between rounded-2xl border p-3 text-center ${destaque}`}
                  >
                    <span className="text-xl leading-none">{medalha}</span>
                    <p className="mt-2 w-full truncate text-xs font-extrabold text-white">
                      {item.apelido}
                    </p>
                    <p className="mt-1 text-2xl leading-none font-black text-[#38c6ff]">
                      {item[filtro]}
                    </p>
                    <p className="mt-0.5 text-[0.6875rem] font-semibold uppercase tracking-wide text-[#c5d5e9]">
                      {filtroInfo.unidade}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Classificação completa */}
          <section className="overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white">
            <div className="flex items-center justify-between border-b border-[#e2e8f0] px-4 py-3">
              <h2 className="text-sm font-extrabold text-[#1a1a2e]">
                Classificação geral ({listaOrdenada.length})
              </h2>
              <span className="text-xs font-semibold text-[#5a6270]">
                G · A · V · Aprov.
              </span>
            </div>

            <ul className="divide-y divide-[#e2e8f0]">
              {listaOrdenada.map((item, idx) => (
                <li
                  key={item.membroId}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${
                        idx === 0
                          ? "bg-amber-100 text-amber-800"
                          : idx === 1
                            ? "bg-slate-200 text-slate-700"
                            : idx === 2
                              ? "bg-orange-100 text-orange-800"
                              : "bg-[#f4f7fc] text-[#5a6270]"
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#1a1a2e]">
                        {item.apelido}
                      </p>
                      <p className="text-xs text-[#5a6270]">
                        {item.posicao === "goleiro" ? "Goleiro" : "Linha"} ·{" "}
                        {item.rodadas}{" "}
                        {item.rodadas === 1 ? "rodada" : "rodadas"}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 text-right">
                    <div className="hidden items-center gap-2.5 text-xs text-[#5a6270] sm:flex">
                      <span title="Gols" className="inline-flex items-center gap-1">
                        <Goal size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} className="text-[#0066e6]" aria-hidden="true" />
                        <span>{item.gols}</span>
                      </span>
                      <span title="Assistências" className="inline-flex items-center gap-1">
                        <Target size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} className="text-[#475569]" aria-hidden="true" />
                        <span>{item.assistencias}</span>
                      </span>
                      <span title="Vitórias" className="inline-flex items-center gap-1">
                        <Trophy size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} className="text-amber-600 dark:text-amber-400" aria-hidden="true" />
                        <span>{item.vitorias}</span>
                      </span>
                      <span
                        title="Aproveitamento"
                        className="rounded-md bg-[#f4f7fc] px-1.5 py-0.5 text-xs font-bold text-[#0066e6]"
                      >
                        {item.aproveitamento}%
                      </span>
                    </div>
                    <div className="flex flex-col items-end sm:hidden">
                      <span className="text-base leading-none font-black text-[#0066e6]">
                        {item[filtro]}
                      </span>
                      <span className="mt-0.5 text-xs font-semibold text-[#5a6270]">
                        {item.gols}G · {item.assistencias}A · {item.vitorias}V
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
      <VoltarMaisRodape />
    </PageContainer>
  );
}
