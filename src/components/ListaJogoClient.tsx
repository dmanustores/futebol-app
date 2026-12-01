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
}

interface LinhaInscricao {
  id: string;
  ordem: number;
  tipo: "titular" | "suplente";
  posicao: "linha" | "goleiro";
  forma_pagamento: "pix" | "dinheiro" | "cartao";
  status_pagamento: "pendente" | "pago" | "local" | "contestado";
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
  const [grupoId, setGrupoId] = useState("");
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

  const carregarTudo = useCallback(async (id: string) => {
    try {
      const resJogo = await fetch(`/api/grupos/${id}/jogo-atual`);
      const jsonJogo = (await resJogo.json()) as JogoAtualResponse & {
        erro?: string;
      };
      if (!resJogo.ok) {
        setToastTipo("erro");
        setToastMsg(jsonJogo.erro || "Não foi possível carregar o jogo.");
        return;
      }
      setDadosJogo(jsonJogo);

      if (jsonJogo.jogo?.id) {
        const resLista = await fetch(`/api/jogos/${jsonJogo.jogo.id}/lista`);
        const jsonLista = await resLista.json();
        if (resLista.ok) {
          setTitulares(jsonLista.titulares ?? []);
          setSuplentes(jsonLista.suplentes ?? []);
          setNaoPagos(jsonLista.naoPagos ?? []);
          setPodeRemoverAdm(Boolean(jsonLista.permissoes?.podeRemoverAdm));
        }
      } else {
        setTitulares([]);
        setSuplentes([]);
        setNaoPagos([]);
      }
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setCarregando(false);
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
          const inicial =
            lista.find((g) => g.id === grupoIdQuery)?.id ?? lista[0].id;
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
      await carregarTudo(grupoId);
      if (!ativo) return;
    })();
    return () => {
      ativo = false;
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

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Toast mensagem={toastMsg} tipo={toastTipo} onFechar={fecharToast} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">Lista do jogo</h1>
          {dadosJogo?.grupo && (
            <p className="text-sm text-zinc-500">{dadosJogo.grupo.nome}</p>
          )}
        </div>

        {grupos.length > 1 && (
          <select
            value={grupoId}
            onChange={(e) => {
              setCarregando(true);
              setGrupoId(e.target.value);
            }}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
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
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 text-sm text-zinc-500">
          Carregando lista...
        </div>
      ) : !jogo ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 text-sm text-zinc-500">
          Nenhum grupo ou jogo encontrado.
        </div>
      ) : (
        <>
          {/* Cabeçalho do jogo */}
          <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-base font-semibold capitalize text-zinc-900">
                  {formatarDataHoraFuso(jogo.data_hora, fuso)}
                </p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Valor: R$ {jogo.valor.toFixed(2).replace(".", ",")} · Titulares{" "}
                  <strong>{titulares.length}/15</strong> · Suplentes{" "}
                  <strong>{suplentes.length}/5</strong>
                </p>
              </div>
              {statusInfo && (
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${statusInfo.classe}`}
                >
                  {statusInfo.texto}
                </span>
              )}
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {jogo.status === "agendado" && dadosJogo?.permissoes.podeLiberar && (
                <button
                  type="button"
                  disabled={liberando}
                  onClick={liberarLista}
                  className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {liberando ? "Liberando..." : "Liberar lista agora"}
                </button>
              )}

              {jogo.status === "aberto" &&
                dadosJogo?.permissoes.podeInscrever &&
                !dadosJogo.minhaInscricao && (
                  <Link
                    href={`/minha-inscricao?grupoId=${grupoId}`}
                    className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Entrar na lista
                  </Link>
                )}

              {dadosJogo?.minhaInscricao && (
                <Link
                  href={`/minha-inscricao?grupoId=${grupoId}`}
                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800"
                >
                  Você é{" "}
                  {dadosJogo.minhaInscricao.tipo === "titular"
                    ? `Titular #${dadosJogo.minhaInscricao.ordem}`
                    : `Suplente #${dadosJogo.minhaInscricao.ordem}`}
                </Link>
              )}
            </div>
          </section>

          {/* Titulares */}
          <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-700">
                Titulares ({titulares.length}/15)
              </h2>
            </div>

            {titulares.length === 0 ? (
              <p className="text-sm text-zinc-500">
                Nenhum titular inscrito ainda.
              </p>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {titulares.map((item, idx) => {
                  const badge = BADGE_PAGAMENTO[item.status_pagamento];
                  return (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="w-6 shrink-0 text-xs font-semibold text-zinc-400">
                          {idx + 1}.
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-zinc-900">
                            {item.apelido}
                          </p>
                          <p className="text-xs capitalize text-zinc-500">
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
                            className="rounded-md border border-zinc-200 px-2 py-0.5 text-[11px] font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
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
          <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-700">
              Suplentes ({suplentes.length}/5)
            </h2>
            {suplentes.length === 0 ? (
              <p className="text-sm text-zinc-500">Nenhum suplente na fila.</p>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {suplentes.map((item, idx) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="w-6 shrink-0 text-xs font-semibold text-zinc-400">
                        {16 + idx}.
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-zinc-900">
                          {item.apelido}
                        </p>
                        <p className="text-xs capitalize text-zinc-500">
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
                      <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600">
                        Suplente #{idx + 1}
                      </span>
                      {podeRemoverAdm && (
                        <button
                          type="button"
                          disabled={removendoId === item.id}
                          onClick={() => removerInscricaoAdm(item)}
                          className="rounded-md border border-zinc-200 px-2 py-0.5 text-[11px] font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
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
            <section className="rounded-2xl border border-red-200 bg-white p-4 shadow-sm sm:p-5">
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-red-700">
                Não pagos ({naoPagos.length})
              </h2>
              <ul className="divide-y divide-zinc-100">
                {naoPagos.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between py-2 text-sm text-zinc-700 first:pt-0 last:pb-0"
                  >
                    <span>{item.apelido}</span>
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
