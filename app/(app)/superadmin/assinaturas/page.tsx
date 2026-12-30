"use client";

import { useCallback, useEffect, useState } from "react";
import { AppLoader } from "@/src/components/AppLoader";
import { NOMES_PLANOS, PRECOS_PLANOS, type PlanoAssinatura, type StatusPlanoGrupo } from "@/src/domain/planos";

interface SituacaoResumo {
  planoContratado: PlanoAssinatura;
  planoEfetivo: PlanoAssinatura;
  statusEfetivo: StatusPlanoGrupo;
  emTrial: boolean;
  emCarencia: boolean;
  listaBloqueada: boolean;
  isentoCobranca: boolean;
  venceEm: string | null;
  diasRestantes: number | null;
  diasCarenciaRestantes: number | null;
}

interface PagamentoItem {
  id: string;
  grupo_id: string;
  plano: PlanoAssinatura;
  origem: "mercadopago" | "manual_superadmin";
  status: string;
  valor: number;
  dias_concedidos: number;
  aceite_termos_em: string | null;
  versao_termo: string | null;
  aprovado_em: string | null;
  observacao: string | null;
  criado_em: string;
}

interface GrupoAssinaturaItem {
  id: string;
  nome: string;
  ativos: number;
  assinatura_aceite_em: string | null;
  assinatura_aceite_versao: string | null;
  situacao: SituacaoResumo;
  ultimoPagamento: PagamentoItem | null;
}

interface ResumoGlobal {
  totalGrupos: number;
  cortesia: number;
  trial: number;
  ativos: number;
  carencia: number;
  bloqueados: number;
  receitaMes: number;
  pagamentosPendentes: number;
}

const BADGE_STATUS: Record<StatusPlanoGrupo, { label: string; classe: string }> = {
  cortesia: {
    label: "Cortesia",
    classe: "bg-[#f1f5f9] text-[#475569] dark:bg-[#071633] dark:text-[#c5d5e9]",
  },
  trial: {
    label: "Trial 15d",
    classe: "bg-[#e8f4ff] text-[#0066e6] dark:bg-[#0066e6]/20 dark:text-[#38c6ff]",
  },
  ativo: {
    label: "Ativo",
    classe: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
  },
  carencia: {
    label: "Carência (3d)",
    classe: "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300",
  },
  bloqueado: {
    label: "Bloqueado",
    classe: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300",
  },
};

function formatarData(iso: string | null) {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return "—";
  }
}

function formatarDataHora(iso: string | null) {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "—";
  }
}

function formatarMoeda(valor: number) {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

type CardDetalheId =
  | "receita"
  | "ativos"
  | "trial"
  | "carencia"
  | "bloqueados"
  | "cortesia";

export default function SuperadminAssinaturasPage() {
  const [resumo, setResumo] = useState<ResumoGlobal | null>(null);
  const [grupos, setGrupos] = useState<GrupoAssinaturaItem[]>([]);
  const [pagamentos, setPagamentos] = useState<PagamentoItem[]>([]);
  const [filtroStatus, setFiltroStatus] = useState<string>("todos");
  const [cardAberto, setCardAberto] = useState<CardDetalheId | null>(null);
  const [abaReceita, setAbaReceita] = useState<"pagos" | "pendentes">("pagos");
  const [inicioMesMs] = useState(() => {
    const d = new Date();
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  });
  const [carregando, setCarregando] = useState(true);
  const [processandoId, setProcessandoId] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const res = await fetch("/api/superadmin/assinaturas", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível carregar as assinaturas.");
        return;
      }
      setResumo(data.resumo ?? null);
      setGrupos(data.grupos ?? []);
      setPagamentos(data.pagamentos ?? []);
    } catch {
      setErro("Erro de conexão ao buscar assinaturas.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    let ativo = true;
    fetch("/api/superadmin/assinaturas", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!ativo) return;
        if (!res.ok) {
          setErro(data.erro || "Não foi possível carregar as assinaturas.");
          return;
        }
        setResumo(data.resumo ?? null);
        setGrupos(data.grupos ?? []);
        setPagamentos(data.pagamentos ?? []);
      })
      .catch(() => {
        if (ativo) setErro("Erro de conexão ao buscar assinaturas.");
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, []);

  async function executarAcao(
    grupoId: string,
    payload: {
      acao: "cortesia" | "trial_15" | "renovar_30" | "alterar_plano" | "bloquear";
      plano?: PlanoAssinatura;
      registrarPagamento?: boolean;
      observacao?: string;
    },
    sucessoMsg: string,
  ) {
    setErro(null);
    setMensagem(null);
    setProcessandoId(grupoId);
    try {
      const res = await fetch(`/api/superadmin/assinaturas/${grupoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Falha ao atualizar assinatura.");
        return;
      }
      setMensagem(sucessoMsg);
      await carregar();
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setProcessandoId(null);
    }
  }

  async function removerPagamento(grupoId: string, pagamentoId: string) {
    setErro(null);
    setMensagem(null);
    setProcessandoId(pagamentoId);
    try {
      const res = await fetch(
        `/api/superadmin/assinaturas/${grupoId}?pagamentoId=${encodeURIComponent(pagamentoId)}`,
        { method: "DELETE" },
      );
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível remover o lançamento.");
        return;
      }
      setMensagem("Lançamento removido do histórico.");
      await carregar();
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setProcessandoId(null);
    }
  }

  const gruposFiltrados =
    filtroStatus === "todos"
      ? grupos
      : grupos.filter((g) => g.situacao.statusEfetivo === filtroStatus);

  const mapaNomeGrupo = new Map(grupos.map((g) => [g.id, g.nome]));

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-xs dark:border-[#1e3a6e] dark:bg-[#0d1e3d]">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#0066e6] dark:text-[#38c6ff]">
          Controle Financeiro da Plataforma
        </p>
        <h1 className="mt-1 text-xl font-extrabold text-[#021849] dark:text-white">
          Assinaturas e Planos (Basic × PRO)
        </h1>
        <p className="mt-1 text-xs text-[#5a6270] dark:text-[#9fb3d1]">
          Gerencie vencimentos, carência de 3 dias, liberações manuais, Trial de 15 dias e grupos em cortesia.
        </p>

        {resumo && (
          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {[
                {
                  id: "receita" as const,
                  titulo: "Receita no mês",
                  valor: formatarMoeda(resumo.receitaMes),
                  sub: `${resumo.pagamentosPendentes} pend. MP`,
                  corValor: "text-emerald-600 dark:text-emerald-400",
                },
                {
                  id: "ativos" as const,
                  titulo: "Ativos",
                  valor: String(resumo.ativos),
                  sub: "Pagos em dia",
                  corValor: "text-[#021849] dark:text-white",
                },
                {
                  id: "trial" as const,
                  titulo: "Trial (15d)",
                  valor: String(resumo.trial),
                  sub: "Em degustação",
                  corValor: "text-[#0066e6] dark:text-[#38c6ff]",
                },
                {
                  id: "carencia" as const,
                  titulo: "Carência (3d)",
                  valor: String(resumo.carencia),
                  sub: "Tolerância",
                  corValor: "text-amber-600 dark:text-amber-400",
                },
                {
                  id: "bloqueados" as const,
                  titulo: "Bloqueados",
                  valor: String(resumo.bloqueados),
                  sub: "Lista travada",
                  corValor: "text-red-600 dark:text-red-400",
                },
                {
                  id: "cortesia" as const,
                  titulo: "Cortesia",
                  valor: String(resumo.cortesia),
                  sub: "Isentos",
                  corValor: "text-[#475569] dark:text-[#c5d5e9]",
                },
              ].map((card) => {
                const selecionado = cardAberto === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() =>
                      setCardAberto((atual) => (atual === card.id ? null : card.id))
                    }
                    className={`rounded-xl border p-3 text-left transition active:scale-[0.98] ${
                      selecionado
                        ? "border-[#0066e6] bg-[#f0f7ff] ring-1 ring-[#0066e6]/30 dark:border-[#38c6ff] dark:bg-[#0b2550] dark:ring-[#38c6ff]/30"
                        : "border-[#e2e8f0] bg-[#f8fafc] hover:border-[#cbd5e1] dark:border-[#1e3a6e] dark:bg-[#071633] dark:hover:border-[#2e4f8f]"
                    }`}
                  >
                    <p className="text-[11px] font-semibold text-[#5a6270] dark:text-[#9fb3d1]">
                      {card.titulo}
                    </p>
                    <p className={`mt-0.5 text-lg font-extrabold ${card.corValor}`}>
                      {card.valor}
                    </p>
                    <p className="text-[10px] font-medium text-[#5a6270] dark:text-[#9fb3d1]">
                      {card.sub}
                    </p>
                  </button>
                );
              })}
            </div>

            {cardAberto && (() => {
              const pagosMes = pagamentos.filter((p) => {
                if (p.status !== "approved") return false;
                const refMs = new Date(p.aprovado_em ?? p.criado_em).getTime();
                return refMs >= inicioMesMs;
              });
              const pendentesLista = pagamentos.filter((p) => p.status === "pending");

              const gruposDoCard =
                cardAberto === "ativos"
                  ? grupos.filter((g) => g.situacao.statusEfetivo === "ativo")
                  : cardAberto === "trial"
                    ? grupos.filter((g) => g.situacao.statusEfetivo === "trial")
                    : cardAberto === "carencia"
                      ? grupos.filter((g) => g.situacao.statusEfetivo === "carencia")
                      : cardAberto === "bloqueados"
                        ? grupos.filter((g) => g.situacao.statusEfetivo === "bloqueado")
                        : cardAberto === "cortesia"
                          ? grupos.filter((g) => g.situacao.statusEfetivo === "cortesia")
                          : [];

              const titulos: Record<CardDetalheId, string> = {
                receita: "Detalhe: Receita no mês",
                ativos: `Detalhe: Ativos (${gruposDoCard.length})`,
                trial: `Detalhe: Trial 15d (${gruposDoCard.length})`,
                carencia: `Detalhe: Carência 3d (${gruposDoCard.length})`,
                bloqueados: `Detalhe: Bloqueados (${gruposDoCard.length})`,
                cortesia: `Detalhe: Cortesia (${gruposDoCard.length})`,
              };

              return (
                <div className="rounded-xl border border-[#bfdbfe] bg-[#f8fbff] p-3.5 dark:border-[#1e3a6e] dark:bg-[#071633]">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e2e8f0] pb-2.5 dark:border-[#1e3a6e]">
                    <p className="text-xs font-extrabold text-[#021849] dark:text-white">
                      {titulos[cardAberto]}
                    </p>
                    <div className="flex items-center gap-1.5">
                      {cardAberto === "receita" && (
                        <>
                          <button
                            type="button"
                            onClick={() => setAbaReceita("pagos")}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                              abaReceita === "pagos"
                                ? "bg-[#0066e6] text-white"
                                : "bg-white text-[#475569] dark:bg-[#0d1e3d] dark:text-[#9fb3d1]"
                            }`}
                          >
                            Pagos ({pagosMes.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setAbaReceita("pendentes")}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                              abaReceita === "pendentes"
                                ? "bg-[#0066e6] text-white"
                                : "bg-white text-[#475569] dark:bg-[#0d1e3d] dark:text-[#9fb3d1]"
                            }`}
                          >
                            Pendentes ({pendentesLista.length})
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setCardAberto(null)}
                        className="rounded-lg border border-[#cbd5e1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#475569] hover:bg-[#f1f5f9] dark:border-[#1e3a6e] dark:bg-[#0d1e3d] dark:text-[#9fb3d1]"
                      >
                        Fechar
                      </button>
                    </div>
                  </div>

                  {cardAberto === "receita" ? (
                    (() => {
                      const lista = abaReceita === "pagos" ? pagosMes : pendentesLista;
                      if (lista.length === 0) {
                        return (
                          <p className="py-3 text-center text-xs text-[#5a6270] dark:text-[#9fb3d1]">
                            Nenhum registro nesta aba.
                          </p>
                        );
                      }
                      return (
                        <ul className="divide-y divide-[#e2e8f0] dark:divide-[#1e3a6e]">
                          {lista.map((p) => (
                            <li
                              key={p.id}
                              className="flex items-center justify-between gap-2 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-bold text-[#021849] dark:text-white">
                                  {mapaNomeGrupo.get(p.grupo_id) ?? "Grupo"}
                                </p>
                                <p className="text-[11px] text-[#5a6270] dark:text-[#9fb3d1]">
                                  {NOMES_PLANOS[p.plano]} (
                                  {p.origem === "manual_superadmin" ? "Manual" : "Pix MP"}) ·{" "}
                                  {formatarDataHora(p.aprovado_em ?? p.criado_em)}
                                </p>
                              </div>
                              <span className="shrink-0 font-extrabold text-emerald-600 dark:text-emerald-400">
                                {abaReceita === "pagos" ? "+ " : ""}
                                {formatarMoeda(Number(p.valor))}
                              </span>
                            </li>
                          ))}
                        </ul>
                      );
                    })()
                  ) : gruposDoCard.length === 0 ? (
                    <p className="py-3 text-center text-xs text-[#5a6270] dark:text-[#9fb3d1]">
                      Nenhum grupo nesta situação.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#e2e8f0] dark:divide-[#1e3a6e]">
                      {gruposDoCard.map((g) => (
                        <li
                          key={g.id}
                          className="flex items-center justify-between gap-2 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-bold text-[#021849] dark:text-white">
                              {g.nome}
                            </p>
                            <p className="text-[11px] text-[#5a6270] dark:text-[#9fb3d1]">
                              {NOMES_PLANOS[g.situacao.planoEfetivo]} ·{" "}
                              {g.situacao.isentoCobranca
                                ? "Sem vencimento"
                                : `Vence ${formatarDataHora(g.situacao.venceEm)}`}
                            </p>
                          </div>
                          <span className="shrink-0 font-extrabold text-[#021849] dark:text-white">
                            {g.situacao.isentoCobranca
                              ? "R$ 0,00"
                              : `${formatarMoeda(PRECOS_PLANOS[g.situacao.planoEfetivo])}/mês`}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })()}
          </div>
        )}
      </section>

      {mensagem && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200">
          {mensagem}
        </div>
      )}
      {erro && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800 dark:border-red-800/60 dark:bg-red-950/50 dark:text-red-200">
          {erro}
        </div>
      )}

      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 shadow-xs sm:p-5 dark:border-[#1e3a6e] dark:bg-[#0d1e3d]">
        <div className="flex flex-col gap-2.5 border-b border-[#e2e8f0] pb-3 sm:flex-row sm:items-center sm:justify-between dark:border-[#1e3a6e]">
          <h2 className="text-sm font-extrabold text-[#021849] dark:text-white">
            Grupos ({gruposFiltrados.length})
          </h2>
          <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap">
            {[
              { id: "todos", label: "Todos" },
              { id: "cortesia", label: "Cortesia" },
              { id: "trial", label: "Trial" },
              { id: "ativo", label: "Ativos" },
              { id: "carencia", label: "Carência" },
              { id: "bloqueado", label: "Bloqueados" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFiltroStatus(tab.id)}
                className={`inline-flex min-h-9 items-center justify-center rounded-xl px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap transition sm:rounded-full sm:px-3 ${
                  filtroStatus === tab.id
                    ? "bg-[#0066e6] text-white"
                    : "bg-[#f1f5f9] text-[#475569] hover:bg-[#e2e8f0] dark:bg-[#071633] dark:text-[#9fb3d1]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {carregando ? (
          <div className="py-10">
            <AppLoader />
          </div>
        ) : gruposFiltrados.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#5a6270] dark:text-[#9fb3d1]">
            Nenhum grupo encontrado neste filtro.
          </p>
        ) : (
          <ul className="divide-y divide-[#e2e8f0] dark:divide-[#1e3a6e]">
            {gruposFiltrados.map((g) => {
              const badge = BADGE_STATUS[g.situacao.statusEfetivo];
              const ocupado = processandoId === g.id;
              return (
                <li key={g.id} className="space-y-3 py-4 first:pt-3 last:pb-0">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-[#021849] dark:text-white">
                          {g.nome}
                        </span>
                        <span className="rounded-full bg-[#e8f4ff] px-2.5 py-0.5 text-[11px] font-bold text-[#0066e6] dark:bg-[#0066e6]/25 dark:text-[#38c6ff]">
                          {NOMES_PLANOS[g.situacao.planoEfetivo]}
                          {g.situacao.emTrial && " (Trial)"}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badge.classe}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="text-xs text-[#5a6270] dark:text-[#9fb3d1]">
                        {g.ativos} membro(s) ativo(s) · Vencimento:{" "}
                        <strong className="text-[#021849] dark:text-white">
                          {g.situacao.isentoCobranca
                            ? "Isento (Cortesia)"
                            : formatarData(g.situacao.venceEm)}
                        </strong>
                        {g.situacao.diasRestantes !== null &&
                          !g.situacao.emCarencia &&
                          !g.situacao.listaBloqueada &&
                          ` (${g.situacao.diasRestantes} dia(s) restante(s))`}
                        {g.situacao.emCarencia &&
                          ` (restam ${g.situacao.diasCarenciaRestantes}d de carência)`}
                      </p>
                      {g.assinatura_aceite_em && (
                        <p className="text-[11px] text-[#5a6270] dark:text-[#9fb3d1]">
                          Termos aceitos em {formatarData(g.assinatura_aceite_em)} (versão{" "}
                          {g.assinatura_aceite_versao || "—"})
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-6 gap-1.5 sm:flex sm:flex-wrap sm:justify-end">
                      {(() => {
                        const st = g.situacao.statusEfetivo;
                        const pl = g.situacao.planoContratado;
                        const classeNeutro =
                          "border border-[#cbd5e1] bg-white text-[#1a1a2e] hover:bg-[#f8fafc] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#e2e8f0] dark:hover:bg-[#0b1f44]";
                        const classeAtivo =
                          "border border-[#0066e6] bg-[#0066e6] text-white hover:bg-[#0052bd]";
                        const classeBloqueadoAtivo =
                          "border border-red-600 bg-red-600 text-white hover:bg-red-700";

                        return (
                          <>
                            <button
                              type="button"
                              disabled={ocupado}
                              onClick={() =>
                                void executarAcao(
                                  g.id,
                                  {
                                    acao: "renovar_30",
                                    plano: "pro",
                                    registrarPagamento: true,
                                    observacao: "Renovação PRO (+30d) pelo Superadmin",
                                  },
                                  `${g.nome}: PRO renovado por +30 dias (${formatarMoeda(PRECOS_PLANOS.pro)}).`,
                                )
                              }
                              className={`col-span-2 inline-flex min-h-9 items-center justify-center rounded-lg px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap transition disabled:opacity-50 sm:col-span-1 ${
                                st === "ativo" && pl === "pro" ? classeAtivo : classeNeutro
                              }`}
                            >
                              +30d PRO
                            </button>
                            <button
                              type="button"
                              disabled={ocupado}
                              onClick={() =>
                                void executarAcao(
                                  g.id,
                                  {
                                    acao: "renovar_30",
                                    plano: "basic",
                                    registrarPagamento: true,
                                    observacao: "Renovação Basic (+30d) pelo Superadmin",
                                  },
                                  `${g.nome}: Basic renovado por +30 dias (${formatarMoeda(PRECOS_PLANOS.basic)}).`,
                                )
                              }
                              className={`col-span-2 inline-flex min-h-9 items-center justify-center rounded-lg px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap transition disabled:opacity-50 sm:col-span-1 ${
                                st === "ativo" && pl === "basic" ? classeAtivo : classeNeutro
                              }`}
                            >
                              +30d Basic
                            </button>
                            <button
                              type="button"
                              disabled={ocupado}
                              onClick={() =>
                                void executarAcao(
                                  g.id,
                                  { acao: "cortesia", plano: "pro" },
                                  `${g.nome} marcado como PRO Cortesia.`,
                                )
                              }
                              className={`col-span-2 inline-flex min-h-9 items-center justify-center rounded-lg px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap transition disabled:opacity-50 sm:col-span-1 ${
                                st === "cortesia" ? classeAtivo : classeNeutro
                              }`}
                            >
                              Cortesia PRO
                            </button>
                            <button
                              type="button"
                              disabled={ocupado}
                              onClick={() =>
                                void executarAcao(
                                  g.id,
                                  { acao: "trial_15" },
                                  `${g.nome} colocado em Trial de 15 dias (PRO).`,
                                )
                              }
                              className={`col-span-3 inline-flex min-h-9 items-center justify-center rounded-lg px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap transition disabled:opacity-50 sm:col-span-1 ${
                                st === "trial" ? classeAtivo : classeNeutro
                              }`}
                            >
                              Trial 15d
                            </button>
                            <button
                              type="button"
                              disabled={ocupado}
                              onClick={() =>
                                void executarAcao(
                                  g.id,
                                  { acao: "bloquear", plano: g.situacao.planoContratado },
                                  `${g.nome} marcado como Bloqueado (para teste/inadimplência).`,
                                )
                              }
                              className={`col-span-3 inline-flex min-h-9 items-center justify-center rounded-lg px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap transition disabled:opacity-50 sm:col-span-1 ${
                                st === "bloqueado" ? classeBloqueadoAtivo : classeNeutro
                              }`}
                            >
                              Bloquear
                            </button>
                          </>
                        );
                      })()}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-xs dark:border-[#1e3a6e] dark:bg-[#0d1e3d]">
        <h2 className="text-sm font-extrabold text-[#021849] dark:text-white">
          Histórico recente de pagamentos e solicitações
        </h2>
        {pagamentos.length === 0 ? (
          <p className="mt-2 text-xs text-[#5a6270] dark:text-[#9fb3d1]">
            Ainda não há registros de pagamentos ou solicitações de assinatura.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-[#e2e8f0] dark:divide-[#1e3a6e]">
            {pagamentos.slice(0, 20).map((p) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
              >
                <div>
                  <span className="font-bold text-[#021849] dark:text-white">
                    {mapaNomeGrupo.get(p.grupo_id) ?? "Grupo"}
                  </span>{" "}
                  · {NOMES_PLANOS[p.plano]} ({formatarMoeda(Number(p.valor))}) ·{" "}
                  <span className="text-[#5a6270] dark:text-[#9fb3d1]">
                    {p.origem === "manual_superadmin" ? "Manual Superadmin" : "Pix MP"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      p.status === "approved"
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
                        : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
                    }`}
                  >
                    {p.status === "approved" ? "Pago" : p.status}
                  </span>
                  <span className="text-[11px] text-[#5a6270] dark:text-[#9fb3d1]">
                    {formatarData(p.aprovado_em ?? p.criado_em)}
                  </span>
                  {(p.origem === "manual_superadmin" || p.status === "pending") && (
                    <button
                      type="button"
                      disabled={processandoId === p.id}
                      onClick={() => void removerPagamento(p.grupo_id, p.id)}
                      className="rounded-lg border border-red-200 px-2 py-1 text-[10px] font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-800/60 dark:text-red-300 dark:hover:bg-red-950/40"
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
    </div>
  );
}
