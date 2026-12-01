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
  membro: {
    id: string;
    apelido: string;
    posicao: "linha" | "goleiro";
  } | null;
  minhaInscricao: {
    id: string;
    tipo: "titular" | "suplente";
    ordem: number;
    posicao: "linha" | "goleiro";
    forma_pagamento: "pix" | "dinheiro" | "cartao";
    status_pagamento: string;
    prazo_pagamento: string | null;
    promovido_em?: string | null;
    com_advertencia?: boolean;
  } | null;
  permissoes: {
    podeLiberar: boolean;
    podeInscrever: boolean;
    podeCancelar?: boolean;
  };
}

const OPCOES_PAGAMENTO: Array<{
  valor: "pix" | "dinheiro" | "cartao";
  titulo: string;
  descricao: string;
}> = [
  {
    valor: "pix",
    titulo: "Pix",
    descricao: "Enviar comprovante até o prazo de pagamento",
  },
  {
    valor: "dinheiro",
    titulo: "Dinheiro no local",
    descricao: "Confirmado automaticamente para pagar na hora",
  },
  {
    valor: "cartao",
    titulo: "Cartão no local",
    descricao: "Confirmado automaticamente para pagar na hora",
  },
];

export function MinhaInscricaoClient() {
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");

  const [grupos, setGrupos] = useState<GrupoItem[]>([]);
  const [grupoId, setGrupoId] = useState("");
  const [dados, setDados] = useState<JogoAtualResponse | null>(null);
  const [formaPagamento, setFormaPagamento] = useState<
    "pix" | "dinheiro" | "cartao"
  >("pix");
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTipo, setToastTipo] = useState<"sucesso" | "erro">("sucesso");

  const fecharToast = useCallback(() => setToastMsg(null), []);

  const carregar = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/grupos/${id}/jogo-atual`);
      const json = (await res.json()) as JogoAtualResponse & { erro?: string };
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível carregar o jogo.");
        return;
      }
      setDados(json);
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
      await carregar(grupoId);
      if (!ativo) return;
    })();
    return () => {
      ativo = false;
    };
  }, [grupoId, carregar]);

  async function confirmarInscricao() {
    if (!dados?.jogo?.id) return;
    setEnviando(true);
    try {
      const res = await fetch(`/api/jogos/${dados.jogo.id}/inscricoes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ forma_pagamento: formaPagamento }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível concluir sua inscrição.");
        await carregar(grupoId);
        return;
      }
      const rotulo =
        json.inscricao?.tipo === "titular"
          ? `Inscrito como Titular #${json.inscricao.ordem}!`
          : `Inscrito como Suplente #${json.inscricao?.ordem}!`;
      setToastTipo("sucesso");
      setToastMsg(rotulo);
      await carregar(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setEnviando(false);
    }
  }

  async function liberarLista() {
    if (!dados?.jogo?.id) return;
    setEnviando(true);
    try {
      const res = await fetch(`/api/jogos/${dados.jogo.id}/liberar`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível liberar a lista.");
        return;
      }
      setToastTipo("sucesso");
      setToastMsg("Lista liberada!");
      await carregar(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setEnviando(false);
    }
  }

  async function cancelarInscricao() {
    if (!dados?.jogo?.id) return;
    if (!window.confirm("Tem certeza que deseja cancelar sua inscrição?")) {
      return;
    }
    setEnviando(true);
    try {
      const res = await fetch(`/api/jogos/${dados.jogo.id}/inscricoes/minha`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível cancelar sua inscrição.");
        return;
      }
      setToastTipo("sucesso");
      setToastMsg("Inscrição cancelada.");
      await carregar(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setEnviando(false);
    }
  }

  const jogo = dados?.jogo ?? null;
  const fuso = dados?.grupo.fuso || "America/Sao_Paulo";
  const inscricao = dados?.minhaInscricao ?? null;

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <Toast mensagem={toastMsg} tipo={toastTipo} onFechar={fecharToast} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">Minha inscrição</h1>
          {dados?.grupo && (
            <p className="text-sm text-zinc-500">{dados.grupo.nome}</p>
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
          Carregando...
        </div>
      ) : !jogo ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 text-sm text-zinc-500">
          Nenhum jogo encontrado para este grupo.
        </div>
      ) : (
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm space-y-4">
          <div className="border-b border-zinc-100 pb-3">
            <p className="text-base font-semibold capitalize text-zinc-900">
              {formatarDataHoraFuso(jogo.data_hora, fuso)}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">
              Valor: R$ {jogo.valor.toFixed(2).replace(".", ",")} · Vagas:{" "}
              {jogo.titulares}/15 titulares, {jogo.suplentes}/5 suplentes
            </p>
          </div>

          {!dados?.permissoes.podeInscrever ? (
            <p className="text-sm text-zinc-600">
              Você está visualizando este grupo como Superadmin, sem cadastro de
              jogador nele. Para jogar, entre pelo link de convite do grupo.
            </p>
          ) : inscricao ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <p className="text-sm font-semibold text-emerald-900">
                  Você está na lista como{" "}
                  {inscricao.tipo === "titular"
                    ? `Titular #${inscricao.ordem}`
                    : `Suplente #${inscricao.ordem}`}
                </p>
                <p className="mt-1 text-xs text-emerald-800">
                  Posição travada:{" "}
                  <span className="font-semibold capitalize">
                    {inscricao.posicao}
                  </span>{" "}
                  · Pagamento:{" "}
                  <span className="font-semibold uppercase">
                    {inscricao.forma_pagamento}
                  </span>{" "}
                  ({inscricao.status_pagamento === "local"
                    ? "Pagamento no local"
                    : inscricao.status_pagamento === "pago"
                      ? "Pago"
                      : "Pendente"})
                </p>
                {inscricao.prazo_pagamento &&
                  inscricao.status_pagamento === "pendente" && (
                    <p className="mt-1 text-xs text-emerald-800">
                      Prazo de pagamento:{" "}
                      {formatarDataHoraFuso(inscricao.prazo_pagamento, fuso)}
                    </p>
                  )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <Link
                  href={`/lista?grupoId=${grupoId}`}
                  className="text-xs font-semibold text-emerald-700 hover:underline"
                >
                  Ver lista completa →
                </Link>

                {dados.permissoes.podeCancelar ? (
                  <button
                    type="button"
                    disabled={enviando}
                    onClick={cancelarInscricao}
                    className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                  >
                    {enviando ? "Cancelando..." : "Cancelar minha inscrição"}
                  </button>
                ) : (
                  <span className="text-xs text-zinc-500">
                    Prazo para cancelar encerrado. Fale com o ADM.
                  </span>
                )}
              </div>
            </div>
          ) : jogo.status === "agendado" ? (
            <div className="space-y-3">
              <p className="text-sm text-zinc-600">
                A lista ainda não abriu. Abertura prevista:{" "}
                <strong className="capitalize text-zinc-900">
                  {formatarDataHoraFuso(jogo.abertura_prevista, fuso)}
                </strong>
                .
              </p>
              {dados.permissoes.podeLiberar && (
                <button
                  type="button"
                  disabled={enviando}
                  onClick={liberarLista}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {enviando ? "Liberando..." : "Liberar lista agora"}
                </button>
              )}
            </div>
          ) : jogo.status !== "aberto" ? (
            <p className="text-sm text-zinc-600">
              A lista está fechada no momento ({jogo.titulares + jogo.suplentes}
              /20 inscritos).
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-xl bg-zinc-50 px-3.5 py-2.5 text-xs">
                <span className="text-zinc-600">
                  Sua posição atual:{" "}
                  <strong className="capitalize text-zinc-900">
                    {dados.membro?.posicao}
                  </strong>
                </span>
                <Link
                  href="/perfil"
                  className="font-semibold text-emerald-700 hover:underline"
                >
                  Trocar antes de entrar
                </Link>
              </div>

              <div>
                <p className="mb-2 text-sm font-medium text-zinc-800">
                  Escolha a forma de pagamento
                </p>
                <div className="space-y-2">
                  {OPCOES_PAGAMENTO.map((op) => {
                    const ativo = formaPagamento === op.valor;
                    return (
                      <button
                        key={op.valor}
                        type="button"
                        onClick={() => setFormaPagamento(op.valor)}
                        className={`w-full rounded-xl border p-3 text-left transition ${
                          ativo
                            ? "border-emerald-600 bg-emerald-50"
                            : "border-zinc-200 bg-white hover:bg-zinc-50"
                        }`}
                      >
                        <p className="text-sm font-semibold text-zinc-900">
                          {op.titulo}
                        </p>
                        <p className="text-xs text-zinc-500">{op.descricao}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                disabled={enviando}
                onClick={confirmarInscricao}
                className="w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {enviando ? "Inscrevendo..." : "Confirmar inscrição"}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
