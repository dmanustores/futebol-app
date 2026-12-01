"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { formatarDataHoraFuso } from "@/src/domain/tempo";
import { Toast } from "@/src/components/Toast";

interface GrupoItem {
  id: string;
  nome: string;
  papel_adm: boolean;
  papel_fiscal: boolean;
}

interface PagamentoItem {
  id: string;
  valor: number;
  codigo_transacao: string;
  data_hora_pix: string;
  arquivo_disponivel: boolean;
  comprovante_url: string | null;
  contestado: boolean;
  motivo_contestacao: string | null;
  estornado: boolean;
  motivo_estorno: string | null;
  apelido: string;
  nome: string;
}

interface FinanceiroResponse {
  jogo: { id: string; data_hora: string; valor: number; status: string };
  resumo: {
    totalPixArrecadado: number;
    totalLocalPrevisto: number;
    totalEstornado: number;
    quantidadePagosPix: number;
    quantidadeLocal: number;
    quantidadePendentes: number;
    quantidadeContestados: number;
  };
  pagamentos: PagamentoItem[];
  permissoes: { podeGerenciarAdm: boolean };
}

function real(v: number): string {
  return `R$ ${v.toFixed(2).replace(".", ",")}`;
}

export function FinanceiroGestaoClient() {
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");

  const [grupos, setGrupos] = useState<GrupoItem[]>([]);
  const [grupoId, setGrupoId] = useState("");
  const [fuso, setFuso] = useState("America/Sao_Paulo");
  const [dados, setDados] = useState<FinanceiroResponse | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [acaoId, setAcaoId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTipo, setToastTipo] = useState<"sucesso" | "erro">("sucesso");

  const fecharToast = useCallback(() => setToastMsg(null), []);

  const carregar = useCallback(async (idGrupo: string) => {
    try {
      const resJogo = await fetch(`/api/grupos/${idGrupo}/jogo-atual`);
      const jsonJogo = await resJogo.json();
      if (!resJogo.ok || !jsonJogo.jogo?.id) {
        setDados(null);
        return;
      }
      setFuso(jsonJogo.grupo?.fuso || "America/Sao_Paulo");

      const resFin = await fetch(`/api/jogos/${jsonJogo.jogo.id}/financeiro`);
      const jsonFin = await resFin.json();
      if (!resFin.ok) {
        setToastTipo("erro");
        setToastMsg(jsonFin.erro || "Erro ao carregar financeiro.");
        return;
      }
      setDados(jsonFin as FinanceiroResponse);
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
        const lista = ((data.grupos ?? []) as GrupoItem[]).filter(
          (g) => g.papel_adm || g.papel_fiscal,
        );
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

  async function contestar(p: PagamentoItem) {
    const motivo = window.prompt(
      `Motivo da contestação do Pix de ${p.apelido}:`,
    );
    if (!motivo || motivo.trim().length < 3) return;

    setAcaoId(p.id);
    try {
      const res = await fetch(`/api/pagamentos/${p.id}/contestar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ motivo: motivo.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível contestar.");
        return;
      }
      setToastTipo("sucesso");
      setToastMsg("Comprovante contestado.");
      await carregar(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setAcaoId(null);
    }
  }

  async function estornar(p: PagamentoItem) {
    const motivo = window.prompt(
      `Motivo do estorno para ${p.apelido} (apenas registro no histórico):`,
    );
    if (!motivo || motivo.trim().length < 3) return;

    setAcaoId(p.id);
    try {
      const res = await fetch(`/api/pagamentos/${p.id}/estornar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ motivo: motivo.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível registrar estorno.");
        return;
      }
      setToastTipo("sucesso");
      setToastMsg("Estorno registrado no histórico.");
      await carregar(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setAcaoId(null);
    }
  }

  return (
    <div className="space-y-6">
      <Toast mensagem={toastMsg} tipo={toastTipo} onFechar={fecharToast} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">Financeiro</h1>
          <p className="text-sm text-zinc-500">
            Comprovantes Pix, contestação e registro de estornos do jogo atual.
          </p>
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
        <p className="text-sm text-zinc-500">Carregando...</p>
      ) : !dados ? (
        <p className="text-sm text-zinc-500">Nenhum jogo encontrado.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-zinc-200 bg-white p-3.5 shadow-sm">
              <p className="text-xs text-zinc-500">Pix arrecadado</p>
              <p className="mt-1 text-lg font-bold text-emerald-700">
                {real(dados.resumo.totalPixArrecadado)}
              </p>
              <p className="text-[11px] text-zinc-500">
                {dados.resumo.quantidadePagosPix} pago(s)
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-white p-3.5 shadow-sm">
              <p className="text-xs text-zinc-500">No local</p>
              <p className="mt-1 text-lg font-bold text-blue-700">
                {real(dados.resumo.totalLocalPrevisto)}
              </p>
              <p className="text-[11px] text-zinc-500">
                {dados.resumo.quantidadeLocal} titular(es)
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-white p-3.5 shadow-sm">
              <p className="text-xs text-zinc-500">Pendentes / Contest.</p>
              <p className="mt-1 text-lg font-bold text-amber-700">
                {dados.resumo.quantidadePendentes} /{" "}
                {dados.resumo.quantidadeContestados}
              </p>
              <p className="text-[11px] text-zinc-500">titulares</p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-white p-3.5 shadow-sm">
              <p className="text-xs text-zinc-500">Estornados</p>
              <p className="mt-1 text-lg font-bold text-zinc-800">
                {real(dados.resumo.totalEstornado)}
              </p>
              <p className="text-[11px] text-zinc-500">histórico</p>
            </div>
          </div>

          <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-700">
              Comprovantes Pix enviados ({dados.pagamentos.length})
            </h2>

            {dados.pagamentos.length === 0 ? (
              <p className="text-sm text-zinc-500">
                Nenhum comprovante Pix enviado neste jogo ainda.
              </p>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {dados.pagamentos.map((p) => (
                  <li
                    key={p.id}
                    className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-zinc-900">
                        {p.apelido}{" "}
                        <span className="font-normal text-zinc-500">
                          · {real(p.valor)}
                        </span>
                      </p>
                      <p className="text-xs text-zinc-600">
                        Código: <code>{p.codigo_transacao}</code> ·{" "}
                        {formatarDataHoraFuso(p.data_hora_pix, fuso)}
                      </p>
                      {p.contestado && (
                        <p className="text-xs font-medium text-red-700">
                          Contestado: {p.motivo_contestacao}
                        </p>
                      )}
                      {p.estornado && (
                        <p className="text-xs font-medium text-amber-700">
                          Estornado: {p.motivo_estorno}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {p.comprovante_url ? (
                        <a
                          href={p.comprovante_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg border border-zinc-300 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                        >
                          Ver comprovante ↗
                        </a>
                      ) : (
                        <span className="rounded bg-zinc-100 px-2 py-1 text-[11px] text-zinc-500">
                          Arquivo limpo
                        </span>
                      )}

                      {dados.permissoes.podeGerenciarAdm && !p.contestado && !p.estornado && (
                        <button
                          type="button"
                          disabled={acaoId === p.id}
                          onClick={() => contestar(p)}
                          className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          Contestar
                        </button>
                      )}

                      {dados.permissoes.podeGerenciarAdm && !p.estornado && (
                        <button
                          type="button"
                          disabled={acaoId === p.id}
                          onClick={() => estornar(p)}
                          className="rounded-lg border border-amber-300 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-50 disabled:opacity-50"
                        >
                          Estornar
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
