"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AppLoader } from "@/src/components/AppLoader";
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

interface ResumoTimeLogView {
  somaEstrelas?: number;
  jogadores?: Array<{
    apelido: string;
    papel: "goleiro" | "linha";
    estrelas: number | null;
  }>;
}

function formatarDetalhesLog(l: LogItem): string {
  if (!l.depois) return l.entidade;
  const times = l.depois.times as
    | Partial<Record<"A" | "B" | "C", ResumoTimeLogView>>
    | undefined;
  if (times && (times.A || times.B || times.C)) {
    const partes = (["A", "B", "C"] as const)
      .map((letra) => {
        const t = times[letra];
        if (!t?.jogadores) return null;
        const lista = t.jogadores
          .map((j) =>
            j.papel === "goleiro"
              ? `${j.apelido} (G)`
              : `${j.apelido} (${j.estrelas ?? "?"}★)`,
          )
          .join(", ");
        return `Time ${letra} [${t.somaEstrelas ?? 0}★]: ${lista}`;
      })
      .filter(Boolean);

    const versao = l.depois.versao ? `v${String(l.depois.versao)} · ` : "";
    const origem = l.depois.origem ? `${String(l.depois.origem)} · ` : "";
    const mov = l.depois.apelido
      ? `Movido: ${String(l.depois.apelido)} → ${l.depois.time ? `Time ${String(l.depois.time)}` : "Fora"} · `
      : "";
    return `${versao}${origem}${mov}${partes.join(" | ")}`;
  }
  return JSON.stringify(l.depois);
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
          <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
            Logs de auditoria
          </h1>
          <p className="text-sm text-[#5a6270]">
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

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!grupoId) return;
          setCarregando(true);
          buscar(grupoId, acaoFiltro, deFiltro, ateFiltro);
        }}
        className="flex flex-wrap items-end gap-2.5 rounded-2xl border border-[#e2e8f0] bg-white p-4"
      >
        <div className="min-w-40 flex-1">
          <label
            htmlFor="logs-filtro-acao"
            className="block text-xs font-semibold uppercase tracking-wider text-[#5a6270]"
          >
            Ação
          </label>
          <input
            id="logs-filtro-acao"
            type="text"
            placeholder="Ex.: sorteio, estrelas, presenca..."
            value={acaoFiltro}
            onChange={(e) => setAcaoFiltro(e.target.value)}
            className="mt-1 block min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 py-2 text-xs text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:bg-white"
          />
        </div>
        <div>
          <label
            htmlFor="logs-filtro-de"
            className="block text-xs font-semibold uppercase tracking-wider text-[#5a6270]"
          >
            De
          </label>
          <input
            id="logs-filtro-de"
            type="date"
            value={deFiltro}
            onChange={(e) => setDeFiltro(e.target.value)}
            className="mt-1 block min-h-11 rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 py-2 text-xs text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:bg-white"
          />
        </div>
        <div>
          <label
            htmlFor="logs-filtro-ate"
            className="block text-xs font-semibold uppercase tracking-wider text-[#5a6270]"
          >
            Até
          </label>
          <input
            id="logs-filtro-ate"
            type="date"
            value={ateFiltro}
            onChange={(e) => setAteFiltro(e.target.value)}
            className="mt-1 block min-h-11 rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 py-2 text-xs text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:bg-white"
          />
        </div>
        <button
          type="submit"
          className="inline-flex min-h-11 items-center rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd]"
        >
          Filtrar
        </button>
      </form>

      <section className="rounded-2xl border border-[#e2e8f0] bg-white">
        {carregando ? (
          <div className="p-5">
            <AppLoader mensagem="Carregando logs..." />
          </div>
        ) : logs.length === 0 ? (
          <p className="p-6 text-center text-sm text-[#5a6270]">
            Nenhum registro encontrado para os filtros selecionados.
          </p>
        ) : (
          <>
            {/* Visão em cards para celular e tablet (<1024px) sem overflow horizontal */}
            <ul className="divide-y divide-[#f1f5f9] lg:hidden">
              {logs.map((l) => (
                <li key={l.id} className="space-y-1.5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#1a1a2e]">
                      {l.usuario_nome}
                    </span>
                    <span className="text-xs capitalize text-[#475569]">
                      {formatarDataHoraFuso(l.criado_em)}
                    </span>
                  </div>
                  <div>
                    <code className="inline-block break-all rounded-lg bg-[#f1f5f9] px-2 py-0.5 text-xs font-semibold text-[#021849]">
                      {l.acao}
                    </code>
                  </div>
                  <p className="break-words text-xs leading-relaxed text-[#475569]">
                    {formatarDetalhesLog(l)}
                  </p>
                </li>
              ))}
            </ul>

            {/* Tabela completa em desktop (>=1024px) */}
            <div className="hidden lg:block">
              <table className="w-full table-fixed text-left text-xs">
                <thead className="border-b border-[#e2e8f0] bg-[#f4f7fc] text-xs font-bold uppercase tracking-wider text-[#475569]">
                  <tr>
                    <th className="w-40 px-4 py-3">Data/Hora</th>
                    <th className="w-40 px-4 py-3">Usuário</th>
                    <th className="w-44 px-4 py-3">Ação</th>
                    <th className="px-4 py-3">Detalhes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f1f5f9]">
                  {logs.map((l) => (
                    <tr key={l.id} className="hover:bg-[#f8fafc]">
                      <td className="whitespace-nowrap px-4 py-2.5 capitalize text-[#475569]">
                        {formatarDataHoraFuso(l.criado_em)}
                      </td>
                      <td className="break-words px-4 py-2.5 font-semibold text-[#1a1a2e]">
                        {l.usuario_nome}
                      </td>
                      <td className="px-4 py-2.5">
                        <code className="inline-block max-w-full break-all rounded-lg bg-[#f1f5f9] px-2 py-0.5 text-xs font-semibold text-[#021849]">
                          {l.acao}
                        </code>
                      </td>
                      <td className="px-4 py-2.5 text-[#475569] [overflow-wrap:anywhere]">
                        {formatarDetalhesLog(l)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
