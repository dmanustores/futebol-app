"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronDown, ChevronsRight } from "lucide-react";
import { AppLoader } from "@/src/components/AppLoader";
import { useGrupos } from "@/src/components/GruposProvider";
import { useSelecaoGrupoSincronizada } from "@/src/components/GrupoSeletorTopo";
import { PageContainer } from "@/src/components/PageContainer";
import { StatusPagamentoBadge } from "@/src/components/StatusPagamentoBadge";
import {
  corHexEhClara,
  obterEstiloCorTime,
  obterNomeCurtoTime,
  obterNomeTime,
  type NomesTimesJogo,
} from "@/src/domain/coletes";
import type { LinhaClassificacao, TimeLetra } from "@/src/domain/partidas";
import { resolverPermissoesGrupo, temVisibilidadeJogador } from "@/src/domain/permissoes";
import { formatarDataHoraFuso } from "@/src/domain/tempo";

interface GrupoItem {
  id: string;
  nome: string;
  papel_adm?: boolean;
  papel_fiscal?: boolean;
  config?: { permissoes?: unknown };
}

interface RodadaResumo {
  id: string;
  data_hora: string;
  valor: number;
  status: string;
  titulares: number;
  suplentes: number;
  temSorteio: boolean;
  totalPartidas?: number;
}

interface InscricaoHistorico {
  id: string;
  ordem: number;
  posicao: "linha" | "goleiro";
  status_pagamento: "pendente" | "pago" | "local" | "contestado" | "mensalista";
  apelido: string;
}

interface AlocacaoHistorico {
  inscricaoId: string;
  apelido: string;
  time: TimeLetra | "FIXO";
  papel: "goleiro" | "linha";
}

interface PartidaHistorico {
  id: string;
  numero: number;
  time_casa: TimeLetra;
  time_visitante: TimeLetra;
  gols_casa: number;
  gols_visitante: number;
  vencedor: TimeLetra | "empate" | null;
  proximo_fora: TimeLetra | null;
}

interface HistoricoResponse {
  grupo: { id: string; nome: string; fuso: string };
  limites?: {
    maxTitulares: number;
    maxSuplentes: number;
    maxInscritos: number;
  };
  rodadas: RodadaResumo[];
  detalhe: {
    jogo: {
      id: string;
      data_hora: string;
      valor: number;
      status: string;
    };
    nomesTimes?: NomesTimesJogo;
    partidas?: PartidaHistorico[];
    classificacao?: LinhaClassificacao[];
    titulares: InscricaoHistorico[];
    suplentes: InscricaoHistorico[];
    naoPagos: Array<{ id: string; apelido: string }>;
    sorteio: {
      id: string;
      versao: number;
      status: string;
      goleiros_fixos?: boolean;
      confirmado_em: string | null;
    } | null;
    alocacoes: AlocacaoHistorico[];
  } | null;
}

interface HistoricoClientProps {
  embutido?: boolean;
  grupoIdExterno?: string;
}

const TIMES: TimeLetra[] = ["A", "B", "C", "D"];

const ESTILO_TIME: Record<
  TimeLetra,
  { header: string; badge: string; label: string }
> = {
  A: {
    header: "bg-[#1e3a8a] text-white dark:bg-[#021849]",
    badge: "bg-white/15 text-[#dbeafe] dark:text-[#38c6ff]",
    label: "Time A",
  },
  B: {
    header: "bg-[#0066e6] text-white",
    badge: "bg-white/15 text-white",
    label: "Time B",
  },
  C: {
    header: "bg-amber-600 text-white",
    badge: "bg-white/20 text-white",
    label: "Time C",
  },
  D: {
    header: "bg-emerald-700 text-white",
    badge: "bg-white/20 text-white",
    label: "Time D",
  },
};

const BADGE_PAGAMENTO: Record<
  InscricaoHistorico["status_pagamento"],
  { texto: string; classe: string }
> = {
  pago: { texto: "Pago (Pix)", classe: "bg-emerald-100 text-emerald-800" },
  local: { texto: "No local", classe: "bg-blue-100 text-blue-800" },
  pendente: { texto: "Pix pendente", classe: "bg-amber-100 text-amber-800" },
  contestado: { texto: "Contestado", classe: "bg-red-100 text-red-700" },
  mensalista: { texto: "Mensalista", classe: "bg-emerald-100 text-emerald-800" },
};

function BolinhaCor({
  letra,
  nomesTimes,
  tamanho = "h-2.5 w-2.5",
}: {
  letra: TimeLetra;
  nomesTimes?: NomesTimesJogo | null;
  tamanho?: string;
}) {
  const estilo = obterEstiloCorTime(letra, nomesTimes);
  const corBolinha = ["#2563eb", "#1d4ed8", "#0066e6"].includes(
    estilo.backgroundColor.toLowerCase(),
  )
    ? "#3b82f6"
    : estilo.backgroundColor;
  return (
    <span
      aria-hidden="true"
      style={{
        backgroundColor: corBolinha,
        ...(estilo.borderColor !== "transparent"
          ? { borderColor: estilo.borderColor }
          : {}),
      }}
      className={`inline-block shrink-0 rounded-full border border-black/20 ring-1 ring-black/10 dark:border-white/80 dark:ring-white/30 ${tamanho}`}
    />
  );
}

export function HistoricoClient({
  embutido = false,
  grupoIdExterno,
}: HistoricoClientProps = {}) {
  const searchParams = useSearchParams();
  const grupoIdQuery = grupoIdExterno ?? searchParams.get("grupoId");

  const { grupos: gruposCtx, inicializado: gruposInicializados } = useGrupos();
  const grupos = gruposCtx as GrupoItem[];
  const [grupoIdLocal] = useSelecaoGrupoSincronizada(grupos, grupoIdQuery);
  const grupoId = grupoIdExterno ?? grupoIdLocal;
  const grupoAtualObj = grupos.find((g) => g.id === grupoId) ?? null;
  const historicoLiberado =
    !grupoAtualObj ||
    temVisibilidadeJogador(
      {
        papelAdm: Boolean(grupoAtualObj.papel_adm),
        papelFiscal: Boolean(grupoAtualObj.papel_fiscal),
        permissoes: resolverPermissoesGrupo(grupoAtualObj.config?.permissoes),
      },
      "jog.historico",
    );
  const [grupoCarregadoId, setGrupoCarregadoId] = useState<string>("");
  const [listaTitularesExpandida, setListaTitularesExpandida] = useState(false);
  const carrosselRodadasRef = useRef<HTMLDivElement | null>(null);
  const [jogoSelecionadoId, setJogoSelecionadoId] = useState<string | null>(
    null,
  );
  const [dados, setDados] = useState<HistoricoResponse | null>(null);
  const carregandoGrupos = !grupoIdExterno && !gruposInicializados;
  const [carregandoDetalhe, setCarregandoDetalhe] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const cacheHistoricoRef = useRef<Map<string, HistoricoResponse>>(new Map());
  const rodadaControllerRef = useRef<AbortController | null>(null);

  const carregando =
    carregandoGrupos ||
    (Boolean(grupoId) && historicoLiberado && grupoCarregadoId !== grupoId);

  const carregarHistorico = useCallback(
    async (
      idGrupo: string,
      jogoId?: string | null,
      signal?: AbortSignal,
    ) => {
      const chaveCache = `${idGrupo}:${jogoId ?? "__ultima__"}`;
      const emCache = cacheHistoricoRef.current.get(chaveCache);
      if (emCache) {
        setErro(null);
        setDados(emCache);
        setJogoSelecionadoId(emCache.detalhe?.jogo.id ?? null);
        setGrupoCarregadoId(idGrupo);
        setCarregandoDetalhe(false);
        return;
      }

      try {
        setErro(null);
        const qs = jogoId ? `?jogoId=${encodeURIComponent(jogoId)}` : "";
        const res = await fetch(`/api/grupos/${idGrupo}/historico${qs}`, {
          signal,
        });
        const json = (await res.json()) as HistoricoResponse & {
          erro?: string;
        };
        if (signal?.aborted) return;
        if (!res.ok) {
          setErro(json.erro || "Não foi possível carregar o histórico.");
          return;
        }
        cacheHistoricoRef.current.set(chaveCache, json);
        setDados(json);
        setJogoSelecionadoId(json.detalhe?.jogo.id ?? null);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setErro("Erro de conexão ao carregar o histórico.");
      } finally {
        if (!signal?.aborted) {
          setGrupoCarregadoId(idGrupo);
          setCarregandoDetalhe(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (!grupoId || !historicoLiberado) return;
    rodadaControllerRef.current?.abort();
    const controller = new AbortController();
    (async () => {
      await carregarHistorico(grupoId, null, controller.signal);
    })();
    return () => {
      controller.abort();
      rodadaControllerRef.current?.abort();
    };
  }, [grupoId, historicoLiberado, carregarHistorico]);

  function selecionarRodada(idJogo: string) {
    if (!grupoId || idJogo === jogoSelecionadoId) return;
    rodadaControllerRef.current?.abort();
    const controller = new AbortController();
    rodadaControllerRef.current = controller;
    setJogoSelecionadoId(idJogo);
    setListaTitularesExpandida(false);
    setCarregandoDetalhe(true);
    void carregarHistorico(grupoId, idJogo, controller.signal);
  }

  const fuso = dados?.grupo.fuso || "America/Sao_Paulo";
  const detalhe = dados?.detalhe ?? null;
  const rodadas = dados?.rodadas ?? [];
  const nomesTimes = detalhe?.nomesTimes ?? {};
  const partidasRodada = detalhe?.partidas ?? [];
  const classificacaoRodada = detalhe?.classificacao ?? [];

  const conteudo = (
    <>
      {!embutido && (
        <div>
          <Link
            href={grupoId ? `/partidas?grupoId=${grupoId}` : "/partidas"}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#5a6270] transition hover:text-[#021849]"
          >
            ← Voltar para partidas
          </Link>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
            Histórico de partidas
          </h1>
          <p className="text-sm text-[#5a6270]">
            {dados?.grupo.nome ? `${dados.grupo.nome} · ` : ""}
            Últimos 90 dias (somente leitura)
          </p>
        </div>
      )}

      {!historicoLiberado ? (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-center shadow-sm">
          <p className="text-sm font-semibold text-[#1a1a2e]">
            Histórico desabilitado neste grupo
          </p>
          <p className="mt-1 text-xs text-[#5a6270]">
            A administração ocultou o histórico de rodadas anteriores para os jogadores deste grupo.
          </p>
        </div>
      ) : carregando ? (
        <AppLoader mensagem="Carregando histórico..." />
      ) : erro ? (
        <div className="rounded-2xl border border-red-200 bg-white p-5 text-sm text-red-700 shadow-sm">
          {erro}
        </div>
      ) : rodadas.length === 0 ? (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-center shadow-sm">
          <p className="text-sm font-semibold text-[#1a1a2e]">
            Nenhuma rodada encerrada ainda
          </p>
          <p className="mt-1 text-xs text-[#5a6270]">
            Assim que os jogos forem encerrados, os placares, classificação,
            times sorteados e lista final ficarão disponíveis aqui por até 90
            dias.
          </p>
        </div>
      ) : (
        <>
          {/* Seletor de rodadas encerradas */}
          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 shadow-sm">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#5a6270]">
                Rodadas encerradas ({rodadas.length})
              </p>
              {rodadas.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    carrosselRodadasRef.current?.scrollBy({
                      left: 220,
                      behavior: "smooth",
                    })
                  }
                  aria-label="Deslizar para ver mais rodadas"
                  className="inline-flex items-center gap-1 rounded-full bg-[#e8f4ff] px-2.5 py-0.5 text-[11px] font-bold text-[#0066e6] transition hover:bg-[#dbeafe] dark:bg-[#0066e6]/25 dark:text-[#38c6ff] lg:hidden"
                >
                  <span>Deslize</span>
                  <ChevronsRight
                    size={13}
                    strokeWidth={2.5}
                    className="animate-pulse"
                    aria-hidden="true"
                  />
                </button>
              )}
            </div>
            <div
              ref={carrosselRodadasRef}
              className="flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1 lg:grid lg:grid-cols-4 lg:overflow-visible lg:pb-0"
            >
              {rodadas.map((r) => {
                const selecionada = r.id === jogoSelecionadoId;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => selecionarRodada(r.id)}
                    className={`min-h-11 shrink-0 snap-start rounded-xl border px-3.5 py-2.5 text-left transition lg:shrink ${
                      selecionada
                        ? "border-[#0066e6] bg-[#0066e6] text-white shadow-sm"
                        : "border-[#e2e8f0] bg-[#f8fafc] text-[#1a1a2e] hover:border-[#94a3b8] hover:bg-white"
                    }`}
                  >
                    <p className="text-xs font-bold capitalize">
                      {formatarDataHoraFuso(r.data_hora, fuso)}
                    </p>
                    <div className="mt-1 flex items-center gap-1.5 text-xs">
                      <span
                        className={
                          selecionada ? "text-[#c5d5e9]" : "text-[#5a6270]"
                        }
                      >
                        {r.totalPartidas
                          ? `${r.totalPartidas} partida${r.totalPartidas > 1 ? "s" : ""}`
                          : `${r.titulares} titular(es)`}
                      </span>
                      {r.temSorteio && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[0.6875rem] font-semibold ${
                            selecionada
                              ? "bg-white/20 text-white"
                              : "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200"
                          }`}
                        >
                          Sorteado
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {detalhe && (
            <div
              className={`space-y-4 transition-opacity sm:space-y-5 ${
                carregandoDetalhe ? "opacity-60" : "opacity-100"
              }`}
            >
              {/* Resumo da rodada selecionada */}
              <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 shadow-sm sm:p-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#5a6270]">
                    Rodada selecionada
                  </p>
                  <p className="mt-0.5 text-base font-extrabold capitalize text-[#1a1a2e]">
                    {formatarDataHoraFuso(detalhe.jogo.data_hora, fuso)}
                  </p>
                  <p className="mt-0.5 text-xs text-[#5a6270]">
                    Valor: R$ {detalhe.jogo.valor.toFixed(2).replace(".", ",")}{" "}
                    · {detalhe.titulares.length} titular(es)
                    {detalhe.suplentes.length > 0
                      ? ` · ${detalhe.suplentes.length} suplente(s)`
                      : ""}
                    {partidasRodada.length > 0
                      ? ` · ${partidasRodada.length} partida${partidasRodada.length > 1 ? "s" : ""}`
                      : ""}
                  </p>
                </div>
                <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-bold text-zinc-700">
                  Encerrado
                </span>
              </section>

              {/* Classificação e placares das partidas da rodada */}
              {partidasRodada.length > 0 && (
                <>
                  <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 shadow-sm sm:p-5">
                    <h2 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-[#1a1a2e] sm:text-sm">
                      Classificação da rodada ({partidasRodada.length} partidas)
                    </h2>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-[#e2e8f0] text-xs uppercase text-[#5a6270]">
                          <tr>
                            <th className="py-2 pr-2">Time</th>
                            <th className="w-10 py-2 text-center">J</th>
                            <th className="w-10 py-2 text-center">V</th>
                            <th className="w-10 py-2 text-center">E</th>
                            <th className="w-10 py-2 text-center">D</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#f1f5f9]">
                          {classificacaoRodada.map((c) => (
                            <tr key={c.time}>
                              <td className="py-2.5 pr-2 font-bold text-[#1a1a2e]">
                                <span className="inline-flex items-center gap-2">
                                  <BolinhaCor
                                    letra={c.time}
                                    nomesTimes={nomesTimes}
                                  />
                                  <span>{obterNomeTime(c.time, nomesTimes)}</span>
                                </span>
                              </td>
                              <td className="py-2.5 text-center font-medium text-[#5a6270]">
                                {c.jogos}
                              </td>
                              <td className="py-2.5 text-center font-extrabold text-[#0066e6]">
                                {c.vitorias}
                              </td>
                              <td className="py-2.5 text-center text-[#5a6270]">
                                {c.empates}
                              </td>
                              <td className="py-2.5 text-center text-[#5a6270]">
                                {c.derrotas}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 shadow-sm sm:p-5">
                    <h2 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-[#1a1a2e] sm:text-sm">
                      Placares das partidas
                    </h2>
                    <ul className="divide-y divide-[#f1f5f9] text-xs">
                      {partidasRodada.map((p) => (
                        <li
                          key={p.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                        >
                          <span className="flex flex-wrap items-center gap-1.5 font-semibold text-[#1a1a2e]">
                            <span className="text-[#475569]">#{p.numero}</span>
                            <BolinhaCor
                              letra={p.time_casa}
                              nomesTimes={nomesTimes}
                              tamanho="h-2 w-2"
                            />
                            <span>
                              {obterNomeCurtoTime(p.time_casa, nomesTimes)}
                            </span>
                            <strong className="rounded-md bg-[#f1f5f9] px-1.5 py-0.5 font-extrabold text-[#1a1a2e]">
                              {p.gols_casa} × {p.gols_visitante}
                            </strong>
                            <BolinhaCor
                              letra={p.time_visitante}
                              nomesTimes={nomesTimes}
                              tamanho="h-2 w-2"
                            />
                            <span>
                              {obterNomeCurtoTime(p.time_visitante, nomesTimes)}
                            </span>
                          </span>
                          <span className="rounded-full bg-[#f8fafc] px-2.5 py-0.5 text-xs font-semibold text-[#5a6270]">
                            {p.vencedor === "empate"
                              ? `Empate (saiu ${
                                  p.proximo_fora
                                    ? obterNomeCurtoTime(
                                        p.proximo_fora,
                                        nomesTimes,
                                      )
                                    : "-"
                                })`
                              : p.vencedor
                                ? `Vitória ${obterNomeCurtoTime(p.vencedor, nomesTimes)}`
                                : "Encerrada"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                </>
              )}

              {/* Times sorteados */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-[#1a1a2e]">
                    Times sorteados
                  </h2>
                  {detalhe.sorteio && (
                    <span className="text-xs text-[#5a6270]">
                      Versão #{detalhe.sorteio.versao}
                    </span>
                  )}
                </div>

                {!detalhe.sorteio || detalhe.alocacoes.length === 0 ? (
                  <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5 text-center text-sm text-[#5a6270]">
                    Nenhum sorteio confirmado registrado nesta rodada.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {detalhe.alocacoes.some((a) => a.time === "FIXO") && (
                      <div className="overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-sm">
                        <div className="flex items-center justify-between bg-amber-50 px-4 py-2.5 text-amber-950">
                          <span className="text-sm font-extrabold">
                            🧤 Goleiros Fixos (★ Fixo)
                          </span>
                          <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-xs font-bold text-amber-900">
                            {detalhe.alocacoes.filter((a) => a.time === "FIXO").length} fixos
                          </span>
                        </div>
                        <ul className="flex flex-wrap gap-2 p-3">
                          {detalhe.alocacoes
                            .filter((a) => a.time === "FIXO")
                            .map((g) => (
                              <li
                                key={g.inscricaoId}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-1.5 text-sm font-semibold text-[#1a1a2e]"
                              >
                                <span>{g.apelido}</span>
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[0.6875rem] font-bold text-amber-800">
                                  ★ Fixo
                                </span>
                              </li>
                            ))}
                        </ul>
                      </div>
                    )}
                  <div className="grid gap-4 md:grid-cols-3">
                    {TIMES.filter((t) => t !== "D" || detalhe.alocacoes.some((a) => a.time === "D")).map((time) => {
                      const estilo = ESTILO_TIME[time];
                      const custom = nomesTimes?.[time];
                      const corHeader = custom
                        ? obterEstiloCorTime(time, nomesTimes)
                        : null;
                      const ehClara = custom
                        ? corHexEhClara(custom.cor_hex)
                        : false;
                      const jogadores = detalhe.alocacoes
                        .filter((a) => a.time === time)
                        .sort((a, b) =>
                          a.papel === b.papel
                            ? a.apelido.localeCompare(b.apelido)
                            : a.papel === "goleiro"
                              ? -1
                              : 1,
                        );
                      return (
                        <div
                          key={time}
                          className="overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white shadow-sm"
                        >
                          <div
                            style={
                              corHeader
                                ? {
                                    backgroundColor: corHeader.backgroundColor,
                                    color: corHeader.color,
                                  }
                                : undefined
                            }
                            className={`flex items-center justify-between px-4 py-3 ${
                              corHeader ? "" : estilo.header
                            }`}
                          >
                            <span className="text-sm font-extrabold">
                              {obterNomeTime(time, nomesTimes)}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                                corHeader
                                  ? ehClara
                                    ? "bg-black/10 text-[#1a1a2e]"
                                    : "bg-white/20 text-white"
                                  : estilo.badge
                              }`}
                            >
                              {jogadores.length} jog.
                            </span>
                          </div>
                          <ul className="divide-y divide-[#f1f5f9] p-3">
                            {jogadores.map((j) => (
                              <li
                                key={j.inscricaoId}
                                className="flex items-center justify-between py-2 text-sm first:pt-0 last:pb-0"
                              >
                                <span className="font-medium text-[#1a1a2e]">
                                  {j.apelido}
                                </span>
                                {j.papel === "goleiro" && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-1.5 py-0.5 text-[0.6875rem] font-bold text-amber-800">
                                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                                    Goleiro
                                  </span>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>
                      );
                    })}
                  </div>
                  </div>
                )}
              </section>

              {/* Lista final de titulares (recolhida por padrão quando já há times sorteados) */}
              {(() => {
                const podeRecolher = detalhe.alocacoes.length > 0;
                const mostrarLista = !podeRecolher || listaTitularesExpandida;
                const qtdGoleiros = detalhe.titulares.filter(
                  (t) => t.posicao === "goleiro",
                ).length;

                return (
                  <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 shadow-sm sm:p-5">
                    {podeRecolher ? (
                      <button
                        type="button"
                        aria-expanded={mostrarLista}
                        onClick={() =>
                          setListaTitularesExpandida((prev) => !prev)
                        }
                        className={`flex w-full items-center justify-between gap-2 text-left ${
                          mostrarLista ? "mb-3" : ""
                        }`}
                      >
                        <h2 className="text-sm font-bold uppercase tracking-wider text-[#1a1a2e]">
                          Lista final · Titulares ({detalhe.titulares.length}/
                          {dados?.limites?.maxTitulares ?? 15})
                        </h2>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="rounded-full bg-[#e8f4ff] px-2.5 py-0.5 text-xs font-semibold text-[#0066e6]">
                            {qtdGoleiros} goleiro(s)
                          </span>
                          <ChevronDown
                            size={16}
                            strokeWidth={2.2}
                            aria-hidden="true"
                            className={`text-[#5a6270] transition-transform ${
                              mostrarLista ? "rotate-180" : ""
                            }`}
                          />
                        </div>
                      </button>
                    ) : (
                      <div className="mb-3 flex items-center justify-between">
                        <h2 className="text-sm font-bold uppercase tracking-wider text-[#1a1a2e]">
                          Lista final · Titulares ({detalhe.titulares.length}/
                          {dados?.limites?.maxTitulares ?? 15})
                        </h2>
                        <span className="rounded-full bg-[#e8f4ff] px-2.5 py-0.5 text-xs font-semibold text-[#0066e6]">
                          {qtdGoleiros} goleiro(s)
                        </span>
                      </div>
                    )}

                    {mostrarLista &&
                      (detalhe.titulares.length === 0 ? (
                        <p className="rounded-xl bg-[#f4f7fc] p-4 text-center text-sm text-[#5a6270]">
                          Nenhum titular registrado nesta rodada.
                        </p>
                      ) : (
                        <ul className="divide-y divide-[#f1f5f9]">
                          {detalhe.titulares.map((item, idx) => {
                            const badge = BADGE_PAGAMENTO[item.status_pagamento];
                            const isGoleiro = item.posicao === "goleiro";
                            return (
                              <li
                                key={item.id}
                                className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                              >
                                <div className="flex min-w-0 items-center gap-3">
                                  <span
                                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                                      isGoleiro
                                        ? "bg-amber-100 text-amber-800"
                                        : "bg-[#f1f5f9] text-[#021849]"
                                    }`}
                                  >
                                    {idx + 1}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-semibold text-[#1a1a2e]">
                                      {item.apelido}
                                    </p>
                                    <span
                                      className={`mt-0.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold ${
                                        isGoleiro
                                          ? "bg-amber-100 text-amber-800"
                                          : "bg-[#e8f4ff] text-[#0066e6]"
                                      }`}
                                    >
                                      <span
                                        className={`h-1.5 w-1.5 rounded-full ${
                                          isGoleiro
                                            ? "bg-amber-500"
                                            : "bg-[#0066e6]"
                                        }`}
                                      />
                                      {isGoleiro ? "Goleiro" : "Linha"}
                                    </span>
                                  </div>
                                </div>
                                <StatusPagamentoBadge
                                  status={item.status_pagamento}
                                  textoCustom={badge?.texto}
                                  className="shrink-0"
                                />
                              </li>
                            );
                          })}
                        </ul>
                      ))}
                  </section>
                );
              })()}

              {/* Suplentes (somente se houve) */}
              {detalhe.suplentes.length > 0 && (
                <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 shadow-sm sm:p-5">
                  <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-[#1a1a2e]">
                    Suplentes ({detalhe.suplentes.length})
                  </h2>
                  <ul className="divide-y divide-[#f1f5f9]">
                    {detalhe.suplentes.map((item, idx) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between py-2 text-sm first:pt-0 last:pb-0"
                      >
                        <div className="flex items-center gap-3">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f1f5f9] text-xs font-bold text-[#5a6270]">
                            {16 + idx}
                          </span>
                          <span className="font-semibold text-[#1a1a2e]">
                            {item.apelido}
                          </span>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold ${
                            item.posicao === "goleiro"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-[#e8f4ff] text-[#0066e6]"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              item.posicao === "goleiro"
                                ? "bg-amber-500"
                                : "bg-[#0066e6]"
                            }`}
                          />
                          {item.posicao === "goleiro" ? "Goleiro" : "Linha"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Não pagos (somente se houve) */}
              {detalhe.naoPagos.length > 0 && (
                <section className="rounded-2xl border border-red-200 bg-white p-4 shadow-sm sm:p-5">
                  <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-red-700">
                    Removidos por não pagamento ({detalhe.naoPagos.length})
                  </h2>
                  <ul className="divide-y divide-[#f1f5f9]">
                    {detalhe.naoPagos.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between py-2 text-sm text-[#1a1a2e] first:pt-0 last:pb-0"
                      >
                        <span className="font-medium">{item.apelido}</span>
                        <StatusPagamentoBadge status="nao_pago" />
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </>
      )}
    </>
  );

  return embutido ? (
    <div className="space-y-4 sm:space-y-5">{conteudo}</div>
  ) : (
    <PageContainer variante="padrao" className="space-y-5">
      {conteudo}
    </PageContainer>
  );
}
