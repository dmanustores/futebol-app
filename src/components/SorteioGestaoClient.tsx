"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Toast } from "@/src/components/Toast";

interface GrupoItem {
  id: string;
  nome: string;
  papel_adm: boolean;
  papel_fiscal: boolean;
}

interface TitularItem {
  inscricaoId: string;
  membroId: string;
  apelido: string;
  posicao: "linha" | "goleiro";
  estrelas: number | null;
  status_pagamento: string;
}

interface AlocacaoItem {
  inscricaoId: string;
  membroId: string;
  apelido: string;
  time: "A" | "B" | "C";
  papel: "goleiro" | "linha";
  estrelas: number | null;
}

interface SorteioGestaoResponse {
  jogo: { id: string; data_hora: string; status: string };
  titulares: TitularItem[];
  permissoes: { podeGestao: boolean; podeLiberarIncompleto: boolean };
  sorteio: {
    id: string;
    versao: number;
    tipo: "automatico" | "manual";
    status: "rascunho" | "confirmado" | "desatualizado" | "substituido";
    permitir_incompleto: boolean;
    indice_repeticao: number;
    penalidade_total: number;
    justificativa_repeticao: string | null;
  } | null;
  alocacoes: AlocacaoItem[];
  validacaoDura: {
    valido: boolean;
    violacoes: Array<{ codigo: string; mensagem: string }>;
  } | null;
  penalidades: {
    total: number;
    detalhes: Array<{ codigo: string; descricao: string; pontos: number }>;
    somaPorTime: Record<"A" | "B" | "C", number>;
  } | null;
  repeticao: {
    anterior: { indicePercentual: number };
    retrasada: { indicePercentual: number };
    alerta: {
      nivel: "nenhum" | "amarelo" | "vermelho";
      mensagem: string | null;
      exigeJustificativa: boolean;
    };
  } | null;
}

const TIMES: Array<"A" | "B" | "C"> = ["A", "B", "C"];

export function SorteioGestaoClient() {
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");

  const [grupos, setGrupos] = useState<GrupoItem[]>([]);
  const [grupoId, setGrupoId] = useState("");
  const [dados, setDados] = useState<SorteioGestaoResponse | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [processando, setProcessando] = useState(false);
  const [justificativa, setJustificativa] = useState("");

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

      const resSort = await fetch(`/api/jogos/${jsonJogo.jogo.id}/sorteio-atual`);
      const jsonSort = await resSort.json();
      if (!resSort.ok) {
        setToastTipo("erro");
        setToastMsg(jsonSort.erro || "Erro ao carregar sorteio.");
        return;
      }
      setDados(jsonSort as SorteioGestaoResponse);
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

  async function sortearAutomatico() {
    if (!dados?.jogo.id) return;
    setProcessando(true);
    try {
      const res = await fetch(`/api/jogos/${dados.jogo.id}/sorteios/automatico`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível sortear automaticamente.");
        return;
      }
      setToastTipo("sucesso");
      setToastMsg("Rascunho automático gerado!");
      await carregar(grupoId);
    } finally {
      setProcessando(false);
    }
  }

  async function criarRascunhoManual(permitirIncompleto = false) {
    if (!dados?.jogo.id) return;
    setProcessando(true);
    try {
      const res = await fetch(`/api/jogos/${dados.jogo.id}/sorteios/rascunho`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ permitirIncompleto }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível abrir montagem manual.");
        return;
      }
      setToastTipo("sucesso");
      setToastMsg("Montagem manual aberta!");
      await carregar(grupoId);
    } finally {
      setProcessando(false);
    }
  }

  async function moverJogador(
    inscricaoId: string,
    time: "A" | "B" | "C" | null,
    papel?: "goleiro" | "linha",
  ) {
    if (!dados?.sorteio?.id) return;
    setProcessando(true);
    try {
      const res = await fetch(`/api/sorteios/${dados.sorteio.id}/alocacao`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inscricaoId, time, papel }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível mover o jogador.");
        return;
      }
      setDados((prev) =>
        prev
          ? {
              ...prev,
              sorteio: json.sorteio,
              alocacoes: json.alocacoes,
              validacaoDura: json.validacaoDura,
              penalidades: json.penalidades,
              repeticao: json.repeticao,
            }
          : prev,
      );
    } finally {
      setProcessando(false);
    }
  }

  async function confirmarSorteio() {
    if (!dados?.sorteio?.id) return;
    setProcessando(true);
    try {
      const res = await fetch(`/api/sorteios/${dados.sorteio.id}/confirmar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          justificativaRepeticao: justificativa || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível confirmar o sorteio.");
        return;
      }
      setToastTipo("sucesso");
      setToastMsg("Sorteio confirmado e publicado para todos!");
      await carregar(grupoId);
    } finally {
      setProcessando(false);
    }
  }

  const titulares = dados?.titulares ?? [];
  const qtdGoleiros = titulares.filter((t) => t.posicao === "goleiro").length;
  const alocadosMap = new Map(
    (dados?.alocacoes ?? []).map((a) => [a.inscricaoId, a]),
  );

  return (
    <div className="space-y-6">
      <Toast mensagem={toastMsg} tipo={toastTipo} onFechar={fecharToast} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">Sorteio de times</h1>
          <p className="text-sm text-zinc-500">
            {titulares.length}/15 titulares · {qtdGoleiros} goleiro(s)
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
          {/* Barra de ações */}
          <section className="flex flex-wrap items-center gap-2 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
            <button
              type="button"
              disabled={processando || titulares.length !== 15 || qtdGoleiros !== 3}
              onClick={sortearAutomatico}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {dados.sorteio ? "Sortear de novo (automático)" : "Sortear automaticamente"}
            </button>

            <button
              type="button"
              disabled={processando || titulares.length < 15}
              onClick={() => criarRascunhoManual(false)}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
            >
              Montagem manual
            </button>

            {titulares.length < 15 &&
              titulares.length > 0 &&
              dados.permissoes.podeLiberarIncompleto && (
                <button
                  type="button"
                  disabled={processando}
                  onClick={() => criarRascunhoManual(true)}
                  className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                >
                  Liberar manual incompleto ({titulares.length}/15 · ADM)
                </button>
              )}

            {titulares.length === 15 && qtdGoleiros !== 3 && (
              <span className="text-xs text-amber-700">
                Automático bloqueado ({qtdGoleiros} goleiros). Use a montagem manual.
              </span>
            )}
          </section>

          {dados.sorteio && (
            <>
              {/* Painel de validação ao vivo */}
              <section className="space-y-2.5 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-zinc-900">
                      Versão #{dados.sorteio.versao} ({dados.sorteio.tipo})
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                        dados.sorteio.status === "confirmado"
                          ? "bg-emerald-100 text-emerald-800"
                          : dados.sorteio.status === "desatualizado"
                            ? "bg-red-100 text-red-700"
                            : "bg-zinc-100 text-zinc-700"
                      }`}
                    >
                      {dados.sorteio.status}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600">
                    Repetição: <strong>{dados.sorteio.indice_repeticao}%</strong> ·
                    Penalidade: <strong>{dados.sorteio.penalidade_total}</strong>
                  </p>
                </div>

                {dados.sorteio.permitir_incompleto && (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    Aviso: montagem manual com times incompletos liberada pelo ADM.
                  </p>
                )}

                {dados.validacaoDura && !dados.validacaoDura.valido && (
                  <div className="space-y-1 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                    <p className="font-semibold">
                      Regras obrigatórias pendentes (bloqueiam confirmação):
                    </p>
                    {dados.validacaoDura.violacoes.map((v, idx) => (
                      <p key={idx}>
                        • [{v.codigo}] {v.mensagem}
                      </p>
                    ))}
                  </div>
                )}

                {dados.penalidades && dados.penalidades.detalhes.length > 0 && (
                  <div className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                    <p className="font-semibold">Alertas de equilíbrio:</p>
                    {dados.penalidades.detalhes.map((d, idx) => (
                      <p key={idx}>
                        • [{d.codigo}] {d.descricao}
                      </p>
                    ))}
                  </div>
                )}

                {dados.repeticao?.alerta.mensagem && (
                  <div
                    className={`rounded-lg border p-3 text-xs ${
                      dados.repeticao.alerta.nivel === "vermelho"
                        ? "border-red-300 bg-red-50 text-red-800"
                        : "border-amber-300 bg-amber-50 text-amber-900"
                    }`}
                  >
                    <p className="font-semibold">
                      {dados.repeticao.alerta.mensagem}
                    </p>
                    {dados.repeticao.alerta.exigeJustificativa && (
                      <input
                        type="text"
                        placeholder="Informe a justificativa obrigatória para confirmar..."
                        value={justificativa}
                        onChange={(e) => setJustificativa(e.target.value)}
                        className="mt-2 block w-full rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs text-zinc-900 outline-none"
                      />
                    )}
                  </div>
                )}

                <div className="pt-1">
                  <button
                    type="button"
                    disabled={
                      processando ||
                      !dados.validacaoDura?.valido ||
                      dados.sorteio.status === "confirmado"
                    }
                    onClick={confirmarSorteio}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {dados.sorteio.status === "confirmado"
                      ? "Sorteio confirmado"
                      : "Confirmar sorteio"}
                  </button>
                </div>
              </section>

              {/* 3 colunas: Time A, Time B, Time C */}
              <div className="grid gap-4 md:grid-cols-3">
                {TIMES.map((letra) => {
                  const membrosTime = dados.alocacoes
                    .filter((a) => a.time === letra)
                    .sort((a, b) =>
                      a.papel === b.papel ? 0 : a.papel === "goleiro" ? -1 : 1,
                    );
                  const soma = dados.penalidades?.somaPorTime[letra] ?? 0;

                  return (
                    <section
                      key={letra}
                      className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm"
                    >
                      <div className="mb-3 flex items-center justify-between border-b border-zinc-100 pb-2">
                        <h2 className="font-bold text-emerald-700">
                          Time {letra} ({membrosTime.length}/5)
                        </h2>
                        <span className="text-xs font-semibold text-zinc-600">
                          {soma} ★
                        </span>
                      </div>

                      {membrosTime.length === 0 ? (
                        <p className="text-xs text-zinc-400">Vazio</p>
                      ) : (
                        <ul className="space-y-2">
                          {membrosTime.map((j) => (
                            <li
                              key={j.inscricaoId}
                              className="rounded-lg border border-zinc-100 bg-zinc-50 p-2 text-xs"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-semibold text-zinc-900">
                                  {j.apelido}
                                  {j.papel === "linha" && j.estrelas
                                    ? ` (${j.estrelas}★)`
                                    : ""}
                                </span>
                                <button
                                  type="button"
                                  disabled={processando}
                                  onClick={() =>
                                    moverJogador(
                                      j.inscricaoId,
                                      letra,
                                      j.papel === "goleiro"
                                        ? "linha"
                                        : "goleiro",
                                    )
                                  }
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                                    j.papel === "goleiro"
                                      ? "bg-amber-200 text-amber-900"
                                      : "bg-zinc-200 text-zinc-700"
                                  }`}
                                >
                                  {j.papel}
                                </button>
                              </div>
                              <div className="mt-1.5 flex gap-1">
                                {TIMES.filter((t) => t !== letra).map((dest) => (
                                  <button
                                    key={dest}
                                    type="button"
                                    disabled={processando}
                                    onClick={() =>
                                      moverJogador(j.inscricaoId, dest, j.papel)
                                    }
                                    className="rounded border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-medium text-zinc-700 hover:bg-zinc-100"
                                  >
                                    → {dest}
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  disabled={processando}
                                  onClick={() =>
                                    moverJogador(j.inscricaoId, null)
                                  }
                                  className="ml-auto rounded border border-red-200 bg-white px-1.5 py-0.5 text-[10px] text-red-600 hover:bg-red-50"
                                >
                                  Tirar
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  );
                })}
              </div>

              {/* Lista de titulares (alocados aparecem riscados — PRD 9.7) */}
              <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
                <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-zinc-600">
                  Titulares ({titulares.length}) — toque em A, B ou C para alocar
                </h2>
                <ul className="divide-y divide-zinc-100">
                  {titulares.map((t) => {
                    const aloc = alocadosMap.get(t.inscricaoId);
                    return (
                      <li
                        key={t.inscricaoId}
                        className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                      >
                        <div className="text-xs">
                          <span
                            className={`font-semibold ${
                              aloc
                                ? "text-zinc-400 line-through"
                                : "text-zinc-900"
                            }`}
                          >
                            {t.apelido}
                          </span>{" "}
                          <span className="capitalize text-zinc-500">
                            · {t.posicao}
                            {t.estrelas ? ` · ${t.estrelas}★` : ""}
                            {aloc ? ` · Time ${aloc.time}` : ""}
                          </span>
                        </div>

                        <div className="flex gap-1">
                          {TIMES.map((letra) => (
                            <button
                              key={letra}
                              type="button"
                              disabled={processando}
                              onClick={() => moverJogador(t.inscricaoId, letra)}
                              className={`rounded border px-2.5 py-1 text-xs font-semibold ${
                                aloc?.time === letra
                                  ? "border-emerald-600 bg-emerald-600 text-white"
                                  : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                              }`}
                            >
                              {letra}
                            </button>
                          ))}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
