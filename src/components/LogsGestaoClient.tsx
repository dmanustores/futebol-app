"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AppLoader } from "@/src/components/AppLoader";
import { useSelecaoGrupoSincronizada } from "@/src/components/GrupoSeletorTopo";
import { useGrupos } from "@/src/components/GruposProvider";
import { formatarDataHoraFuso } from "@/src/domain/tempo";
import { resolverPermissoesGrupo, temPermissaoGestao } from "@/src/domain/permissoes";
import type { GrupoConfigDados } from "@/src/schemas/grupos";

interface GrupoItem {
  id: string;
  nome: string;
  papel_adm: boolean;
  papel_fiscal: boolean;
  config?: GrupoConfigDados;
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

  if (l.entidade === "pagamentos_pix_fluxo") {
    const d = l.depois;
    const partes: string[] = [];
    if (typeof d.jogador === "string") partes.push(d.jogador);
    if (typeof d.arquivo_nome === "string") {
      const kb = typeof d.arquivo_kb === "number" ? ` (${d.arquivo_kb} KB)` : "";
      partes.push(`Arquivo: ${d.arquivo_nome}${kb}`);
    }
    if (typeof d.valor_lido === "number") {
      partes.push(`R$ ${d.valor_lido.toFixed(2).replace(".", ",")}`);
    }
    if (typeof d.quantidade_vagas === "number" && d.quantidade_vagas > 1) {
      partes.push(`${d.quantidade_vagas} vagas`);
    }
    if (d.status === "aguardando_confirmar") {
      partes.push("Lido — aguardando clicar em Confirmar");
    }
    if (typeof d.mensagem === "string" && d.mensagem) {
      partes.push(`Msg: ${d.mensagem}`);
    }
    if (partes.length > 0) return partes.join(" · ");
  }

  const times = l.depois.times as
    | Partial<Record<"A" | "B" | "C" | "D", ResumoTimeLogView>>
    | undefined;
  if (times && (times.A || times.B || times.C || times.D)) {
    const partes = (["A", "B", "C", "D"] as const)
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

type AbaLogs = "usuarios" | "adm" | "sistema";

const LIMITE_INICIAL_POR_ABA = 25;

export function LogsGestaoClient() {
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");

  const { grupos: gruposCtx } = useGrupos();
  const grupos = useMemo(
    () =>
      (gruposCtx as GrupoItem[]).filter((g) =>
        temPermissaoGestao(
          {
            papelAdm: Boolean(g.papel_adm),
            papelFiscal: Boolean(g.papel_fiscal),
            permissoes: resolverPermissoesGrupo(g.config?.permissoes),
          },
          "tela.logs",
        ),
      ),
    [gruposCtx],
  );
  const [grupoId] = useSelecaoGrupoSincronizada(grupos, grupoIdQuery);
  const [logsUsuarios, setLogsUsuarios] = useState<LogItem[]>([]);
  const [logsAdm, setLogsAdm] = useState<LogItem[]>([]);
  const [logsSistema, setLogsSistema] = useState<LogItem[]>([]);
  const [podeVerLogsSistema, setPodeVerLogsSistema] = useState(false);
  const [abaAtiva, setAbaAtiva] = useState<AbaLogs>("usuarios");
  const [limiteVisivel, setLimiteVisivel] = useState(LIMITE_INICIAL_POR_ABA);
  const [acaoFiltro, setAcaoFiltro] = useState("");
  const [deFiltro, setDeFiltro] = useState("");
  const [ateFiltro, setAteFiltro] = useState("");
  const [carregando, setCarregando] = useState(() => grupos.length > 0);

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
          setLogsUsuarios(data.logsUsuarios ?? []);
          setLogsAdm(data.logsAdm ?? []);
          setLogsSistema(data.logsSistema ?? []);
          setPodeVerLogsSistema(Boolean(data.podeVerLogsSistema));
          setLimiteVisivel(LIMITE_INICIAL_POR_ABA);
        }
      } finally {
        setCarregando(false);
      }
    },
    [],
  );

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

  const abaEfetiva: AbaLogs =
    abaAtiva === "sistema" && !podeVerLogsSistema ? "usuarios" : abaAtiva;

  const configAba = useMemo(() => {
    if (abaEfetiva === "adm") {
      return {
        titulo: "Ações de ADM / Fiscal",
        descricao:
          "Aprovações, estrelas, sorteios, financeiro, partidas e configurações.",
        itens: logsAdm,
        vazio: "Nenhuma ação de ADM ou Fiscal encontrada para os filtros.",
      };
    }
    if (abaEfetiva === "sistema") {
      return {
        titulo: "Sistema e Superadmin",
        descricao:
          "Rotinas automáticas do sistema e ações exclusivas de Superadmin.",
        itens: logsSistema,
        vazio: "Nenhum registro de sistema ou Superadmin encontrado.",
      };
    }
    return {
      titulo: "Ações de usuários",
      descricao:
        "Inscrições, envios de comprovante, convidados e ajustes de perfil.",
      itens: logsUsuarios,
      vazio: "Nenhuma ação de usuário encontrada para os filtros selecionados.",
    };
  }, [abaEfetiva, logsAdm, logsSistema, logsUsuarios]);

  const itensVisiveis = configAba.itens.slice(0, limiteVisivel);
  const restantes = Math.max(0, configAba.itens.length - itensVisiveis.length);

  const selecionarAba = (aba: AbaLogs) => {
    setAbaAtiva(aba);
    setLimiteVisivel(LIMITE_INICIAL_POR_ABA);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
          Logs de auditoria
        </h1>
        <p className="text-sm text-[#5a6270]">
          Registro imutável (somente inserção) de ações no grupo.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!grupoId) return;
          setCarregando(true);
          buscar(grupoId, acaoFiltro, deFiltro, ateFiltro);
        }}
        className="grid grid-cols-2 gap-2 rounded-2xl border border-[#e2e8f0] bg-white p-3 sm:flex sm:flex-wrap sm:items-end sm:gap-2.5 sm:p-4"
      >
        <div className="col-span-2 sm:min-w-40 sm:flex-1">
          <label
            htmlFor="logs-filtro-acao"
            className="block text-[11px] font-semibold uppercase tracking-wider text-[#5a6270]"
          >
            Ação
          </label>
          <input
            id="logs-filtro-acao"
            type="text"
            placeholder="Ex.: sorteio, estrelas, presenca..."
            value={acaoFiltro}
            onChange={(e) => setAcaoFiltro(e.target.value)}
            className="mt-1 block h-10 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 text-xs text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:bg-white"
          />
        </div>
        <div className="min-w-0">
          <label
            htmlFor="logs-filtro-de"
            className="block text-[11px] font-semibold uppercase tracking-wider text-[#5a6270]"
          >
            De
          </label>
          <input
            id="logs-filtro-de"
            type="date"
            value={deFiltro}
            onChange={(e) => setDeFiltro(e.target.value)}
            className="mt-1 block h-10 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-2.5 text-xs text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:bg-white"
          />
        </div>
        <div className="min-w-0">
          <label
            htmlFor="logs-filtro-ate"
            className="block text-[11px] font-semibold uppercase tracking-wider text-[#5a6270]"
          >
            Até
          </label>
          <input
            id="logs-filtro-ate"
            type="date"
            value={ateFiltro}
            onChange={(e) => setAteFiltro(e.target.value)}
            className="mt-1 block h-10 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-2.5 text-xs text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:bg-white"
          />
        </div>
        <button
          type="submit"
          className="col-span-2 inline-flex h-10 w-full items-center justify-center rounded-xl bg-[#0066e6] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] sm:w-auto"
        >
          Filtrar
        </button>
      </form>

      <div
        role="tablist"
        aria-label="Categorias de logs"
        className="flex flex-wrap gap-2"
      >
        {(
          [
            {
              id: "usuarios" as const,
              label: "Usuários",
              total: logsUsuarios.length,
            },
            {
              id: "adm" as const,
              label: "ADM / Fiscal",
              total: logsAdm.length,
            },
            ...(podeVerLogsSistema
              ? [
                  {
                    id: "sistema" as const,
                    label: "Sistema / Superadmin",
                    total: logsSistema.length,
                  },
                ]
              : []),
          ] satisfies Array<{ id: AbaLogs; label: string; total: number }>
        ).map((aba) => {
          const ativa = abaEfetiva === aba.id;
          return (
            <button
              key={aba.id}
              type="button"
              role="tab"
              aria-selected={ativa}
              onClick={() => selecionarAba(aba.id)}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition sm:flex-initial ${
                ativa
                  ? "border-[#0066e6] bg-[#0066e6] text-white shadow-sm"
                  : "border-[#e2e8f0] bg-white text-[#475569] hover:bg-[#f8fafc]"
              }`}
            >
              <span>{aba.label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  ativa
                    ? "bg-white/20 text-white"
                    : "bg-[#f1f5f9] text-[#475569]"
                }`}
              >
                {aba.total}
              </span>
            </button>
          );
        })}
      </div>

      <section className="rounded-2xl border border-[#e2e8f0] bg-white">
        <div className="flex items-center justify-between gap-2 border-b border-[#e2e8f0] px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-[#1a1a2e]">
              {configAba.titulo}
            </h2>
            <p className="text-xs text-[#5a6270]">{configAba.descricao}</p>
          </div>
          <span className="shrink-0 rounded-full bg-[#f1f5f9] px-2.5 py-0.5 text-xs font-bold text-[#475569]">
            {configAba.itens.length}
          </span>
        </div>

        {carregando ? (
          <div className="p-5">
            <AppLoader mensagem="Carregando logs..." />
          </div>
        ) : (
          <>
            <ListaLogsConteudo
              itens={itensVisiveis}
              mensagemVazio={configAba.vazio}
            />
            {restantes > 0 && (
              <div className="border-t border-[#e2e8f0] p-3 text-center">
                <button
                  type="button"
                  onClick={() =>
                    setLimiteVisivel((v) => v + LIMITE_INICIAL_POR_ABA)
                  }
                  className="inline-flex h-9 items-center justify-center rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-4 text-xs font-bold text-[#1a1a2e] transition hover:bg-[#f1f5f9]"
                >
                  Carregar mais ({restantes} restantes)
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function ListaLogsConteudo({
  itens,
  mensagemVazio,
}: {
  itens: LogItem[];
  mensagemVazio: string;
}) {
  if (itens.length === 0) {
    return (
      <p className="p-6 text-center text-sm text-[#5a6270]">{mensagemVazio}</p>
    );
  }

  return (
    <>
      {/* Visão em cards para celular e tablet (<1024px) sem overflow horizontal */}
      <ul className="divide-y divide-[#f1f5f9] lg:hidden">
        {itens.map((l) => (
          <li key={l.id} className="space-y-1 p-3">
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
              <th className="w-56 px-4 py-3">Ação</th>
              <th className="px-4 py-3">Detalhes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f1f5f9]">
            {itens.map((l) => (
              <tr key={l.id} className="hover:bg-[#f8fafc]">
                <td className="whitespace-nowrap px-4 py-2.5 capitalize text-[#475569]">
                  {formatarDataHoraFuso(l.criado_em)}
                </td>
                <td className="break-words px-4 py-2.5 font-semibold text-[#1a1a2e]">
                  {l.usuario_nome}
                </td>
                <td className="px-4 py-2.5">
                  <code className="inline-block max-w-full break-words rounded-lg bg-[#f1f5f9] px-2 py-0.5 text-xs font-semibold text-[#021849]">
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
  );
}
