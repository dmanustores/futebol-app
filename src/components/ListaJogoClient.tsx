"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { formatarDataHoraFuso } from "@/src/domain/tempo";
import { Toast } from "@/src/components/Toast";

interface GrupoItem {
  id: string;
  nome: string;
}

interface JogoAtualResponse {
  grupo: { id: string; nome: string; fuso: string };
  jogo: {
    id: string;
    data_hora: string;
    valor: number;
    status: string;
    abertura_prevista: string;
    prazo_pagamento_padrao: string;
    titulares: number;
    suplentes: number;
  } | null;
  minhaInscricao: {
    id: string;
    tipo: "titular" | "suplente";
    ordem: number;
    posicao: "linha" | "goleiro";
    forma_pagamento: string;
    status_pagamento: string;
  } | null;
  permissoes: {
    podeLiberar: boolean;
    podeInscrever: boolean;
  };
  lista?: {
    titulares: LinhaInscricao[];
    suplentes: LinhaInscricao[];
    naoPagos: LinhaInscricao[];
    permissoes?: {
      podeRemoverAdm?: boolean;
    };
  };
}

interface LinhaInscricao {
  id: string;
  ordem: number;
  tipo: "titular" | "suplente";
  posicao: "linha" | "goleiro";
  forma_pagamento: "pix" | "dinheiro" | "cartao";
  status_pagamento: "pendente" | "pago" | "local" | "contestado";
  prazo_pagamento?: string | null;
  com_advertencia?: boolean;
  apelido: string;
  nome: string;
}

const BADGE_PAGAMENTO: Record<
  LinhaInscricao["status_pagamento"],
  { texto: string; classe: string }
> = {
  pago: {
    texto: "Pago (Pix)",
    classe: "bg-emerald-100 text-emerald-800",
  },
  local: {
    texto: "No local",
    classe: "bg-blue-100 text-blue-800",
  },
  pendente: {
    texto: "Pix pendente",
    classe: "bg-amber-100 text-amber-800",
  },
  contestado: {
    texto: "Contestado",
    classe: "bg-red-100 text-red-700",
  },
};

const STATUS_JOGO_LABEL: Record<string, { texto: string; classe: string }> = {
  agendado: { texto: "Aguardando abertura", classe: "bg-zinc-100 text-zinc-700" },
  aberto: { texto: "Lista aberta", classe: "bg-emerald-100 text-emerald-800" },
  fechado: { texto: "Lista fechada (20/20)", classe: "bg-amber-100 text-amber-800" },
  sorteado: { texto: "Times sorteados", classe: "bg-blue-100 text-blue-800" },
  encerrado: { texto: "Encerrado", classe: "bg-zinc-200 text-zinc-600" },
};

export function ListaJogoClient() {
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");

  const [grupos, setGrupos] = useState<GrupoItem[]>([]);
  const [grupoId, setGrupoId] = useState(grupoIdQuery ?? "");
  const [dadosJogo, setDadosJogo] = useState<JogoAtualResponse | null>(null);
  const [titulares, setTitulares] = useState<LinhaInscricao[]>([]);
  const [suplentes, setSuplentes] = useState<LinhaInscricao[]>([]);
  const [naoPagos, setNaoPagos] = useState<LinhaInscricao[]>([]);
  const [podeRemoverAdm, setPodeRemoverAdm] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [liberando, setLiberando] = useState(false);
  const [removendoId, setRemovendoId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTipo, setToastTipo] = useState<"sucesso" | "erro">("sucesso");

  const fecharToast = useCallback(() => setToastMsg(null), []);

  const carregarTudo = useCallback(
    async (id: string, signal?: AbortSignal) => {
      try {
        const resJogo = await fetch(
          `/api/grupos/${id}/jogo-atual?incluirLista=1`,
          { signal },
        );
        const jsonJogo = (await resJogo.json()) as JogoAtualResponse & {
          erro?: string;
        };
        if (signal?.aborted) return;
        if (!resJogo.ok) {
          setToastTipo("erro");
          setToastMsg(jsonJogo.erro || "Não foi possível carregar o jogo.");
          return;
        }
        setDadosJogo(jsonJogo);

        if (jsonJogo.jogo?.id && jsonJogo.lista) {
          setTitulares(jsonJogo.lista.titulares ?? []);
          setSuplentes(jsonJogo.lista.suplentes ?? []);
          setNaoPagos(jsonJogo.lista.naoPagos ?? []);
          setPodeRemoverAdm(Boolean(jsonJogo.lista.permissoes?.podeRemoverAdm));
        } else {
          setTitulares([]);
          setSuplentes([]);
          setNaoPagos([]);
          setPodeRemoverAdm(false);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setToastTipo("erro");
        setToastMsg("Erro de conexão.");
      } finally {
        if (!signal?.aborted) {
          setCarregando(false);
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
      await carregarTudo(grupoId, controller.signal);
    })();
    return () => {
      controller.abort();
    };
  }, [grupoId, carregarTudo]);

  async function liberarLista() {
    if (!dadosJogo?.jogo?.id) return;
    setLiberando(true);
    try {
      const res = await fetch(`/api/jogos/${dadosJogo.jogo.id}/liberar`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(data.erro || "Não foi possível liberar a lista.");
        return;
      }
      setToastTipo("sucesso");
      setToastMsg("Lista liberada!");
      await carregarTudo(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setLiberando(false);
    }
  }

  async function removerInscricaoAdm(item: LinhaInscricao) {
    if (!dadosJogo?.jogo?.id) return;
    if (
      !window.confirm(
        `Remover ${item.apelido} da lista? Se for titular, o primeiro suplente sobe automaticamente.`,
      )
    ) {
      return;
    }
    setRemovendoId(item.id);
    try {
      const res = await fetch(
        `/api/jogos/${dadosJogo.jogo.id}/inscricoes/${item.id}`,
        { method: "DELETE" },
      );
      const data = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(data.erro || "Não foi possível remover a inscrição.");
        return;
      }
      setToastTipo("sucesso");
      setToastMsg(
        data.promovidos > 0
          ? `${item.apelido} removido. Suplente promovido!`
          : `${item.apelido} removido da lista.`,
      );
      await carregarTudo(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setRemovendoId(null);
    }
  }

  const jogo = dadosJogo?.jogo ?? null;
  const fuso = dadosJogo?.grupo.fuso || "America/Sao_Paulo";
  const statusInfo = jogo
    ? (STATUS_JOGO_LABEL[jogo.status] ?? {
        texto: jogo.status,
        classe: "bg-zinc-100 text-zinc-700",
      })
    : null;

  const pixPendentes = titulares.filter(
    (t) => t.status_pagamento === "pendente" || t.status_pagamento === "contestado",
  );
  const percentualTitulares = Math.min(100, Math.round((titulares.length / 15) * 100));
  const vagasTitularesLivres = Math.max(0, 15 - titulares.length);

  async function copiarListaWhatsApp() {
    if (!jogo || !dadosJogo) return;
    const linhas: string[] = [
      `⚽ *${dadosJogo.grupo.nome}*`,
      `📅 ${formatarDataHoraFuso(jogo.data_hora, fuso)}`,
      `💰 Valor: R$ ${jogo.valor.toFixed(2).replace(".", ",")}`,
      "",
      `*TITULARES (${titulares.length}/15):*`,
      ...(titulares.length === 0
        ? ["_Nenhum inscrito ainda_"]
        : titulares.map((t, i) => {
            const iconePag =
              t.status_pagamento === "pago"
                ? "✅"
                : t.status_pagamento === "local"
                  ? "💵"
                  : "⏳";
            const pos = t.posicao === "goleiro" ? " (GK)" : "";
            return `${i + 1}. ${t.apelido}${pos} ${iconePag}`;
          })),
    ];

    if (suplentes.length > 0) {
      linhas.push("", `*SUPLENTES (${suplentes.length}/5):*`);
      suplentes.forEach((s, i) => {
        const pos = s.posicao === "goleiro" ? " (GK)" : "";
        linhas.push(`${16 + i}. ${s.apelido}${pos}`);
      });
    }

    if (pixPendentes.length > 0) {
      linhas.push(
        "",
        `⏳ *Pix pendente (${pixPendentes.length}):* ${pixPendentes
          .map((p) => p.apelido)
          .join(", ")}`,
      );
    }

    if (grupoId) {
      linhas.push("", `🔗 ${window.location.origin}/lista?grupoId=${encodeURIComponent(grupoId)}`);
    }

    const texto = linhas.join("\n");
    try {
      await navigator.clipboard.writeText(texto);
      setToastTipo("sucesso");
      setToastMsg("Lista copiada! Cole no grupo do WhatsApp.");
    } catch {
      window.open(
        `https://wa.me/?text=${encodeURIComponent(texto)}`,
        "_blank",
        "noopener,noreferrer",
      );
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Toast mensagem={toastMsg} tipo={toastTipo} onFechar={fecharToast} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
            Lista do jogo
          </h1>
          {dadosJogo?.grupo && (
            <p className="text-sm text-[#5a6270]">{dadosJogo.grupo.nome}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={grupoId ? `/historico?grupoId=${grupoId}` : "/historico"}
            className="rounded-xl border border-[#e2e8f0] bg-white px-3 py-2 text-xs font-semibold text-[#5a6270] transition hover:border-[#cbd5e1] hover:text-[#1a1a2e]"
          >
            Rodadas anteriores
          </Link>

          {grupos.length > 1 && (
            <select
              value={grupoId}
              onChange={(e) => {
                setCarregando(true);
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
      </div>

      {carregando ? (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-sm text-[#5a6270]">
          Carregando lista...
        </div>
      ) : !jogo ? (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-sm text-[#5a6270]">
          Nenhum grupo ou jogo encontrado.
        </div>
      ) : (
        <>
          {/* Card Hero do jogo */}
          <section className="rounded-2xl bg-gradient-to-br from-[#03173d] via-[#06204f] to-[#0a2a5e] p-5 text-white shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#8de6ad]">
                  Próxima rodada
                </p>
                <p className="mt-1 text-lg font-extrabold capitalize tracking-tight text-white">
                  {formatarDataHoraFuso(jogo.data_hora, fuso)}
                </p>
                <p className="mt-1 text-xs text-[#c5d5e9]">
                  Valor:{" "}
                  <strong className="text-white">
                    R$ {jogo.valor.toFixed(2).replace(".", ",")}
                  </strong>{" "}
                  · 15 titulares + 5 suplentes
                </p>
              </div>
              {statusInfo && (
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${statusInfo.classe}`}
                >
                  {statusInfo.texto}
                </span>
              )}
            </div>

            <div className="mt-5 flex flex-wrap gap-2.5">
              {jogo.status === "agendado" && dadosJogo?.permissoes.podeLiberar && (
                <button
                  type="button"
                  disabled={liberando}
                  onClick={liberarLista}
                  className="rounded-xl bg-[#007a38] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#00602c] disabled:opacity-60"
                >
                  {liberando ? "Liberando..." : "Liberar lista agora"}
                </button>
              )}

              {jogo.status === "aberto" &&
                dadosJogo?.permissoes.podeInscrever &&
                !dadosJogo.minhaInscricao && (
                  <Link
                    href={`/minha-inscricao?grupoId=${grupoId}`}
                    className="rounded-xl bg-[#007a38] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#00602c]"
                  >
                    ✓ Entrar na lista
                  </Link>
                )}

              {dadosJogo?.minhaInscricao && (
                <Link
                  href={`/minha-inscricao?grupoId=${grupoId}`}
                  className="rounded-xl border border-[#8de6ad]/40 bg-[#007a38]/30 px-4 py-2.5 text-xs font-bold text-[#8de6ad] transition hover:bg-[#007a38]/50"
                >
                  Minha inscrição:{" "}
                  {dadosJogo.minhaInscricao.tipo === "titular"
                    ? `Titular #${dadosJogo.minhaInscricao.ordem}`
                    : `Suplente #${dadosJogo.minhaInscricao.ordem}`}
                </Link>
              )}

              <button
                type="button"
                onClick={copiarListaWhatsApp}
                className="rounded-xl border border-[#3c506f] bg-[#0a2a5e]/80 px-3.5 py-2.5 text-xs font-semibold text-[#c5d5e9] transition hover:bg-[#0a2a5e] hover:text-white"
              >
                Copiar p/ WhatsApp
              </button>
            </div>
          </section>

          {/* Bento Grid 2x2 de KPIs */}
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5a6270]">
                Seu status
              </p>
              <p className="mt-1.5 text-base font-extrabold text-[#1a1a2e]">
                {dadosJogo?.minhaInscricao
                  ? dadosJogo.minhaInscricao.tipo === "titular"
                    ? `Titular #${dadosJogo.minhaInscricao.ordem}`
                    : `Suplente #${dadosJogo.minhaInscricao.ordem}`
                  : "Fora da lista"}
              </p>
              <p className="mt-0.5 text-[11px] text-[#5a6270]">
                {dadosJogo?.minhaInscricao
                  ? dadosJogo.minhaInscricao.posicao === "goleiro"
                    ? "Goleiro"
                    : "Linha"
                  : jogo.status === "aberto"
                    ? "Vagas abertas"
                    : "Acompanhe abaixo"}
              </p>
            </div>

            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-3.5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5a6270]">
                  Titulares
                </p>
                <span className="text-[11px] font-bold text-[#007a38]">
                  {percentualTitulares}%
                </span>
              </div>
              <p className="mt-1.5 text-base font-extrabold text-[#1a1a2e]">
                {titulares.length}
                <span className="text-xs font-semibold text-[#5a6270]">/15</span>
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#e2e8f0]">
                <div
                  className="h-full rounded-full bg-[#007a38] transition-all"
                  style={{ width: `${percentualTitulares}%` }}
                />
              </div>
            </div>

            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5a6270]">
                Em espera
              </p>
              <p className="mt-1.5 text-base font-extrabold text-[#1a1a2e]">
                {suplentes.length}
                <span className="text-xs font-semibold text-[#5a6270]">/5</span>
              </p>
              <p className="mt-0.5 text-[11px] text-[#5a6270]">
                {vagasTitularesLivres > 0
                  ? `${vagasTitularesLivres} vaga(s) titular(es)`
                  : "Fila automática ativa"}
              </p>
            </div>

            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5a6270]">
                Pix pendente
              </p>
              {jogo.status === "agendado" || titulares.length === 0 ? (
                <>
                  <p className="mt-1.5 text-base font-extrabold text-[#5a6270]">
                    —
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5a6270]">
                    {jogo.status === "agendado"
                      ? "Aguardando abertura"
                      : "Sem inscritos ainda"}
                  </p>
                </>
              ) : (
                <>
                  <p
                    className={`mt-1.5 text-base font-extrabold ${
                      pixPendentes.length > 0
                        ? "text-amber-600"
                        : "text-[#007a38]"
                    }`}
                  >
                    {pixPendentes.length > 0 ? pixPendentes.length : "Em dia ✓"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5a6270]">
                    {pixPendentes.length > 0
                      ? "Aguardando comprovante"
                      : "Todos confirmados"}
                  </p>
                </>
              )}
            </div>
          </section>

          {/* Titulares */}
          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#1a1a2e]">
                Titulares ({titulares.length}/15)
              </h2>
              <span className="rounded-full bg-[#e8f4ee] px-2.5 py-0.5 text-[11px] font-semibold text-[#007a38]">
                {titulares.filter((t) => t.posicao === "goleiro").length} goleiro(s)
              </span>
            </div>

            {titulares.length === 0 ? (
              <p className="rounded-xl bg-[#f5f7fa] p-4 text-center text-sm text-[#5a6270]">
                Nenhum titular inscrito ainda.
              </p>
            ) : (
              <ul className="divide-y divide-[#f1f5f9]">
                {titulares.map((item, idx) => {
                  const badge = BADGE_PAGAMENTO[item.status_pagamento];
                  const isGoleiro = item.posicao === "goleiro";
                  return (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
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
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-[#1a1a2e]">
                              {item.apelido}
                            </p>
                            {isGoleiro && (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                                GK
                              </span>
                            )}
                          </div>
                          <p className="text-xs capitalize text-[#5a6270]">
                            {item.posicao}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.classe}`}
                        >
                          {badge.texto}
                        </span>
                        {podeRemoverAdm && (
                          <button
                            type="button"
                            disabled={removendoId === item.id}
                            onClick={() => removerInscricaoAdm(item)}
                            className="rounded-lg border border-red-200 px-2 py-1 text-[11px] font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                          >
                            Remover
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Suplentes */}
          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-[#1a1a2e]">
              Fila de suplentes ({suplentes.length}/5)
            </h2>
            {suplentes.length === 0 ? (
              <p className="rounded-xl bg-[#f5f7fa] p-4 text-center text-sm text-[#5a6270]">
                Nenhum suplente na fila.
              </p>
            ) : (
              <ul className="divide-y divide-[#f1f5f9]">
                {suplentes.map((item, idx) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f1f5f9] text-xs font-bold text-[#5a6270]">
                        {16 + idx}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#1a1a2e]">
                          {item.apelido}
                        </p>
                        <p className="text-xs capitalize text-[#5a6270]">
                          {item.posicao}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {item.com_advertencia && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          Advertência
                        </span>
                      )}
                      {Boolean(item.prazo_pagamento) &&
                        item.status_pagamento === "pendente" && (
                          <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                            Não pago
                          </span>
                        )}
                      <span className="rounded-full bg-[#f1f5f9] px-2.5 py-0.5 text-[11px] font-semibold text-[#5a6270]">
                        Suplente #{idx + 1}
                      </span>
                      {podeRemoverAdm && (
                        <button
                          type="button"
                          disabled={removendoId === item.id}
                          onClick={() => removerInscricaoAdm(item)}
                          className="rounded-lg border border-red-200 px-2 py-1 text-[11px] font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                        >
                          Remover
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Não pagos */}
          {naoPagos.length > 0 && (
            <section className="rounded-2xl border border-red-200 bg-white p-4 sm:p-5">
              <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-red-700">
                Não pagos ({naoPagos.length})
              </h2>
              <ul className="divide-y divide-[#f1f5f9]">
                {naoPagos.map((item) => (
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
        </>
      )}
    </div>
  );
}
