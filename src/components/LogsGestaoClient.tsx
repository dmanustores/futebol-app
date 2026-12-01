"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { formatarDataHoraFuso } from "@/src/domain/tempo";

interface GrupoItem {
  id: string;
  nome: string;
  papel_adm: boolean;
  papel_fiscal: boolean;
}

interface LogItem {
  id: string;
  acao: string;
  entidade: string;
  entidade_id: string | null;
  antes: Record<string, unknown> | null;
  depois: Record<string, unknown> | null;
  criado_em: string;
  usuario_nome: string;
}

export function LogsGestaoClient() {
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");

  const [grupos, setGrupos] = useState<GrupoItem[]>([]);
  const [grupoId, setGrupoId] = useState("");
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [acaoFiltro, setAcaoFiltro] = useState("");
  const [deFiltro, setDeFiltro] = useState("");
  const [ateFiltro, setAteFiltro] = useState("");
  const [carregando, setCarregando] = useState(true);

  const buscar = useCallback(
    async (idGrupo: string, acao: string, de: string, ate: string) => {
      const params = new URLSearchParams();
      if (acao.trim()) params.set("acao", acao.trim());
      if (de) params.set("de", de);
      if (ate) params.set("ate", ate);
      const qs = params.toString() ? `?${params.toString()}` : "";

      try {
        const res = await fetch(`/api/grupos/${idGrupo}/logs${qs}`);
        const data = await res.json();
        if (res.ok) {
          setLogs(data.logs ?? []);
        }
      } finally {
        setCarregando(false);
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
      await buscar(grupoId, "", "", "");
      if (!ativo) return;
    })();
    return () => {
      ativo = false;
    };
  }, [grupoId, buscar]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">Logs de auditoria</h1>
          <p className="text-sm text-zinc-500">
            Registro imutável (somente inserção) de ações no grupo.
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

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!grupoId) return;
          setCarregando(true);
          buscar(grupoId, acaoFiltro, deFiltro, ateFiltro);
        }}
        className="flex flex-wrap items-end gap-2 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm"
      >
        <div className="min-w-[160px] flex-1">
          <label className="block text-[11px] font-medium text-zinc-500">
            Ação
          </label>
          <input
            type="text"
            placeholder="Ex.: sorteio, estrelas, presenca..."
            value={acaoFiltro}
            onChange={(e) => setAcaoFiltro(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs outline-none focus:border-emerald-600"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-zinc-500">
            De
          </label>
          <input
            type="date"
            value={deFiltro}
            onChange={(e) => setDeFiltro(e.target.value)}
            className="mt-1 block rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-zinc-500">
            Até
          </label>
          <input
            type="date"
            value={ateFiltro}
            onChange={(e) => setAteFiltro(e.target.value)}
            className="mt-1 block rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs"
          />
        </div>
        <button
          type="submit"
          className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
        >
          Filtrar
        </button>
      </form>

      <section className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
        {carregando ? (
          <p className="p-5 text-sm text-zinc-500">Carregando logs...</p>
        ) : logs.length === 0 ? (
          <p className="p-5 text-sm text-zinc-500">
            Nenhum registro encontrado para os filtros selecionados.
          </p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-[11px] uppercase text-zinc-500">
              <tr>
                <th className="px-4 py-2.5">Data/Hora</th>
                <th className="px-4 py-2.5">Usuário</th>
                <th className="px-4 py-2.5">Ação</th>
                <th className="px-4 py-2.5">Detalhes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="whitespace-nowrap px-4 py-2.5 capitalize text-zinc-500">
                    {formatarDataHoraFuso(l.criado_em)}
                  </td>
                  <td className="px-4 py-2.5 font-medium text-zinc-900">
                    {l.usuario_nome}
                  </td>
                  <td className="px-4 py-2.5">
                    <code className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] text-zinc-800">
                      {l.acao}
                    </code>
                  </td>
                  <td className="max-w-xs truncate px-4 py-2.5 text-zinc-500">
                    {l.depois ? JSON.stringify(l.depois) : l.entidade}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
