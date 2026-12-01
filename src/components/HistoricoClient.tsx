"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { formatarDataHoraFuso } from "@/src/domain/tempo";

interface GrupoItem {
  id: string;
  nome: string;
}

interface RodadaResumo {
  id: string;
  data_hora: string;
  valor: number;
  status: string;
  titulares: number;
  suplentes: number;
  temSorteio: boolean;
}

interface InscricaoHistorico {
  id: string;
  ordem: number;
  posicao: "linha" | "goleiro";
  status_pagamento: "pendente" | "pago" | "local" | "contestado";
  apelido: string;
}

interface AlocacaoHistorico {
  inscricaoId: string;
  apelido: string;
  time: "A" | "B" | "C";
  papel: "goleiro" | "linha";
}

interface HistoricoResponse {
  grupo: { id: string; nome: string; fuso: string };
  rodadas: RodadaResumo[];
  detalhe: {
    jogo: {
      id: string;
      data_hora: string;
      valor: number;
      status: string;
    };
    titulares: InscricaoHistorico[];
    suplentes: InscricaoHistorico[];
    naoPagos: Array<{ id: string; apelido: string }>;
    sorteio: {
      id: string;
      versao: number;
      status: string;
      confirmado_em: string | null;
    } | null;
    alocacoes: AlocacaoHistorico[];
  } | null;
}

const TIMES: Array<"A" | "B" | "C"> = ["A", "B", "C"];

const ESTILO_TIME: Record<
  "A" | "B" | "C",
  { header: string; badge: string; label: string }
> = {
  A: {
    header: "bg-[#03173d] text-white",
    badge: "bg-white/15 text-[#8de6ad]",
    label: "Time A",
  },
  B: {
    header: "bg-[#007a38] text-white",
    badge: "bg-white/15 text-white",
    label: "Time B",
  },
  C: {
    header: "bg-amber-600 text-white",
    badge: "bg-white/20 text-white",
    label: "Time C",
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
};

export function HistoricoClient() {
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");

  const [grupos, setGrupos] = useState<GrupoItem[]>([]);
  const [grupoId, setGrupoId] = useState(grupoIdQuery ?? "");
  const [jogoSelecionadoId, setJogoSelecionadoId] = useState<string | null>(
    null,
  );
  const [dados, setDados] = useState<HistoricoResponse | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [carregandoDetalhe, setCarregandoDetalhe] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const carregarHistorico = useCallback(
    async (
      idGrupo: string,
      jogoId?: string | null,
      signal?: AbortSignal,
    ) => {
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
        setDados(json);
        setJogoSelecionadoId(json.detalhe?.jogo.id ?? null);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setErro("Erro de conexão ao carregar o histórico.");
      } finally {
        if (!signal?.aborted) {
          setCarregando(false);
          setCarregandoDetalhe(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    let ativo = true;
    fetch("/api/grupos")
      .then((r) => r.json())
      .then((data) => {
        if (!ativo) return;
        const lista = (data.grupos ?? []) as GrupoItem[];
        setGrupos(lista);
        if (lista.length > 0) {
          const inicial =
            lista.find((g) => g.id === grupoIdQuery)?.id ?? lista[0].id;
          setGrupoId((atual) => (atual === inicial ? atual : inicial));
        } else {
          setCarregando(false);
        }
      })
      .catch(() => {
        if (ativo && !grupoIdQuery) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [grupoIdQuery]);

  useEffect(() => {
    if (!grupoId) return;
    const controller = new AbortController();
    (async () => {
      await carregarHistorico(grupoId, null, controller.signal);
    })();
    return () => {
      controller.abort();
    };
  }, [grupoId, carregarHistorico]);

  function selecionarRodada(idJogo: string) {
    if (!grupoId || idJogo === jogoSelecionadoId) return;
    setJogoSelecionadoId(idJogo);
    setCarregandoDetalhe(true);
    void carregarHistorico(grupoId, idJogo);
  }

  const fuso = dados?.grupo.fuso || "America/Sao_Paulo";
  const detalhe = dados?.detalhe ?? null;
  const rodadas = dados?.rodadas ?? [];

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href={grupoId ? `/lista?grupoId=${grupoId}` : "/lista"}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#5a6270] transition hover:text-[#03173d]"
          >
            ← Voltar para a lista atual
          </Link>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
            Histórico de rodadas
          </h1>
          <p className="text-sm text-[#5a6270]">
            {dados?.grupo.nome ? `${dados.grupo.nome} · ` : ""}
            Últimos 90 dias (somente leitura)
          </p>
        </div>

        {grupos.length > 1 && (
          <select
            value={grupoId}
            onChange={(e) => {
              setCarregando(true);
              setJogoSelecionadoId(null);
              setGrupoId(e.target.value);
            }}
            className="rounded-xl border border-[#cbd5e1] bg-white px-3.5 py-2 text-sm font-medium text-[#1a1a2e] outline-none focus:border-[#007a38]"
          >
            {grupos.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nome}
              </option>
            ))}
          </select>
        )}
      </div>

      {carregando ? (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-sm text-[#5a6270]">
          Carregando histórico...
        </div>
      ) : erro ? (
        <div className="rounded-2xl border border-red-200 bg-white p-6 text-sm text-red-700">
          {erro}
        </div>
      ) : rodadas.length === 0 ? (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-center">
          <p className="text-sm font-semibold text-[#1a1a2e]">
            Nenhuma rodada encerrada ainda
          </p>
          <p className="mt-1 text-xs text-[#5a6270]">
            Assim que os jogos forem encerrados, a lista final e os times
            sorteados ficarão disponíveis aqui por até 90 dias.
          </p>
        </div>
      ) : (
        <>
          {/* Seletor de rodadas encerradas */}
          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4">
            <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#5a6270]">
              Rodadas encerradas ({rodadas.length})
            </p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {rodadas.map((r) => {
                const selecionada = r.id === jogoSelecionadoId;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => selecionarRodada(r.id)}
                    className={`shrink-0 rounded-xl border px-3.5 py-2.5 text-left transition ${
                      selecionada
                        ? "border-[#03173d] bg-[#03173d] text-white shadow-sm"
                        : "border-[#e2e8f0] bg-[#f8fafc] text-[#1a1a2e] hover:border-[#94a3b8] hover:bg-white"
                    }`}
                  >
                    <p className="text-xs font-bold capitalize">
                      {formatarDataHoraFuso(r.data_hora, fuso)}
                    </p>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px]">
                      <span
                        className={
                          selecionada ? "text-[#c5d5e9]" : "text-[#5a6270]"
                        }
                      >
                        {r.titulares} titular(es)
                      </span>
                      {r.temSorteio && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                            selecionada
                              ? "bg-[#007a38] text-white"
                              : "bg-emerald-100 text-emerald-800"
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
              className={`space-y-5 transition-opacity ${
                carregandoDetalhe ? "opacity-60" : "opacity-100"
              }`}
            >
              {/* Resumo da rodada selecionada */}
              <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#5a6270]">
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
                  </p>
                </div>
                <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-bold text-zinc-700">
                  Encerrado
                </span>
              </section>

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
                  <div className="grid gap-4 md:grid-cols-3">
                    {TIMES.map((time) => {
                      const estilo = ESTILO_TIME[time];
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
                            className={`flex items-center justify-between px-4 py-3 ${estilo.header}`}
                          >
                            <span className="text-sm font-extrabold">
                              {estilo.label}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${estilo.badge}`}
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
                                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                                    GK
                                  </span>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Lista final de titulares */}
              <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-[#1a1a2e]">
                    Lista final · Titulares ({detalhe.titulares.length}/15)
                  </h2>
                  <span className="rounded-full bg-[#e8f4ee] px-2.5 py-0.5 text-[11px] font-semibold text-[#007a38]">
                    {
                      detalhe.titulares.filter((t) => t.posicao === "goleiro")
                        .length
                    }{" "}
                    goleiro(s)
                  </span>
                </div>

                {detalhe.titulares.length === 0 ? (
                  <p className="rounded-xl bg-[#f5f7fa] p-4 text-center text-sm text-[#5a6270]">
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
                                  : "bg-[#f1f5f9] text-[#03173d]"
                              }`}
                            >
                              {idx + 1}
                            </span>
                            <div className="flex min-w-0 items-center gap-1.5">
                              <p className="truncate text-sm font-semibold text-[#1a1a2e]">
                                {item.apelido}
                              </p>
                              {isGoleiro && (
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                                  GK
                                </span>
                              )}
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.classe}`}
                          >
                            {badge.texto}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {/* Suplentes (somente se houve) */}
              {detalhe.suplentes.length > 0 && (
                <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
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
                        <span className="text-xs capitalize text-[#5a6270]">
                          {item.posicao}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Não pagos (somente se houve) */}
              {detalhe.naoPagos.length > 0 && (
                <section className="rounded-2xl border border-red-200 bg-white p-4 sm:p-5">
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
                        <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                          Não pago
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
