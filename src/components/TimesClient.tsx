"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Check,
  CheckCircle2,
  Copy,
  MessageCircle,
  Shuffle,
  SlidersHorizontal,
} from "lucide-react";
import { AppLoader } from "@/src/components/AppLoader";
import { lerGrupoSalvo } from "@/src/components/GrupoSeletorTopo";
import { PageContainer } from "@/src/components/PageContainer";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import { formatarDataHoraFuso } from "@/src/domain/tempo";

interface GrupoItem {
  id: string;
  nome: string;
}

interface AlocacaoPublica {
  inscricaoId: string;
  membroId: string;
  apelido: string;
  time: "A" | "B" | "C";
  papel: "goleiro" | "linha";
}

interface SorteioResumoItem {
  id: string;
  versao: number;
  tipo: "automatico" | "manual";
  status: "rascunho" | "confirmado" | "desatualizado" | "substituido";
  indice_repeticao: number;
  penalidade_total: number;
}

interface TimesData {
  jogoId: string;
  grupoNome: string;
  fuso: string;
  jogoDataHora: string;
  podeGestao: boolean;
  sorteios?: SorteioResumoItem[];
  sorteio: {
    id: string;
    versao: number;
    status: string;
    confirmado_em: string | null;
  } | null;
  alocacoes: AlocacaoPublica[];
}

export function TimesClient() {
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");

  const [grupos, setGrupos] = useState<GrupoItem[]>([]);
  const [grupoId, setGrupoId] = useState("");
  const [dados, setDados] = useState<TimesData | null>(null);
  const [carregando, setCarregando] = useState(true);

  const [trocandoSorteio, setTrocandoSorteio] = useState(false);

  const carregar = useCallback(async (idGrupo: string, sorteioId?: string) => {
    try {
      const resJogo = await fetch(`/api/grupos/${idGrupo}/jogo-atual`);
      const jsonJogo = await resJogo.json();
      if (!resJogo.ok || !jsonJogo.jogo?.id) {
        setDados(null);
        return;
      }

      const querySort = sorteioId
        ? `?sorteioId=${encodeURIComponent(sorteioId)}`
        : "";
      const resSort = await fetch(
        `/api/jogos/${jsonJogo.jogo.id}/sorteio-atual${querySort}`,
      );
      const jsonSort = await resSort.json();
      setDados({
        jogoId: jsonJogo.jogo.id,
        grupoNome: jsonJogo.grupo?.nome ?? "",
        fuso: jsonJogo.grupo?.fuso || "America/Sao_Paulo",
        jogoDataHora: jsonJogo.jogo.data_hora,
        podeGestao: Boolean(jsonSort.permissoes?.podeGestao),
        sorteios: jsonSort.sorteios ?? undefined,
        sorteio: jsonSort.sorteio ?? null,
        alocacoes: jsonSort.alocacoes ?? [],
      });
    } finally {
      setCarregando(false);
    }
  }, []);

  async function selecionarSorteio(sorteioId: string) {
    if (!dados?.jogoId || trocandoSorteio || sorteioId === dados.sorteio?.id) {
      return;
    }
    setTrocandoSorteio(true);
    try {
      const resSort = await fetch(
        `/api/jogos/${dados.jogoId}/sorteio-atual?sorteioId=${encodeURIComponent(sorteioId)}`,
      );
      const jsonSort = await resSort.json();
      if (!resSort.ok) return;
      setDados((prev) =>
        prev
          ? {
              ...prev,
              sorteios: jsonSort.sorteios ?? prev.sorteios,
              sorteio: jsonSort.sorteio ?? null,
              alocacoes: jsonSort.alocacoes ?? [],
            }
          : prev,
      );
    } finally {
      setTrocandoSorteio(false);
    }
  }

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
    let ativo = true;
    (async () => {
      await carregar(grupoId);
      if (!ativo) return;
    })();
    return () => {
      ativo = false;
    };
  }, [grupoId, carregar]);

  const times: Array<"A" | "B" | "C"> = ["A", "B", "C"];
  const [copiado, setCopiado] = useState(false);

  const ESTILO_TIME: Record<
    "A" | "B" | "C",
    { header: string; badge: string; label: string }
  > = {
    A: {
      header: "bg-[#021849] text-white",
      badge: "bg-white/15 text-[#38c6ff]",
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
  };

  function montarTextoTimesWhatsapp(): string {
    if (!dados?.sorteio) return "";
    const linhas: string[] = [
      `⚽ *TIMES SORTEADOS — ${dados.grupoNome}*`,
      `📅 ${formatarDataHoraFuso(dados.jogoDataHora, dados.fuso)}`,
    ];

    for (const letra of times) {
      const jogadores = dados.alocacoes
        .filter((a) => a.time === letra)
        .sort((a, b) =>
          a.papel === b.papel ? 0 : a.papel === "goleiro" ? -1 : 1,
        );
      linhas.push("", `*Time ${letra}:*`);
      jogadores.forEach((j) => {
        linhas.push(
          j.papel === "goleiro" ? `🧤 ${j.apelido} (Goleiro)` : `• ${j.apelido}`,
        );
      });
    }

    if (grupoId && typeof window !== "undefined") {
      linhas.push(
        "",
        `🔗 ${window.location.origin}/times?grupoId=${encodeURIComponent(grupoId)}`,
      );
    }

    return linhas.join("\n");
  }

  const textoWhatsapp = dados?.sorteio ? montarTextoTimesWhatsapp() : "";
  const urlWhatsapp = textoWhatsapp
    ? `https://wa.me/?text=${encodeURIComponent(textoWhatsapp)}`
    : "#";

  async function copiarTimesTexto() {
    if (!textoWhatsapp) return;
    try {
      await navigator.clipboard.writeText(textoWhatsapp);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      window.open(urlWhatsapp, "_blank", "noopener,noreferrer");
    }
  }

  return (
    <PageContainer variante="padrao" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
            Times sorteados
          </h1>
          {dados && (
            <p className="text-sm capitalize text-[#5a6270]">
              {dados.grupoNome} ·{" "}
              {formatarDataHoraFuso(dados.jogoDataHora, dados.fuso)}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={
              grupoId
                ? `/partidas?aba=historico&grupoId=${grupoId}`
                : "/partidas?aba=historico"
            }
            className="inline-flex min-h-11 items-center rounded-xl border border-[#e2e8f0] bg-white px-3 py-2 text-xs font-semibold text-[#5a6270] transition hover:border-[#cbd5e1] hover:text-[#1a1a2e]"
          >
            Rodadas anteriores
          </Link>

          {dados?.sorteio && (
            <>
              <a
                href={urlWhatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700"
              >
                <MessageCircle
                  size={ICON_SIZE.sm}
                  strokeWidth={ICON_STROKE}
                  className="shrink-0"
                  aria-hidden="true"
                />
                <span>Compartilhar no WhatsApp</span>
              </a>
              <button
                type="button"
                onClick={copiarTimesTexto}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#e2e8f0] bg-white px-3 py-2 text-xs font-semibold text-[#5a6270] transition hover:border-[#cbd5e1] hover:text-[#1a1a2e]"
              >
                {copiado ? (
                  <Check
                    size={ICON_SIZE.sm}
                    strokeWidth={ICON_STROKE}
                    className="shrink-0"
                    aria-hidden="true"
                  />
                ) : (
                  <Copy
                    size={ICON_SIZE.sm}
                    strokeWidth={ICON_STROKE}
                    className="shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span>{copiado ? "Copiado!" : "Copiar"}</span>
              </button>
            </>
          )}

          {grupos.length > 1 && (
            <select
              value={grupoId}
              onChange={(e) => {
                setCarregando(true);
                setGrupoId(e.target.value);
              }}
              className="rounded-xl border border-[#cbd5e1] bg-white px-3.5 py-2 text-sm font-medium text-[#1a1a2e] outline-none focus:border-[#0066e6]"
            >
              {grupos.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nome}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {carregando ? (
        <AppLoader mensagem="Carregando times sorteados..." />
      ) : !dados?.sorteio ? (
        <div className="space-y-3 rounded-2xl border border-[#e2e8f0] bg-white p-8 text-center">
          <p className="text-base font-bold text-[#1a1a2e]">
            Sorteio ainda não confirmado
          </p>
          <p className="text-sm text-[#5a6270]">
            {dados?.podeGestao
              ? "Realize e confirme o sorteio em Gestão → Sorteio para publicar os 3 times da rodada."
              : "Assim que o ADM ou FISCAL confirmar o sorteio da rodada, os 3 times aparecerão aqui."}
          </p>
          {dados?.podeGestao && (
            <div className="pt-1">
              <Link
                href={
                  grupoId
                    ? `/gestao/sorteio?grupoId=${grupoId}`
                    : "/gestao/sorteio"
                }
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0066e6] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd]"
              >
                Ir para Gestão → Sorteio
              </Link>
            </div>
          )}
        </div>
      ) : (
        <>
          {dados.sorteio.status === "rascunho" && dados.podeGestao && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-4 py-3 text-xs font-semibold text-[#021849]">
              <span>
                Rascunho de sorteio aguardando confirmação. Os jogadores ainda
                não veem estes times.
              </span>
              <Link
                href={
                  grupoId
                    ? `/gestao/sorteio?grupoId=${grupoId}`
                    : "/gestao/sorteio"
                }
                className="inline-flex min-h-9 items-center rounded-lg bg-[#0066e6] px-3 text-xs font-bold text-white transition hover:bg-[#0052bd]"
              >
                Revisar e confirmar
              </Link>
            </div>
          )}

          {dados.sorteio.status === "desatualizado" && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
              <span>
                Sorteio desatualizado: houve alteração na lista de titulares
                após a confirmação. Aguarde o ajuste do FISCAL ou ADM.
              </span>
              {dados.podeGestao && (
                <Link
                  href={
                    grupoId
                      ? `/gestao/sorteio?grupoId=${grupoId}`
                      : "/gestao/sorteio"
                  }
                  className="inline-flex min-h-9 items-center rounded-lg bg-amber-700 px-3 text-xs font-bold text-white transition hover:bg-amber-800"
                >
                  Ajustar em Gestão → Sorteio
                </Link>
              )}
            </div>
          )}

          {dados.podeGestao &&
            dados.sorteios &&
            dados.sorteios.length > 0 &&
            (() => {
              const sorteiosAuto = dados.sorteios.filter(
                (s) => s.tipo === "automatico",
              );
              const sorteiosManuais = dados.sorteios.filter(
                (s) => s.tipo === "manual",
              );

              function renderCardSorteio(
                item: SorteioResumoItem,
                titulo: string,
                ehManual: boolean,
              ) {
                const selecionado = item.id === dados?.sorteio?.id;
                const aprovado = item.status === "confirmado";
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={trocandoSorteio}
                    onClick={() => void selecionarSorteio(item.id)}
                    aria-pressed={selecionado}
                    className={`group relative flex flex-col justify-between gap-3 rounded-2xl border p-4 text-left transition active:scale-[0.98] disabled:opacity-60 ${
                      selecionado
                        ? "border-[#0066e6] bg-[#e8f4ff]/70 ring-2 ring-[#0066e6]/25 dark:bg-[#0066e6]/15"
                        : "border-[#e2e8f0] bg-white hover:border-[#cbd5e1]"
                    }`}
                  >
                    <div className="flex w-full items-start justify-between gap-2">
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                          selecionado
                            ? "bg-[#0066e6] text-white"
                            : ehManual
                              ? "bg-[#f1f5f9] text-[#021849]"
                              : "bg-[#e8f4ff] text-[#0066e6]"
                        }`}
                      >
                        {ehManual ? (
                          <SlidersHorizontal
                            size={ICON_SIZE.md}
                            strokeWidth={ICON_STROKE}
                            aria-hidden="true"
                          />
                        ) : (
                          <Shuffle
                            size={ICON_SIZE.md}
                            strokeWidth={ICON_STROKE}
                            aria-hidden="true"
                          />
                        )}
                      </span>

                      {aprovado ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[0.6875rem] font-bold text-emerald-800">
                          <CheckCircle2 size={12} aria-hidden="true" />
                          Aprovado
                        </span>
                      ) : selecionado ? (
                        <span className="rounded-full bg-[#0066e6] px-2 py-0.5 text-[0.6875rem] font-bold text-white">
                          Selecionado
                        </span>
                      ) : (
                        <span className="text-xs font-bold text-[#475569] transition group-hover:translate-x-0.5 group-hover:text-[#0066e6]">
                          →
                        </span>
                      )}
                    </div>

                    <div className="min-w-0">
                      <p className="text-sm leading-snug font-extrabold text-[#1a1a2e]">
                        {titulo}
                      </p>
                      <p className="mt-0.5 text-xs leading-snug text-[#5a6270]">
                        {aprovado
                          ? "Sorteio publicado"
                          : "Toque para ver os times"}
                      </p>
                    </div>
                  </button>
                );
              }

              return (
                <section className="space-y-3">
                  {sorteiosAuto.length > 0 && (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {sorteiosAuto.map((item, idx) =>
                        renderCardSorteio(item, `Sorteio ${idx + 1}`, false),
                      )}
                    </div>
                  )}

                  {sorteiosManuais.length > 0 && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {sorteiosManuais.map((item, idx) =>
                        renderCardSorteio(
                          item,
                          sorteiosManuais.length > 1
                            ? `Sorteio Manual #${idx + 1}`
                            : "Sorteio Manual",
                          true,
                        ),
                      )}
                    </div>
                  )}
                </section>
              );
            })()}

          {/* Empilhados no celular, 3 colunas no computador */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {times.map((letra) => {
              const estilo = ESTILO_TIME[letra];
              const jogadores = dados.alocacoes
                .filter((a) => a.time === letra)
                .sort((a, b) =>
                  a.papel === b.papel ? 0 : a.papel === "goleiro" ? -1 : 1,
                );

              return (
                <section
                  key={letra}
                  className="overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white shadow-sm"
                >
                  <div
                    className={`flex items-center justify-between px-4 py-3 ${estilo.header}`}
                  >
                    <h2 className="text-base font-extrabold tracking-tight">
                      {estilo.label}
                    </h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${estilo.badge}`}
                    >
                      {jogadores.length} jogadores
                    </span>
                  </div>
                  <ul className="divide-y divide-[#f1f5f9] p-4">
                    {jogadores.map((j) => (
                      <li
                        key={j.inscricaoId}
                        className="flex items-center justify-between py-2 text-sm first:pt-0 last:pb-0"
                      >
                        <span className="font-semibold text-[#1a1a2e]">
                          {j.apelido}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[0.6875rem] font-bold uppercase ${
                            j.papel === "goleiro"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-[#f1f5f9] text-[#5a6270]"
                          }`}
                        >
                          {j.papel === "goleiro" ? "Goleiro" : "Linha"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}
    </PageContainer>
  );
}
