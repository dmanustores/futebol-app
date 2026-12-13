"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bug,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  HelpCircle,
  Image as ImageIcon,
  Lightbulb,
  MessageSquare,
  RefreshCw,
} from "lucide-react";
import { AppLoader } from "@/src/components/AppLoader";
import {
  RadarErrosTab,
  type ErroSistemaItem,
} from "@/src/components/RadarErrosTab";
import { Toast } from "@/src/components/Toast";
import {
  BUTTON_BASE,
  BUTTON_VARIANTS,
  ICON_SIZE,
  ICON_STROKE,
} from "@/src/components/uiTokens";
import { resumirRelatoLocalmente } from "@/src/domain/resumo-relato";
import type { StatusFeedback, TipoFeedback } from "@/src/schemas/feedback";

interface FeedbackItem {
  id: string;
  tipo: TipoFeedback;
  mensagem: string;
  resumo: string | null;
  rota: string | null;
  rotas_recentes: string[];
  user_agent: string | null;
  viewport: string | null;
  pwa: boolean | null;
  print_url: string | null;
  status: StatusFeedback;
  status_radar?: "resolvido" | "ignorado";
  origem_radar?: string;
  nota_interna: string | null;
  criado_em: string;
  atualizado_em: string;
  usuario_nome: string;
  usuario_is_superadmin?: boolean;
  grupo_nome: string | null;
}

const LABEL_TIPO: Record<TipoFeedback, string> = {
  bug: "Erro",
  sugestao: "Sugestão",
  duvida: "Dúvida",
};

const CLASSE_TIPO: Record<TipoFeedback, string> = {
  bug: "border-red-200 bg-red-50 text-red-700",
  sugestao: "border-[#bfdbfe] bg-[#e8f4ff] text-[#0066e6]",
  duvida: "border-amber-200 bg-amber-50 text-amber-800",
};

const OPCOES_STATUS: { valor: StatusFeedback; label: string }[] = [
  { valor: "novo", label: "Novo" },
  { valor: "em_analise", label: "Em análise" },
  { valor: "resolvido", label: "Resolvido" },
];

function formatarDataBr(iso: string): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: "America/Sao_Paulo",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function TipoBadge({ tipo }: { tipo: TipoFeedback }) {
  const props = {
    size: ICON_SIZE.sm,
    strokeWidth: ICON_STROKE,
    "aria-hidden": true as const,
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${CLASSE_TIPO[tipo]}`}
    >
      {tipo === "bug" && <Bug {...props} />}
      {tipo === "sugestao" && <Lightbulb {...props} />}
      {tipo === "duvida" && <HelpCircle {...props} />}
      <span>{LABEL_TIPO[tipo]}</span>
    </span>
  );
}

function montarTextoAntigravity(item: FeedbackItem): string {
  const linhas = [
    `[${LABEL_TIPO[item.tipo]}] ${item.mensagem}`,
    `Tela: ${item.rota || "Não informada"}`,
  ];
  if (item.rotas_recentes.length > 0) {
    linhas.push(`Telas anteriores: ${item.rotas_recentes.join(" → ")}`);
  }
  linhas.push(
    `Grupo: ${item.grupo_nome || "Sem grupo"} | Jogador: ${item.usuario_nome}`,
  );
  linhas.push(
    `Aparelho: ${item.user_agent || "Não informado"} | Tela: ${item.viewport || "Não informada"} | Modo: ${
      item.pwa === null
        ? "Não informado"
        : item.pwa
          ? "PWA instalado"
          : "Navegador"
    }`,
  );
  linhas.push(`Data: ${formatarDataBr(item.criado_em)}`);
  if (item.print_url) {
    linhas.push("Print: anexado pelo jogador");
  }
  if (item.nota_interna) {
    linhas.push(`Nota interna: ${item.nota_interna}`);
  }
  return linhas.join("\n");
}

export function FeedbacksSuperadminClient() {
  const [abaAtiva, setAbaAtiva] = useState<"relatos" | "radar" | "historico">(
    "relatos",
  );
  const [errosNovosCount, setErrosNovosCount] = useState(0);
  const [errosHistoricoCount, setErrosHistoricoCount] = useState(0);
  const [feedbacks, setFeedbacks] = useState<FeedbackItem[]>([]);
  const [novosCount, setNovosCount] = useState(0);
  const [resolvidosCount, setResolvidosCount] = useState(0);
  const [filtroStatus, setFiltroStatus] = useState<"" | "novo" | "em_analise">(
    "",
  );
  const [filtroTipo, setFiltroTipo] = useState<"" | TipoFeedback>("");
  const [carregando, setCarregando] = useState(true);
  const [salvandoIds, setSalvandoIds] = useState<Record<string, boolean>>({});
  const [expandidoId, setExpandidoId] = useState<string | null>(null);
  const [notasEditadas, setNotasEditadas] = useState<Record<string, string>>(
    {},
  );
  const [copiadoId, setCopiadoId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTipo, setToastTipo] = useState<"sucesso" | "erro">("sucesso");

  const [recarregarSeq, setRecarregarSeq] = useState(0);

  const fecharToast = useCallback(() => setToastMsg(null), []);

  useEffect(() => {
    if (abaAtiva === "radar") return;
    let cancelado = false;

    async function buscarFeedbacks() {
      try {
        const params = new URLSearchParams();
        if (abaAtiva === "historico") {
          params.set("status", "resolvido");
        } else if (filtroStatus) {
          params.set("status", filtroStatus);
        } else {
          params.set("ativos", "1");
        }
        if (filtroTipo && filtroTipo !== "bug") {
          params.set("tipo", filtroTipo);
        }
        const query = params.toString();

        const precisaErrosHistorico =
          abaAtiva === "historico" && (!filtroTipo || filtroTipo === "bug");
        const precisaFeedbacks =
          abaAtiva !== "historico" || !filtroTipo || filtroTipo !== "bug";

        const [resFeedbacks, resErros] = await Promise.all([
          precisaFeedbacks
            ? fetch(`/api/superadmin/feedbacks${query ? `?${query}` : ""}`, {
                cache: "no-store",
              })
            : Promise.resolve(null),
          precisaErrosHistorico
            ? fetch("/api/superadmin/erros?historico=1", { cache: "no-store" })
            : Promise.resolve(null),
        ]);

        const json = resFeedbacks
          ? ((await resFeedbacks.json().catch(() => ({}))) as {
              feedbacks?: FeedbackItem[];
              novosCount?: number;
              resolvidosCount?: number;
              erro?: string;
            })
          : { feedbacks: [] as FeedbackItem[] };

        const jsonErros = resErros
          ? ((await resErros.json().catch(() => ({}))) as {
              erros?: ErroSistemaItem[];
              novosCount?: number;
              historicoCount?: number;
              erro?: string;
            })
          : null;

        if (cancelado) return;

        if (resFeedbacks && !resFeedbacks.ok) {
          setToastTipo("erro");
          setToastMsg(json.erro || "Não foi possível carregar os feedbacks.");
          return;
        }
        if (resErros && !resErros.ok) {
          setToastTipo("erro");
          setToastMsg(
            jsonErros?.erro || "Não foi possível carregar o histórico de erros.",
          );
          return;
        }

        const listaFeedbacks = json.feedbacks ?? [];
        const listaErrosConvertidos: FeedbackItem[] = (
          jsonErros?.erros ?? []
        ).map((err) => ({
          id: `erro-${err.id}`,
          tipo: "bug",
          mensagem: err.codigo ? `[${err.codigo}] ${err.mensagem}` : err.mensagem,
          resumo: err.resumo,
          rota: err.rota,
          rotas_recentes: err.rotas_recentes,
          user_agent: err.user_agent,
          viewport: err.viewport,
          pwa: err.pwa,
          print_url: err.print_url,
          status: "resolvido",
          status_radar:
            err.status === "ignorado" ? "ignorado" : "resolvido",
          origem_radar: err.origem,
          nota_interna: err.nota_interna,
          criado_em: err.primeiro_visto_em,
          atualizado_em: err.atualizado_em,
          usuario_nome: err.ultimo_usuario_nome || "Sistema",
          usuario_is_superadmin: Boolean(err.ultimo_usuario_is_superadmin),
          grupo_nome: err.ultimo_grupo_nome,
        }));

        const listaCombinada =
          abaAtiva === "historico"
            ? [...listaFeedbacks, ...listaErrosConvertidos].sort(
                (a, b) =>
                  new Date(b.atualizado_em).getTime() -
                  new Date(a.atualizado_em).getTime(),
              )
            : listaFeedbacks;

        setFeedbacks(listaCombinada);
        if (typeof json.novosCount === "number") {
          setNovosCount(json.novosCount);
        }
        if (typeof json.resolvidosCount === "number") {
          setResolvidosCount(json.resolvidosCount);
        }
        if (typeof jsonErros?.historicoCount === "number") {
          setErrosHistoricoCount(jsonErros.historicoCount);
        }
        if (typeof jsonErros?.novosCount === "number") {
          setErrosNovosCount(jsonErros.novosCount);
        }
        setNotasEditadas((prev) => {
          const prox = { ...prev };
          for (const f of listaCombinada) {
            if (prox[f.id] === undefined) {
              prox[f.id] = f.nota_interna ?? "";
            }
          }
          return prox;
        });
      } catch {
        if (!cancelado) {
          setToastTipo("erro");
          setToastMsg("Erro de conexão ao carregar os feedbacks.");
        }
      } finally {
        if (!cancelado) {
          setCarregando(false);
        }
      }
    }

    void buscarFeedbacks();
    return () => {
      cancelado = true;
    };
  }, [abaAtiva, filtroStatus, filtroTipo, recarregarSeq]);

  useEffect(() => {
    let cancelado = false;
    fetch("/api/superadmin/erros?status=novo", { cache: "no-store" })
      .then((r) => r.json())
      .then((json: { novosCount?: number; historicoCount?: number }) => {
        if (!cancelado) {
          if (typeof json.novosCount === "number") {
            setErrosNovosCount(json.novosCount);
          }
          if (typeof json.historicoCount === "number") {
            setErrosHistoricoCount(json.historicoCount);
          }
        }
      })
      .catch(() => {
        // Ignora falha silenciosa na pré-contagem
      });
    return () => {
      cancelado = true;
    };
  }, []);

  function recarregarLista() {
    setCarregando(true);
    setRecarregarSeq((n) => n + 1);
  }

  async function atualizarFeedback(
    feedbackId: string,
    payload: { status?: StatusFeedback; nota_interna?: string | null },
    mensagemSucesso: string,
  ) {
    if (salvandoIds[feedbackId]) return;
    setSalvandoIds((prev) => ({ ...prev, [feedbackId]: true }));
    try {
      const res = await fetch(`/api/superadmin/feedbacks/${feedbackId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as {
        erro?: string;
        feedback?: {
          id: string;
          status: StatusFeedback;
          nota_interna: string | null;
          atualizado_em: string;
        };
      };

      if (!res.ok || !json.feedback) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível atualizar o relato.");
        return;
      }

      const atualizado = json.feedback;
      setFeedbacks((prev) => {
        const antigo = prev.find((f) => f.id === feedbackId);
        if (antigo && antigo.status !== atualizado.status) {
          if (antigo.status === "novo" && atualizado.status !== "novo") {
            setNovosCount((c) => Math.max(0, c - 1));
          } else if (antigo.status !== "novo" && atualizado.status === "novo") {
            setNovosCount((c) => c + 1);
          }

          if (antigo.status !== "resolvido" && atualizado.status === "resolvido") {
            setResolvidosCount((c) => c + 1);
          } else if (
            antigo.status === "resolvido" &&
            atualizado.status !== "resolvido"
          ) {
            setResolvidosCount((c) => Math.max(0, c - 1));
          }
        }

        const deveSairDaAba =
          (abaAtiva === "relatos" && atualizado.status === "resolvido") ||
          (abaAtiva === "historico" && atualizado.status !== "resolvido");

        if (deveSairDaAba) {
          return prev.filter((f) => f.id !== feedbackId);
        }

        return prev.map((f) =>
          f.id === feedbackId
            ? {
                ...f,
                status: atualizado.status,
                nota_interna: atualizado.nota_interna,
                atualizado_em: atualizado.atualizado_em,
              }
            : f,
        );
      });

      setToastTipo("sucesso");
      setToastMsg(mensagemSucesso);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão ao atualizar o relato.");
    } finally {
      setSalvandoIds((prev) => {
        const next = { ...prev };
        delete next[feedbackId];
        return next;
      });
    }
  }

  async function copiarParaAntigravity(item: FeedbackItem) {
    try {
      await navigator.clipboard.writeText(montarTextoAntigravity(item));
      setCopiadoId(item.id);
      setToastTipo("sucesso");
      setToastMsg("Contexto copiado para a área de transferência.");
      window.setTimeout(() => {
        setCopiadoId((atual) => (atual === item.id ? null : atual));
      }, 2000);
    } catch {
      setToastTipo("erro");
      setToastMsg("Não foi possível copiar automaticamente.");
    }
  }

  return (
    <div className="space-y-5">
      <Toast mensagem={toastMsg} tipo={toastTipo} onFechar={fecharToast} />

      <section className="rounded-2xl bg-gradient-to-br from-[#021849] via-[#06204f] to-[#0a2a6b] p-5 text-white shadow-sm">
        <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-white">
          <MessageSquare
            size={ICON_SIZE.lg}
            strokeWidth={ICON_STROKE}
            aria-hidden="true"
          />
          <span>Feedbacks</span>
        </h1>
        <p className="mt-1 text-xs text-[#c5d5e9]">
          Acompanhe erros, sugestões e dúvidas enviados pelo app (até 100 mais
          recentes).
        </p>

        <div className="mt-4 flex items-center justify-between gap-3">
          <span className="inline-flex min-h-9 items-center rounded-full border border-[#38c6ff]/35 bg-[#0066e6]/30 px-3.5 py-1 text-xs font-bold text-[#38c6ff]">
            {abaAtiva === "relatos"
              ? `${novosCount} ${novosCount === 1 ? "novo" : "novos"}`
              : abaAtiva === "radar"
                ? `${errosNovosCount} ${errosNovosCount === 1 ? "erro novo" : "erros novos"}`
                : `${resolvidosCount + errosHistoricoCount} ${
                    resolvidosCount + errosHistoricoCount === 1
                      ? "concluído"
                      : "concluídos"
                  }`}
          </span>

          {abaAtiva !== "radar" && (
            <button
              type="button"
              onClick={recarregarLista}
              disabled={carregando}
              aria-label="Atualizar lista de feedbacks"
              className="tap-target inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#38c6ff]/35 bg-[#0066e6]/30 px-3.5 py-1 text-xs font-bold text-[#38c6ff] transition hover:bg-[#0066e6]/45 disabled:opacity-50"
            >
              <RefreshCw
                size={ICON_SIZE.sm}
                strokeWidth={ICON_STROKE}
                aria-hidden="true"
              />
              <span>Atualizar</span>
            </button>
          )}
        </div>
      </section>

      {/* Abas: Relatos dos jogadores, Radar automático de erros e Histórico */}
      <div
        role="tablist"
        aria-label="Visualizações de feedbacks e erros"
        className="flex items-center gap-1 rounded-2xl border border-[#e2e8f0] bg-white p-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={abaAtiva === "relatos"}
          onClick={() => {
            if (abaAtiva !== "relatos") {
              setCarregando(true);
              if (filtroTipo === "bug") setFiltroTipo("");
              setAbaAtiva("relatos");
            }
          }}
          className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-xl px-2 py-2 text-xs font-bold whitespace-nowrap transition ${
            abaAtiva === "relatos"
              ? "bg-[#0066e6] text-white shadow-xs"
              : "text-[#5a6270] hover:bg-[#f1f5f9] hover:text-[#1a1a2e]"
          }`}
        >
          <span>Relatos</span>
          <span
            className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
              abaAtiva === "relatos"
                ? "bg-white/20 text-white"
                : "bg-[#f1f5f9] text-[#5a6270]"
            }`}
          >
            {novosCount}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={abaAtiva === "radar"}
          onClick={() => setAbaAtiva("radar")}
          className={`inline-flex min-h-11 flex-[1.25] items-center justify-center gap-1 rounded-xl px-2 py-2 text-xs font-bold whitespace-nowrap transition ${
            abaAtiva === "radar"
              ? "bg-[#0066e6] text-white shadow-xs"
              : "text-[#5a6270] hover:bg-[#f1f5f9] hover:text-[#1a1a2e]"
          }`}
        >
          <span>Radar de erros</span>
          <span
            className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
              abaAtiva === "radar"
                ? "bg-white/20 text-white"
                : errosNovosCount > 0
                  ? "bg-red-50 text-red-700"
                  : "bg-[#f1f5f9] text-[#5a6270]"
            }`}
          >
            {errosNovosCount}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={abaAtiva === "historico"}
          onClick={() => {
            if (abaAtiva !== "historico") {
              setCarregando(true);
              setAbaAtiva("historico");
            }
          }}
          className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-xl px-2 py-2 text-xs font-bold whitespace-nowrap transition ${
            abaAtiva === "historico"
              ? "bg-[#0066e6] text-white shadow-xs"
              : "text-[#5a6270] hover:bg-[#f1f5f9] hover:text-[#1a1a2e]"
          }`}
        >
          <span>Histórico</span>
          <span
            className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
              abaAtiva === "historico"
                ? "bg-white/20 text-white"
                : "bg-[#f1f5f9] text-[#5a6270]"
            }`}
          >
            {resolvidosCount + errosHistoricoCount}
          </span>
        </button>
      </div>

      {abaAtiva === "radar" ? (
        <RadarErrosTab
          onNovosCountChange={setErrosNovosCount}
          onHistoricoCountChange={setErrosHistoricoCount}
        />
      ) : (
        <>
          {/* Filtros */}
      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4">
        <div
          className={`grid grid-cols-1 gap-3 ${
            abaAtiva === "relatos" ? "sm:grid-cols-2" : ""
          }`}
        >
          {abaAtiva === "relatos" && (
            <div>
              <label
                htmlFor="filtro-status-feedback"
                className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#5a6270]"
              >
                Status
              </label>
              <select
                id="filtro-status-feedback"
                value={filtroStatus}
                onChange={(e) => {
                  setCarregando(true);
                  setFiltroStatus(
                    e.target.value as "" | "novo" | "em_analise",
                  );
                }}
                className="min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 text-sm font-medium text-[#1a1a2e]"
              >
                <option value="">Todos os ativos</option>
                <option value="novo">Novo</option>
                <option value="em_analise">Em análise</option>
              </select>
            </div>
          )}
          <div>
            <label
              htmlFor="filtro-tipo-feedback"
              className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#5a6270]"
            >
              Tipo
            </label>
            <select
              id="filtro-tipo-feedback"
              value={filtroTipo}
              onChange={(e) => {
                setCarregando(true);
                setFiltroTipo(e.target.value as "" | TipoFeedback);
              }}
              className="min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 text-sm font-medium text-[#1a1a2e]"
            >
              <option value="">Todos os tipos</option>
              {abaAtiva === "historico" && <option value="bug">Erro</option>}
              <option value="sugestao">Sugestão</option>
              <option value="duvida">Dúvida</option>
            </select>
          </div>
        </div>
      </section>

      {carregando ? (
        <AppLoader mensagem="Carregando relatos..." />
      ) : feedbacks.length === 0 ? (
        <section className="rounded-2xl border border-[#e2e8f0] bg-white p-8 text-center">
          <p className="text-sm font-semibold text-[#1a1a2e]">
            {abaAtiva === "historico"
              ? "Nenhum relato resolvido no histórico."
              : "Nenhum relato ativo encontrado para os filtros selecionados."}
          </p>
          <p className="mt-1 text-xs text-[#5a6270]">
            {abaAtiva === "historico"
              ? "Os casos marcados como Resolvido aparecem aqui por até 90 dias."
              : "Quando os jogadores enviarem erros, sugestões ou dúvidas pelo menu Mais, eles aparecerão aqui."}
          </p>
        </section>
      ) : (
        <section className="space-y-4">
          {feedbacks.map((item) => {
            const salvando = Boolean(salvandoIds[item.id]);
            const expandido = expandidoId === item.id;
            const copiado = copiadoId === item.id;
            const notaAtual = notasEditadas[item.id] ?? "";
            const notaAlterada = notaAtual.trim() !== (item.nota_interna ?? "");

            return (
              <article
                key={item.id}
                className="space-y-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <TipoBadge tipo={item.tipo} />
                    <span className="text-xs font-bold text-[#1a1a2e]">
                      {item.usuario_nome}
                    </span>
                    {item.usuario_is_superadmin && (
                      <span className="inline-flex items-center rounded-full border border-orange-300 bg-orange-50 px-2 py-0.5 text-[11px] font-bold text-orange-700 dark:border-orange-400/50 dark:bg-orange-500/20 dark:text-orange-200">
                        SuperAdmin
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="truncate rounded-full bg-[#f1f5f9] px-2.5 py-0.5 text-xs font-medium text-[#5a6270]">
                      {item.grupo_nome || "Sem grupo"}
                    </span>
                    {item.status === "em_analise" ? (
                      <time
                        dateTime={item.atualizado_em}
                        className="inline-flex shrink-0 items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800"
                      >
                        Em análise · {formatarDataBr(item.atualizado_em)}
                      </time>
                    ) : item.status === "resolvido" ? (
                      <time
                        dateTime={item.atualizado_em}
                        className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                          item.status_radar === "ignorado"
                            ? "border-red-200 bg-red-50 text-red-700"
                            : "border-emerald-200 bg-emerald-50 text-emerald-800"
                        }`}
                      >
                        {item.status_radar === "ignorado"
                          ? "Ignorado"
                          : "Resolvido"}{" "}
                        · {formatarDataBr(item.atualizado_em)}
                      </time>
                    ) : (
                      <time
                        dateTime={item.criado_em}
                        className="shrink-0 text-xs font-medium text-[#5a6270]"
                      >
                        {formatarDataBr(item.criado_em)}
                      </time>
                    )}
                  </div>
                </div>

                <p className="text-sm font-semibold leading-snug text-[#1a1a2e]">
                  {item.resumo || resumirRelatoLocalmente(item.mensagem)}
                </p>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandidoId((atual) =>
                        atual === item.id ? null : item.id,
                      )
                    }
                    aria-expanded={expandido}
                    className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3 text-xs font-bold text-[#1a1a2e] transition hover:bg-[#f1f5f9]"
                  >
                    <span>
                      {expandido
                        ? "Ocultar detalhes"
                        : item.status === "resolvido"
                          ? "Ver relato e detalhes"
                          : "Analisar e alterar status"}
                    </span>
                    {expandido ? (
                      <ChevronUp
                        size={ICON_SIZE.sm}
                        strokeWidth={ICON_STROKE}
                        aria-hidden="true"
                      />
                    ) : (
                      <ChevronDown
                        size={ICON_SIZE.sm}
                        strokeWidth={ICON_STROKE}
                        aria-hidden="true"
                      />
                    )}
                  </button>

                  {item.print_url && (
                    <a
                      href={item.print_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Ver print anexado"
                      title="Ver print anexado"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] text-[#0066e6] transition hover:bg-[#d6ebff] active:scale-[0.98]"
                    >
                      <ImageIcon
                        size={ICON_SIZE.md}
                        strokeWidth={ICON_STROKE}
                        aria-hidden="true"
                      />
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => copiarParaAntigravity(item)}
                    aria-label={
                      copiado
                        ? "Contexto copiado"
                        : "Copiar contexto para o Antigravity"
                    }
                    title={
                      copiado
                        ? "Copiado!"
                        : "Copiar contexto para o Antigravity"
                    }
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition active:scale-[0.98] ${
                      copiado
                        ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                        : "border-[#cbd5e1] bg-white text-[#1a1a2e] hover:bg-[#f1f5f9] dark:border-[#274884] dark:bg-[#0d1e3d] dark:text-[#f1f5f9] dark:hover:bg-[#18366b]"
                    }`}
                  >
                    {copiado ? (
                      <Check
                        size={ICON_SIZE.md}
                        strokeWidth={ICON_STROKE}
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy
                        size={ICON_SIZE.md}
                        strokeWidth={ICON_STROKE}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                </div>

                {expandido && (
                  <div className="space-y-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-4 text-xs text-[#5a6270]">
                    <div>
                      <p className="mb-1 font-bold text-[#1a1a2e]">
                        Relato completo
                      </p>
                      <p className="whitespace-pre-wrap break-words rounded-lg border border-[#e2e8f0] bg-white p-3 text-xs leading-relaxed text-[#1a1a2e]">
                        {item.mensagem}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <p>
                        <strong className="text-[#1a1a2e]">Enviado em:</strong>{" "}
                        {formatarDataBr(item.criado_em)}
                        {item.atualizado_em !== item.criado_em && (
                          <>
                            {" "}·{" "}
                            <strong className="text-[#1a1a2e]">
                              Atualizado em:
                            </strong>{" "}
                            {formatarDataBr(item.atualizado_em)}
                          </>
                        )}
                      </p>
                      <p>
                        <strong className="text-[#1a1a2e]">Tela:</strong>{" "}
                        {item.rota || "Não informada"}
                      </p>
                      {item.rotas_recentes.length > 0 && (
                        <p>
                          <strong className="text-[#1a1a2e]">
                            Telas anteriores:
                          </strong>{" "}
                          {item.rotas_recentes.join(" → ")}
                        </p>
                      )}
                      <p>
                        <strong className="text-[#1a1a2e]">Viewport:</strong>{" "}
                        {item.viewport || "Não informada"} ·{" "}
                        <strong className="text-[#1a1a2e]">Modo:</strong>{" "}
                        {item.pwa === null
                          ? "Não informado"
                          : item.pwa
                            ? "PWA instalado"
                            : "Navegador"}
                      </p>
                      <p className="break-all">
                        <strong className="text-[#1a1a2e]">User-Agent:</strong>{" "}
                        {item.user_agent || "Não informado"}
                      </p>
                    </div>

                    {item.status === "resolvido" ? (
                      item.nota_interna ? (
                        <div className="border-t border-[#e2e8f0] pt-3">
                          <p className="mb-1 text-xs font-bold uppercase tracking-wider text-[#5a6270]">
                            Nota interna (só superadmin)
                          </p>
                          <p className="whitespace-pre-wrap rounded-lg border border-[#e2e8f0] bg-white px-3 py-2 text-xs text-[#1a1a2e]">
                            {item.nota_interna}
                          </p>
                        </div>
                      ) : null
                    ) : (
                      <div className="flex flex-col gap-2 border-t border-[#e2e8f0] pt-3 sm:flex-row sm:items-end">
                        <div className="flex-1">
                          <label
                            htmlFor={`nota-${item.id}`}
                            className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#5a6270]"
                          >
                            Nota interna (só superadmin)
                          </label>
                          <input
                            id={`nota-${item.id}`}
                            type="text"
                            maxLength={1000}
                            value={notaAtual}
                            onChange={(e) =>
                              setNotasEditadas((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                            placeholder="Ex.: Reproduzido no iPhone, corrigido no commit..."
                            className="min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 text-sm text-[#1a1a2e]"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={salvando || !notaAlterada}
                          onClick={() =>
                            atualizarFeedback(
                              item.id,
                              { nota_interna: notaAtual.trim() || null },
                              "Nota interna salva.",
                            )
                          }
                          className={`${BUTTON_BASE} ${BUTTON_VARIANTS.primary} shrink-0 text-xs`}
                        >
                          Salvar nota
                        </button>
                      </div>
                    )}

                    <div className="border-t border-[#e2e8f0] pt-3">
                      {item.status === "resolvido" ? (
                        <span
                          className={`inline-flex min-h-11 items-center rounded-xl border px-3.5 py-2 text-xs font-bold ${
                            item.status_radar === "ignorado"
                              ? "border-red-200 bg-red-50 text-red-700"
                              : "border-emerald-300 bg-emerald-50 text-emerald-800"
                          }`}
                        >
                          {item.status_radar === "ignorado"
                            ? "Ignorado · encerrado"
                            : "Concluído · não pode ser reaberto"}
                        </span>
                      ) : (
                        <div className="grid grid-cols-3 gap-2">
                          {OPCOES_STATUS.map((op) => {
                            const ativo = item.status === op.valor;
                            return (
                              <button
                                key={op.valor}
                                type="button"
                                disabled={salvando || ativo}
                                onClick={() =>
                                  atualizarFeedback(
                                    item.id,
                                    { status: op.valor },
                                    `Status alterado para ${op.label}.`,
                                  )
                                }
                                className={`min-h-11 rounded-xl border px-3 py-2 text-xs font-bold transition disabled:cursor-default ${
                                  ativo
                                    ? op.valor === "em_analise"
                                      ? "border-amber-300 bg-amber-50 text-amber-800"
                                      : "border-[#0066e6] bg-[#e8f4ff] text-[#0066e6]"
                                    : "border-[#e2e8f0] bg-white text-[#5a6270] hover:bg-[#f1f5f9] hover:text-[#1a1a2e]"
                                }`}
                              >
                                {op.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}
        </>
      )}
    </div>
  );
}
