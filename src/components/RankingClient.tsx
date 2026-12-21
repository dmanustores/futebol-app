"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  CalendarCheck,
  Flame,
  Goal,
  ImageDown,
  Info,
  Medal,
  Minus,
  Percent,
  Shield,
  Target,
  Trophy,
} from "lucide-react";
import { WhatsappIcon } from "@/src/components/WhatsappIcon";
import {
  ABAS_RANKING,
  PERIODOS_RANKING,
  calcularRankingAba,
  gerarTextoRankingWhatsapp,
  type AbaRanking,
  type ItemRankingOrdenado,
  type JogadorRankingAgregado,
  type PeriodoRanking,
} from "@/src/domain/ranking";
import { useGrupos } from "@/src/components/GruposProvider";
import { useSelecaoGrupoSincronizada } from "@/src/components/GrupoSeletorTopo";
import { ColegaPerfilModal } from "@/src/components/ColegaPerfilModal";
import { PageContainer } from "@/src/components/PageContainer";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import { VoltarMaisRodape, VoltarMaisTopo } from "@/src/components/VoltarMais";
import { resolverPermissoesGrupo, temVisibilidadeJogador } from "@/src/domain/permissoes";
import { compartilharOuBaixarImagem } from "@/src/lib/compartilhar-imagem";

interface GrupoItem {
  id: string;
  nome: string;
  papel_adm?: boolean;
  papel_fiscal?: boolean;
  config?: { permissoes?: unknown };
}

interface RankingV2Response {
  grupo: { id: string; nome: string };
  ano: number;
  periodo: PeriodoRanking;
  ultimaDataJogo: string | null;
  totalRodadasGrupo: number;
  meuMembroId: string | null;
  meuMostrarNoRanking: boolean;
  jogadores: JogadorRankingAgregado[];
  posicoesAnterioresPorAba: Partial<Record<AbaRanking, Record<string, number>>>;
}

function RankingAbaIcone({ id }: { id: AbaRanking }) {
  const props = {
    size: ICON_SIZE.sm,
    strokeWidth: ICON_STROKE,
    "aria-hidden": true as const,
  };
  switch (id) {
    case "gols":
      return <Goal {...props} />;
    case "assistencias":
      return <Target {...props} />;
    case "participacoes":
      return <Flame {...props} />;
    case "vitorias":
      return <Trophy {...props} />;
    case "aproveitamento":
      return <Percent {...props} />;
    case "presenca":
      return <CalendarCheck {...props} />;
    case "goleiros":
      return <Shield {...props} />;
  }
}

function formatarValorPrincipal(valor: number, aba: AbaRanking): string {
  if (aba === "goleiros") return valor.toFixed(2).replace(".", ",");
  if (aba === "aproveitamento") return `${valor}%`;
  return String(valor);
}

function VariacaoBadge({ variacao }: { variacao: number | null }) {
  if (variacao === null) return null;
  if (variacao > 0) {
    return (
      <span
        title={`Subiu ${variacao} posição(ões)`}
        className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
      >
        <ArrowUp size={12} strokeWidth={ICON_STROKE} aria-hidden="true" />
        {variacao}
      </span>
    );
  }
  if (variacao < 0) {
    return (
      <span
        title={`Caiu ${Math.abs(variacao)} posição(ões)`}
        className="inline-flex items-center gap-0.5 rounded-full bg-red-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-red-700 dark:bg-red-500/15 dark:text-red-300"
      >
        <ArrowDown size={12} strokeWidth={ICON_STROKE} aria-hidden="true" />
        {Math.abs(variacao)}
      </span>
    );
  }
  return (
    <span
      title="Manteve a posição"
      className="inline-flex items-center rounded-full bg-[#f8fafc] px-1.5 py-0.5 text-[#5a6270] dark:bg-[#071633] dark:text-[#9fb3d1]"
    >
      <Minus size={12} strokeWidth={ICON_STROKE} aria-hidden="true" />
    </span>
  );
}

function EsqueletoRanking() {
  return (
    <div
      className="space-y-4 motion-reduce:animate-none"
      aria-busy="true"
      aria-label="Carregando ranking"
    >
      <div className="h-44 animate-pulse rounded-2xl bg-[#e2e8f0] motion-reduce:animate-none dark:bg-[#0d1e3d]" />
      <div className="space-y-2 rounded-2xl border border-[#e2e8f0] bg-white p-4 dark:border-[#1e3a6e] dark:bg-[#0d1e3d]">
        {[1, 2, 3, 4, 5].map((n) => (
          <div
            key={n}
            className="h-14 animate-pulse rounded-xl bg-[#f8fafc] motion-reduce:animate-none dark:bg-[#071633]"
          />
        ))}
      </div>
    </div>
  );
}

export function RankingClient() {
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");

  const { grupos: gruposCtx } = useGrupos();
  const grupos = gruposCtx as GrupoItem[];
  const [grupoId] = useSelecaoGrupoSincronizada(grupos, grupoIdQuery);
  const grupoAtualObj = grupos.find((g) => g.id === grupoId) ?? null;
  const rankingLiberado =
    !grupoAtualObj ||
    temVisibilidadeJogador(
      {
        papelAdm: Boolean(grupoAtualObj.papel_adm),
        papelFiscal: Boolean(grupoAtualObj.papel_fiscal),
        permissoes: resolverPermissoesGrupo(grupoAtualObj.config?.permissoes),
      },
      "jog.ranking",
    );
  const [periodo, setPeriodo] = useState<PeriodoRanking>("temporada");
  const [aba, setAba] = useState<AbaRanking>("gols");
  const [dados, setDados] = useState<RankingV2Response | null>(null);
  const [carregando, setCarregando] = useState(
    () => gruposCtx.length > 0 && rankingLiberado,
  );
  const [erro, setErro] = useState<string | null>(null);
  const [colegaSelecionadoId, setColegaSelecionadoId] = useState<string | null>(
    null,
  );
  const [gerandoImagem, setGerandoImagem] = useState(false);

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const cacheRankingRef = useRef<Map<string, RankingV2Response>>(new Map());

  const carregar = useCallback(
    async (id: string, per: PeriodoRanking, signal?: AbortSignal) => {
      const chaveCache = `${id}:${per}`;
      const emCache = cacheRankingRef.current.get(chaveCache);
      if (emCache) {
        setErro(null);
        setDados(emCache);
        setCarregando(false);
        return;
      }

      try {
        const res = await fetch(`/api/grupos/${id}/ranking?periodo=${per}`, {
          signal,
        });
        const json = (await res.json()) as RankingV2Response & {
          erro?: string;
        };
        if (signal?.aborted) return;
        if (!res.ok) {
          setErro(json.erro || "Não foi possível carregar o ranking.");
          setDados(null);
          return;
        }
        cacheRankingRef.current.set(chaveCache, json);
        setErro(null);
        setDados(json);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setErro("Erro de conexão ao buscar ranking.");
      } finally {
        if (!signal?.aborted) setCarregando(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!grupoId || !rankingLiberado) return;
    const controller = new AbortController();
    (async () => {
      await carregar(grupoId, periodo, controller.signal);
    })();
    return () => controller.abort();
  }, [grupoId, periodo, rankingLiberado, carregar]);

  const resultadoAba = useMemo(() => {
    if (!dados) {
      return { minimoRodadas: 1, elegiveis: [], abaixoMinimo: [] };
    }
    const mapaRaw = dados.posicoesAnterioresPorAba?.[aba] ?? {};
    const posicoesAnteriores = new Map<string, number>(
      Object.entries(mapaRaw),
    );
    return calcularRankingAba({
      jogadores: dados.jogadores,
      aba,
      totalRodadasGrupo: dados.totalRodadasGrupo,
      posicoesAnteriores,
    });
  }, [dados, aba]);

  const abaMeta = ABAS_RANKING.find((a) => a.id === aba) ?? ABAS_RANKING[0];
  const periodoMeta =
    PERIODOS_RANKING.find((p) => p.id === periodo) ?? PERIODOS_RANKING[0];

  const podio = resultadoAba.elegiveis.slice(0, 3);
  const minhaLinha: ItemRankingOrdenado | null = useMemo(() => {
    if (!dados?.meuMembroId) return null;
    return (
      resultadoAba.elegiveis.find((j) => j.membroId === dados.meuMembroId) ??
      resultadoAba.abaixoMinimo.find((j) => j.membroId === dados.meuMembroId) ??
      null
    );
  }, [dados, resultadoAba]);

  const urlWhatsapp = useMemo(() => {
    if (!dados || resultadoAba.elegiveis.length === 0) return "#";
    const periodoLabel =
      periodo === "temporada"
        ? `Temporada ${dados.ano}`
        : periodoMeta.label;
    const texto = gerarTextoRankingWhatsapp({
      grupoNome: dados.grupo.nome,
      periodoLabel,
      aba,
      itens: resultadoAba.elegiveis,
    });
    return `https://wa.me/?text=${encodeURIComponent(texto)}`;
  }, [dados, resultadoAba.elegiveis, periodo, periodoMeta.label, aba]);

  function onTabKeyDown(idx: number, e: React.KeyboardEvent<HTMLButtonElement>) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const nextIdx =
      e.key === "ArrowRight"
        ? (idx + 1) % ABAS_RANKING.length
        : (idx - 1 + ABAS_RANKING.length) % ABAS_RANKING.length;
    setAba(ABAS_RANKING[nextIdx].id);
    tabRefs.current[nextIdx]?.focus();
  }

  return (
    <PageContainer variante="padrao" className="space-y-4">
      <VoltarMaisTopo />

      {/* Cabeçalho */}
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e] dark:text-[#f1f5f9]">
          Ranking dos jogadores
        </h1>
        <p className="text-xs text-[#5a6270] dark:text-[#9fb3d1]">
          {dados
            ? `${dados.grupo.nome} · ${periodo === "temporada" ? `Temporada ${dados.ano}` : periodoMeta.label}`
            : "Estatísticas individuais do grupo"}
        </p>
      </div>

      {!rankingLiberado ? (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-center shadow-xs dark:border-[#1e3a6e] dark:bg-[#0d1e3d]">
          <p className="text-base font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
            Ranking desabilitado neste grupo
          </p>
          <p className="mt-1 text-xs text-[#5a6270] dark:text-[#9fb3d1]">
            A administração ocultou a aba de Ranking para os jogadores deste grupo.
          </p>
        </div>
      ) : (
        <>
          {/* Seletor de período */}
      <div
        className="grid grid-cols-2 gap-2 sm:grid-cols-5"
        role="group"
        aria-label="Período do ranking"
      >
        {PERIODOS_RANKING.map((p, idx) => {
          const ativo = periodo === p.id;
          const ultimo = idx === PERIODOS_RANKING.length - 1;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                if (p.id === periodo) return;
                setErro(null);
                setCarregando(true);
                setPeriodo(p.id);
              }}
              aria-pressed={ativo}
              className={`flex min-h-11 items-center justify-center rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
                ultimo ? "col-span-2 sm:col-span-1" : ""
              } ${
                ativo
                  ? "bg-[#0066e6] text-white shadow-xs"
                  : "border border-[#e2e8f0] bg-white text-[#5a6270] hover:bg-[#f8fafc] hover:text-[#1a1a2e] dark:border-[#1e3a6e] dark:bg-[#0d1e3d] dark:text-[#9fb3d1] dark:hover:text-[#f1f5f9]"
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {/* Abas de categorias acessíveis por teclado */}
      <div
        role="tablist"
        aria-label="Categorias do ranking"
        className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7"
      >
        {ABAS_RANKING.map((item, idx) => {
          const ativo = aba === item.id;
          const ultimo = idx === ABAS_RANKING.length - 1;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              role="tab"
              type="button"
              aria-selected={ativo}
              tabIndex={ativo ? 0 : -1}
              onClick={() => setAba(item.id)}
              onKeyDown={(e) => onTabKeyDown(idx, e)}
              className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
                ultimo ? "col-span-2 sm:col-span-2 lg:col-span-1" : ""
              } ${
                ativo
                  ? "bg-[#0066e6] text-white shadow-xs"
                  : "border border-[#e2e8f0] bg-white text-[#5a6270] hover:bg-[#f8fafc] hover:text-[#1a1a2e] dark:border-[#1e3a6e] dark:bg-[#0d1e3d] dark:text-[#9fb3d1] dark:hover:text-[#f1f5f9]"
              }`}
            >
              <RankingAbaIcone id={item.id} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Fórmula visível ("Como é calculado") */}
      <div className="flex items-start gap-2 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3.5 py-2.5 text-xs text-[#5a6270] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#9fb3d1]">
        <Info
          size={ICON_SIZE.sm}
          strokeWidth={ICON_STROKE}
          className="mt-0.5 shrink-0 text-[#0066e6] dark:text-[#38c6ff]"
          aria-hidden="true"
        />
        <p>{abaMeta.descricaoFormula}</p>
      </div>

      {dados && !dados.meuMostrarNoRanking && (
        <div className="rounded-xl border border-[#e2e8f0] bg-white px-4 py-3 text-xs text-[#5a6270] dark:border-[#1e3a6e] dark:bg-[#0d1e3d] dark:text-[#9fb3d1]">
          Você ocultou sua participação no ranking público (configurável em{" "}
          <span className="font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
            Perfil
          </span>
          ).
        </div>
      )}

      {carregando ? (
        <EsqueletoRanking />
      ) : erro ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-[#fecaca]">
          {erro}
        </div>
      ) : !dados ||
        (resultadoAba.elegiveis.length === 0 &&
          resultadoAba.abaixoMinimo.length === 0) ? (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-8 text-center shadow-xs dark:border-[#1e3a6e] dark:bg-[#0d1e3d]">
          <p className="text-base font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
            Sem registros para {abaMeta.label} neste período
          </p>
          <p className="mt-1 text-xs text-[#5a6270] dark:text-[#9fb3d1]">
            Assim que as rodadas forem encerradas no período selecionado, os
            números individuais aparecerão aqui.
          </p>
        </div>
      ) : (
        <>
          {/* Hero com Pódio Top 3 */}
          {podio.length > 0 && (
            <section className="rounded-2xl border border-[#d5dbe6] bg-gradient-to-br from-white via-[#f8fbff] to-[#eaf2ff] p-5 text-[#0f172a] shadow-xs dark:border-[#1e3a6e] dark:from-[#021849] dark:via-[#06204f] dark:to-[#0a2a6b] dark:text-white">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[0.6875rem] font-bold uppercase tracking-widest text-[#0066e6] dark:text-[#38c6ff]">
                    Top 3 · {abaMeta.label}
                  </p>
                  <p className="font-mono text-xs text-[#475569] dark:text-[#c5d5e9]">
                    {dados.totalRodadasGrupo}{" "}
                    {dados.totalRodadasGrupo === 1 ? "rodada" : "rodadas"}
                    {abaMeta.exigeMinimoTaxa
                      ? ` · mín. ${resultadoAba.minimoRodadas} rodada(s)`
                      : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={gerandoImagem}
                    onClick={async () => {
                      if (!dados || gerandoImagem) return;
                      setGerandoImagem(true);
                      try {
                        await compartilharOuBaixarImagem(
                          `/api/grupos/${grupoId}/ranking/imagem?periodo=${periodo}&aba=${aba}`,
                          `peneira-ranking-${aba}-${periodo}.png`,
                          `Ranking ${abaMeta.label} — ${dados.grupo.nome}`,
                        );
                      } catch {
                        setErro("Não foi possível gerar a imagem do ranking.");
                      } finally {
                        setGerandoImagem(false);
                      }
                    }}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#d5dbe6] bg-white px-3.5 py-2 text-xs font-extrabold text-[#0f172a] transition-colors hover:bg-[#f1f5f9] disabled:opacity-60 dark:border-white/20 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
                  >
                    <ImageDown
                      size={ICON_SIZE.sm}
                      strokeWidth={ICON_STROKE}
                      aria-hidden="true"
                    />
                    <span>{gerandoImagem ? "Gerando..." : "Imagem"}</span>
                  </button>
                  <a
                    href={urlWhatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-emerald-700"
                  >
                    <WhatsappIcon className="h-5 w-5 shrink-0 rounded-full ring-1 ring-white/35" />
                    <span>Texto</span>
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {podio.map((item) => {
                  const ehLider = item.posicaoRanking === 1;
                  return (
                    <button
                      key={item.membroId}
                      type="button"
                      onClick={() => setColegaSelecionadoId(item.membroId)}
                      className={`flex min-h-11 flex-col items-center justify-between rounded-2xl border p-3.5 text-center transition-colors ${
                        ehLider
                          ? "border-[#93c5fd] bg-[#e8f4ff] ring-1 ring-[#bfdbfe] hover:bg-[#dbeafe] dark:border-[#38c6ff]/60 dark:bg-[#0066e6]/30 dark:ring-[#38c6ff]/30 dark:hover:bg-white/15"
                          : "border-[#d5dbe6] bg-white hover:bg-[#f8fafc] dark:border-white/15 dark:bg-white/8 dark:hover:bg-white/15"
                      }`}
                    >
                      <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0066e6] dark:text-[#38c6ff]">
                        {ehLider ? (
                          <Trophy
                            size={ICON_SIZE.sm}
                            strokeWidth={ICON_STROKE}
                            aria-hidden="true"
                          />
                        ) : (
                          <Medal
                            size={ICON_SIZE.sm}
                            strokeWidth={ICON_STROKE}
                            aria-hidden="true"
                          />
                        )}
                        <span className="font-mono">{item.posicaoRanking}º</span>
                      </div>
                      <p className="mt-2 break-words text-sm font-extrabold text-[#0f172a] underline-offset-2 hover:underline dark:text-white">
                        {item.apelido}
                      </p>
                      <p className="mt-1 font-mono text-2xl leading-none font-black text-[#0066e6] dark:text-[#38c6ff]">
                        {formatarValorPrincipal(item.valorPrincipal, aba)}
                      </p>
                      <p className="mt-1 text-[0.6875rem] font-semibold uppercase tracking-wide text-[#5a6270] dark:text-[#c5d5e9]">
                        {item.valorPrincipal === 1
                          ? abaMeta.unidadeSingular
                          : abaMeta.unidadePlural}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Lista completa dos elegíveis */}
          {resultadoAba.elegiveis.length > 0 && (
            <section className="overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white shadow-xs dark:border-[#1e3a6e] dark:bg-[#0d1e3d]">
              <div className="flex items-center justify-between border-b border-[#e2e8f0] px-4 py-3 dark:border-[#1e3a6e]">
                <h2 className="text-sm font-extrabold text-[#1a1a2e] dark:text-[#f1f5f9]">
                  Classificação ({resultadoAba.elegiveis.length})
                </h2>
                <span className="font-mono text-xs font-semibold text-[#5a6270] dark:text-[#9fb3d1]">
                  J · G · A · V
                </span>
              </div>

              <ul className="divide-y divide-[#e2e8f0] dark:divide-[#1e3a6e]">
                {resultadoAba.elegiveis.map((item) => {
                  const ehMeu = item.membroId === dados.meuMembroId;
                  const ehLider = item.posicaoRanking === 1;
                  return (
                    <li
                      key={item.membroId}
                      className={`flex items-center justify-between gap-3 px-4 py-3 ${
                        ehMeu
                          ? "bg-[#e8f4ff]/70 dark:bg-[#0066e6]/15"
                          : ""
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-extrabold ${
                            ehLider
                              ? "bg-[#0066e6] text-white"
                              : item.posicaoRanking <= 3
                                ? "bg-[#e8f4ff] text-[#0066e6] dark:bg-[#0a2a6b] dark:text-[#38c6ff]"
                                : "bg-[#f8fafc] text-[#5a6270] dark:bg-[#071633] dark:text-[#9fb3d1]"
                          }`}
                        >
                          {item.posicaoRanking}º
                        </span>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setColegaSelecionadoId(item.membroId)}
                              className="inline-flex min-h-11 items-center break-words text-left text-sm font-bold text-[#1a1a2e] underline-offset-2 hover:text-[#0066e6] hover:underline dark:text-[#f1f5f9] dark:hover:text-[#38c6ff]"
                            >
                              {item.apelido}
                            </button>
                            {ehLider && (
                              <span className="rounded-full bg-[#0066e6] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                                Líder
                              </span>
                            )}
                            {ehMeu && (
                              <span className="rounded-full bg-[#e8f4ff] px-2 py-0.5 text-[10px] font-bold text-[#0066e6] dark:bg-[#38c6ff]/20 dark:text-[#38c6ff]">
                                Você
                              </span>
                            )}
                            <VariacaoBadge variacao={item.variacaoPosicao} />
                          </div>
                          <p className="mt-0.5 font-mono text-xs text-[#5a6270] dark:text-[#9fb3d1]">
                            {item.rodadas}{" "}
                            {item.rodadas === 1 ? "rod." : "rod."} ·{" "}
                            {item.partidas}J · {item.gols}G · {item.assistencias}A ·{" "}
                            {item.vitorias}V
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <span className="font-mono text-lg leading-none font-black text-[#0066e6] dark:text-[#38c6ff]">
                          {formatarValorPrincipal(item.valorPrincipal, aba)}
                        </span>
                        <p className="mt-0.5 text-[11px] font-semibold text-[#5a6270] dark:text-[#9fb3d1]">
                          {item.valorPrincipal === 1
                            ? abaMeta.unidadeSingular
                            : abaMeta.unidadePlural}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Jogadores abaixo do mínimo de rodadas (apenas para rankings de taxa) */}
          {resultadoAba.abaixoMinimo.length > 0 && (
            <section className="overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white shadow-xs dark:border-[#1e3a6e] dark:bg-[#0d1e3d]">
              <div className="border-b border-[#e2e8f0] px-4 py-3 dark:border-[#1e3a6e]">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#5a6270] dark:text-[#9fb3d1]">
                  Abaixo do mínimo ({resultadoAba.minimoRodadas} rodada(s))
                </h2>
              </div>
              <ul className="divide-y divide-[#e2e8f0] dark:divide-[#1e3a6e]">
                {resultadoAba.abaixoMinimo.map((item) => (
                  <li
                    key={item.membroId}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 opacity-80"
                  >
                    <div>
                      <p className="break-words text-sm font-semibold text-[#1a1a2e] dark:text-[#f1f5f9]">
                        {item.apelido}
                      </p>
                      <p className="font-mono text-xs text-[#5a6270] dark:text-[#9fb3d1]">
                        {aba === "goleiros"
                          ? `${item.rodadasGoleiro} rod. como goleiro`
                          : `${item.rodadas} rod. de ${dados.totalRodadasGrupo}`}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-bold text-[#5a6270] dark:text-[#9fb3d1]">
                      {formatarValorPrincipal(item.valorPrincipal, aba)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Minha posição fixa no rodapé da lista */}
          {minhaLinha && (
            <div className="sticky bottom-[calc(6.25rem+env(safe-area-inset-bottom))] z-10 rounded-2xl border border-[#bfdbfe] bg-white/95 px-4 py-3 text-[#0f172a] shadow-lg backdrop-blur-xs dark:border-[#0066e6]/40 dark:bg-[#021849] dark:text-white lg:static">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0066e6] font-mono text-xs font-extrabold text-white">
                    {minhaLinha.posicaoRanking > 0
                      ? `${minhaLinha.posicaoRanking}º`
                      : "—"}
                  </span>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#0066e6] dark:text-[#38c6ff]">
                      Sua posição · {abaMeta.label}
                    </p>
                    <p className="text-sm font-extrabold text-[#0f172a] dark:text-white">
                      {minhaLinha.apelido}
                      {minhaLinha.posicaoRanking === 0
                        ? ` (mín. ${resultadoAba.minimoRodadas} rod.)`
                        : ""}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xl font-black text-[#0066e6] dark:text-[#38c6ff]">
                  {formatarValorPrincipal(minhaLinha.valorPrincipal, aba)}
                </span>
              </div>
            </div>
          )}
        </>
      )}
        </>
      )}

      <ColegaPerfilModal
        grupoId={grupoId}
        membroId={colegaSelecionadoId}
        onFechar={() => setColegaSelecionadoId(null)}
      />

      <VoltarMaisRodape />
    </PageContainer>
  );
}
