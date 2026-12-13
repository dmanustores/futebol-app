"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import {
  Activity,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Image as ImageIcon,
  RefreshCw,
} from "lucide-react";
import { AppLoader } from "@/src/components/AppLoader";
import { Toast } from "@/src/components/Toast";
import {
  BUTTON_BASE,
  BUTTON_VARIANTS,
  ICON_SIZE,
  ICON_STROKE,
} from "@/src/components/uiTokens";
import { resumirRelatoLocalmente } from "@/src/domain/resumo-relato";
import type {
  NivelErroSistema,
  OrigemErroSistema,
  StatusErroSistema,
} from "@/src/schemas/erros-sistema";

export interface ErroSistemaItem {
  id: string;
  assinatura: string;
  origem: OrigemErroSistema;
  nivel: NivelErroSistema;
  codigo: string | null;
  mensagem: string;
  resumo: string | null;
  detalhe_tecnico: string | null;
  rota: string | null;
  rotas_recentes: string[];
  metodo_http: string | null;
  user_agent: string | null;
  viewport: string | null;
  pwa: boolean | null;
  print_url: string | null;
  ocorrencias: number;
  status: StatusErroSistema;
  nota_interna: string | null;
  primeiro_visto_em: string;
  ultimo_visto_em: string;
  atualizado_em: string;
  ultimo_usuario_nome: string | null;
  ultimo_usuario_is_superadmin?: boolean;
  ultimo_grupo_nome: string | null;
}

function obterOrigemExibicao(item: ErroSistemaItem): {
  label: string;
  classe: string;
} {
  if (
    item.origem === "feedback_usuario" &&
    item.ultimo_usuario_is_superadmin
  ) {
    return {
      label: "SuperAdmin",
      classe:
        "border-orange-300 bg-orange-50 text-orange-700 dark:border-orange-400/50 dark:bg-orange-500/20 dark:text-orange-200",
    };
  }
  return {
    label: LABEL_ORIGEM[item.origem],
    classe: CLASSE_ORIGEM[item.origem],
  };
}

const LABEL_ORIGEM: Record<OrigemErroSistema, string> = {
  api_500: "API 500",
  react_render: "Tela React",
  client_js: "JS Navegador",
  client_fetch: "Fetch 5xx",
  feedback_usuario: "Relato do jogador",
  pagamento_pix: "Pagamento Pix",
};

const CLASSE_ORIGEM: Record<OrigemErroSistema, string> = {
  api_500: "border-red-200 bg-red-50 text-red-700",
  react_render: "border-amber-200 bg-amber-50 text-amber-800",
  client_js: "border-[#bfdbfe] bg-[#e8f4ff] text-[#0066e6]",
  client_fetch: "border-red-200 bg-red-50 text-red-700",
  feedback_usuario: "border-amber-200 bg-amber-50 text-amber-800",
  pagamento_pix: "border-violet-200 bg-violet-50 text-violet-800",
};

const LABEL_STATUS: Record<StatusErroSistema, string> = {
  novo: "Novo",
  em_analise: "Em análise",
  resolvido: "Resolvido",
  ignorado: "Ignorado",
};

const CLASSE_STATUS: Record<StatusErroSistema, string> = {
  novo: "border-[#0066e6] bg-[#e8f4ff] text-[#0066e6]",
  em_analise: "border-amber-300 bg-amber-50 text-amber-800",
  resolvido: "border-emerald-300 bg-emerald-50 text-emerald-800",
  ignorado: "border-red-200 bg-red-50 text-red-700",
};

const OPCOES_STATUS: { valor: StatusErroSistema; label: string }[] = [
  { valor: "novo", label: "Novo" },
  { valor: "em_analise", label: "Em análise" },
  { valor: "resolvido", label: "Resolvido" },
  { valor: "ignorado", label: "Ignorado" },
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

function montarTextoAntigravityErro(item: ErroSistemaItem): string {
  const origemExibicao = obterOrigemExibicao(item);
  const linhas = [
    `[Radar: ${origemExibicao.label}${item.nivel === "fatal" ? " · FATAL" : ""}] ${item.mensagem}`,
    `Código: ${item.codigo || "Não informado"} | Ocorrências: ${item.ocorrencias}x | Status: ${LABEL_STATUS[item.status]}`,
    `Rota: ${item.metodo_http ? `${item.metodo_http} ` : ""}${item.rota || "Não informada"}`,
  ];
  if (item.rotas_recentes.length > 0) {
    linhas.push(`Telas anteriores: ${item.rotas_recentes.join(" → ")}`);
  }
  linhas.push(
    `Último grupo: ${item.ultimo_grupo_nome || "Sem grupo"} | Último usuário: ${item.ultimo_usuario_nome || "Anônimo"}`,
  );
  linhas.push(
    `Primeiro visto: ${formatarDataBr(item.primeiro_visto_em)} | Último visto: ${formatarDataBr(item.ultimo_visto_em)}`,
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
  if (item.detalhe_tecnico) {
    linhas.push(`Detalhe técnico:\n${item.detalhe_tecnico}`);
  }
  if (item.nota_interna) {
    linhas.push(`Nota interna: ${item.nota_interna}`);
  }
  return linhas.join("\n");
}

interface RadarErrosTabProps {
  onNovosCountChange?: (count: number) => void;
  onHistoricoCountChange?: (count: number) => void;
}

export function RadarErrosTab({
  onNovosCountChange,
  onHistoricoCountChange,
}: RadarErrosTabProps) {
  const [erros, setErros] = useState<ErroSistemaItem[]>([]);
  const [filtroStatus, setFiltroStatus] = useState<"" | StatusErroSistema>("");
  const [filtroOrigem, setFiltroOrigem] = useState<"" | OrigemErroSistema>("");
  const [carregando, setCarregando] = useState(true);
  const [expandidoId, setExpandidoId] = useState<string | null>(null);
  const [salvandoId, setSalvandoId] = useState<string | null>(null);
  const [notasEditadas, setNotasEditadas] = useState<Record<string, string>>(
    {},
  );
  const [copiadoId, setCopiadoId] = useState<string | null>(null);
  const [recarregarSeq, setRecarregarSeq] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTipo, setToastTipo] = useState<"sucesso" | "erro">("sucesso");

  const fecharToast = useCallback(() => setToastMsg(null), []);

  useEffect(() => {
    let cancelado = false;

    async function buscarErros() {
      try {
        const params = new URLSearchParams();
        if (filtroStatus) {
          params.set("status", filtroStatus);
        } else {
          params.set("ativos", "1");
        }
        if (filtroOrigem) params.set("origem", filtroOrigem);
        const query = params.toString();

        const res = await fetch(
          `/api/superadmin/erros${query ? `?${query}` : ""}`,
          { cache: "no-store" },
        );
        const json = (await res.json().catch(() => ({}))) as {
          erros?: ErroSistemaItem[];
          novosCount?: number;
          historicoCount?: number;
          erro?: string;
        };

        if (cancelado) return;

        if (!res.ok) {
          setToastTipo("erro");
          setToastMsg(json.erro || "Não foi possível carregar o radar de erros.");
          return;
        }

        const lista = json.erros ?? [];
        setErros(lista);
        onNovosCountChange?.(json.novosCount ?? 0);
        if (typeof json.historicoCount === "number") {
          onHistoricoCountChange?.(json.historicoCount);
        }
        setNotasEditadas((prev) => {
          const prox = { ...prev };
          for (const item of lista) {
            if (prox[item.id] === undefined) {
              prox[item.id] = item.nota_interna ?? "";
            }
          }
          return prox;
        });
      } catch {
        if (!cancelado) {
          setToastTipo("erro");
          setToastMsg("Erro de conexão ao carregar o radar de erros.");
        }
      } finally {
        if (!cancelado) {
          setCarregando(false);
        }
      }
    }

    void buscarErros();
    return () => {
      cancelado = true;
    };
  }, [
    filtroStatus,
    filtroOrigem,
    recarregarSeq,
    onNovosCountChange,
    onHistoricoCountChange,
  ]);

  function recarregar() {
    setCarregando(true);
    setRecarregarSeq((n) => n + 1);
  }

  async function atualizarErro(
    erroId: string,
    payload: { status?: StatusErroSistema; nota_interna?: string | null },
    mensagemSucesso: string,
  ) {
    setSalvandoId(erroId);
    try {
      const res = await fetch(`/api/superadmin/erros/${erroId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as {
        erro?: string;
        erroItem?: {
          id: string;
          status: StatusErroSistema;
          nota_interna: string | null;
          atualizado_em: string;
        };
      };

      if (!res.ok || !json.erroItem) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível atualizar o registro.");
        return;
      }

      const atualizado = json.erroItem;
      const antigo = erros.find((e) => e.id === erroId);
      const mudouStatus = Boolean(antigo && antigo.status !== atualizado.status);
      const listaMapeada = erros.map((e) =>
        e.id === erroId
          ? {
              ...e,
              status: atualizado.status,
              nota_interna: atualizado.nota_interna,
              atualizado_em: atualizado.atualizado_em,
            }
          : e,
      );
      const foiParaHistorico =
        atualizado.status === "resolvido" || atualizado.status === "ignorado";
      const deveSairDaLista =
        foiParaHistorico ||
        (filtroStatus && mudouStatus && atualizado.status !== filtroStatus);

      const listaFinal = deveSairDaLista
        ? listaMapeada.filter((e) => e.id !== erroId)
        : listaMapeada;

      setErros(listaFinal);

      if (mudouStatus) {
        if (foiParaHistorico) {
          recarregar();
        } else if (!filtroStatus || filtroStatus === "novo") {
          onNovosCountChange?.(
            listaFinal.filter((e) => e.status === "novo").length,
          );
        } else if (antigo?.status === "novo" || atualizado.status === "novo") {
          recarregar();
        }
      }

      setToastTipo("sucesso");
      setToastMsg(mensagemSucesso);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão ao atualizar o registro.");
    } finally {
      setSalvandoId(null);
    }
  }

  async function copiarParaAntigravity(item: ErroSistemaItem) {
    try {
      await navigator.clipboard.writeText(montarTextoAntigravityErro(item));
      setCopiadoId(item.id);
      setToastTipo("sucesso");
      setToastMsg("Erro copiado para análise.");
      window.setTimeout(() => {
        setCopiadoId((atual) => (atual === item.id ? null : atual));
      }, 2000);
    } catch {
      setToastTipo("erro");
      setToastMsg("Não foi possível copiar automaticamente.");
    }
  }

  function renderDetalhes(item: ErroSistemaItem) {
    const salvando = salvandoId === item.id;
    const notaAtual = notasEditadas[item.id] ?? "";
    const notaAlterada = notaAtual.trim() !== (item.nota_interna ?? "");

    return (
      <div className="space-y-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-4 text-xs text-[#5a6270]">
        <div>
          <p className="mb-1 font-bold text-[#1a1a2e]">Relato / Mensagem completa</p>
          <p className="whitespace-pre-wrap break-words rounded-lg border border-[#e2e8f0] bg-white p-3 text-xs leading-relaxed text-[#1a1a2e]">
            {item.mensagem}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <p>
            <strong className="text-[#1a1a2e]">Primeiro visto:</strong>{" "}
            <span className="font-mono">{formatarDataBr(item.primeiro_visto_em)}</span>
          </p>
          <p>
            <strong className="text-[#1a1a2e]">Último visto:</strong>{" "}
            <span className="font-mono">{formatarDataBr(item.ultimo_visto_em)}</span>
          </p>
          <p>
            <strong className="text-[#1a1a2e]">Último usuário:</strong>{" "}
            {item.ultimo_usuario_nome || "Anônimo / não autenticado"}
          </p>
          <p>
            <strong className="text-[#1a1a2e]">Último grupo:</strong>{" "}
            {item.ultimo_grupo_nome || "Sem grupo"}
          </p>
          <p>
            <strong className="text-[#1a1a2e]">Viewport / Modo:</strong>{" "}
            {item.viewport || "Não informada"} ·{" "}
            {item.pwa === null
              ? "Não informado"
              : item.pwa
                ? "PWA instalado"
                : "Navegador"}
          </p>
          <p>
            <strong className="text-[#1a1a2e]">Assinatura:</strong>{" "}
            <span className="font-mono">{item.assinatura.slice(0, 12)}</span>
          </p>
          <p>
            <strong className="text-[#1a1a2e]">Última alteração:</strong>{" "}
            {formatarDataBr(item.atualizado_em)}
          </p>
        </div>

        {item.rotas_recentes.length > 0 && (
          <p>
            <strong className="text-[#1a1a2e]">Telas anteriores:</strong>{" "}
            {item.rotas_recentes.join(" → ")}
          </p>
        )}

        {item.user_agent && (
          <p className="break-all">
            <strong className="text-[#1a1a2e]">User-Agent:</strong> {item.user_agent}
          </p>
        )}

        {item.detalhe_tecnico && (
          <div>
            <p className="mb-1 font-bold text-[#1a1a2e]">Detalhe técnico / Stack</p>
            <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-[#e2e8f0] bg-white p-3 font-mono text-[11px] leading-relaxed text-[#1a1a2e]">
              {item.detalhe_tecnico}
            </pre>
          </div>
        )}

        <div className="flex flex-col gap-2 border-t border-[#e2e8f0] pt-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label
              htmlFor={`nota-erro-${item.id}`}
              className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#5a6270]"
            >
              Nota interna (só superadmin)
            </label>
            <input
              id={`nota-erro-${item.id}`}
              type="text"
              maxLength={1000}
              value={notaAtual}
              onChange={(e) =>
                setNotasEditadas((prev) => ({
                  ...prev,
                  [item.id]: e.target.value,
                }))
              }
              placeholder="Ex.: Corrigido na migration 0026 / monitorando..."
              className="min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 text-sm text-[#1a1a2e]"
            />
          </div>
          <button
            type="button"
            disabled={salvando || !notaAlterada}
            onClick={() =>
              atualizarErro(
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

        <div className="grid grid-cols-2 gap-2 border-t border-[#e2e8f0] pt-3 sm:grid-cols-4">
          {OPCOES_STATUS.map((op) => {
            const ativo = item.status === op.valor;
            return (
              <button
                key={op.valor}
                type="button"
                disabled={salvando || ativo}
                onClick={() =>
                  atualizarErro(
                    item.id,
                    { status: op.valor },
                    `Status alterado para ${op.label}.`,
                  )
                }
                className={`min-h-11 rounded-xl border px-3 py-2 text-xs font-bold transition disabled:cursor-default ${
                  ativo
                    ? CLASSE_STATUS[op.valor]
                    : "border-[#e2e8f0] bg-white text-[#5a6270] hover:bg-[#f1f5f9] hover:text-[#1a1a2e]"
                }`}
              >
                {op.label}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Toast mensagem={toastMsg} tipo={toastTipo} onFechar={fecharToast} />

      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div>
            <label
              htmlFor="filtro-status-erro"
              className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#5a6270]"
            >
              Status
            </label>
            <select
              id="filtro-status-erro"
              value={filtroStatus}
              onChange={(e) => {
                setCarregando(true);
                setFiltroStatus(e.target.value as "" | StatusErroSistema);
              }}
              className="min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 text-sm font-medium text-[#1a1a2e]"
            >
              <option value="">Todos os ativos</option>
              <option value="novo">Novo</option>
              <option value="em_analise">Em análise</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="filtro-origem-erro"
              className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#5a6270]"
            >
              Origem
            </label>
            <select
              id="filtro-origem-erro"
              value={filtroOrigem}
              onChange={(e) => {
                setCarregando(true);
                setFiltroOrigem(e.target.value as "" | OrigemErroSistema);
              }}
              className="min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 text-sm font-medium text-[#1a1a2e]"
            >
              <option value="">Todas as origens</option>
              <option value="api_500">API 500 (Servidor)</option>
              <option value="react_render">Tela React (Crash)</option>
              <option value="client_js">JS Navegador</option>
              <option value="client_fetch">Fetch 5xx</option>
              <option value="feedback_usuario">Relato do jogador</option>
              <option value="pagamento_pix">Pagamento Pix</option>
            </select>
          </div>

          <button
            type="button"
            onClick={recarregar}
            disabled={carregando}
            className={`${BUTTON_BASE} ${BUTTON_VARIANTS.secondary} text-xs`}
          >
            <RefreshCw
              size={ICON_SIZE.sm}
              strokeWidth={ICON_STROKE}
              aria-hidden="true"
            />
            <span>Atualizar</span>
          </button>
        </div>
      </section>

      {carregando ? (
        <AppLoader mensagem="Carregando radar de erros..." />
      ) : erros.length === 0 ? (
        <section className="rounded-2xl border border-[#e2e8f0] bg-white p-8 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
            <Activity size={ICON_SIZE.md} strokeWidth={ICON_STROKE} aria-hidden="true" />
          </div>
          <p className="mt-3 text-sm font-semibold text-[#1a1a2e]">
            Nenhum erro capturado para os filtros selecionados.
          </p>
          <p className="mt-1 text-xs text-[#5a6270]">
            Falhas 500 nas APIs, crashes de tela React e erros de execução no navegador aparecem aqui agrupados em linhas.
          </p>
        </section>
      ) : (
        <>
          {/* Tabela em linhas para desktop */}
          <section className="hidden overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#e2e8f0] bg-[#f8fafc] text-[11px] font-bold uppercase tracking-wider text-[#5a6270]">
                    <th className="px-4 py-3">Origem</th>
                    <th className="px-4 py-3">Erro &amp; Rota</th>
                    <th className="px-3 py-3 text-right">Ocorr.</th>
                    <th className="px-3 py-3">Último visto</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f1f5f9]">
                  {erros.map((item) => {
                    const expandido = expandidoId === item.id;
                    const copiado = copiadoId === item.id;
                    const origemExibicao = obterOrigemExibicao(item);

                    return (
                      <Fragment key={item.id}>
                        <tr className="transition hover:bg-[#f8fafc]">
                          <td className="px-4 py-3 align-top whitespace-nowrap">
                            <div className="flex flex-col items-start gap-1">
                              <span
                                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${origemExibicao.classe}`}
                              >
                                {origemExibicao.label}
                              </span>
                              {item.nivel === "fatal" && (
                                <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                                  Fatal
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="max-w-md px-4 py-3 align-top">
                            <p className="font-bold text-[#1a1a2e] break-words">
                              {item.codigo ? `[${item.codigo}] ` : ""}
                              {item.resumo || resumirRelatoLocalmente(item.mensagem)}
                            </p>
                            <p className="mt-1 font-mono text-[11px] text-[#5a6270] break-all">
                              {item.metodo_http ? `${item.metodo_http} ` : ""}
                              {item.rota || "Rota não informada"}
                            </p>
                          </td>
                          <td className="px-3 py-3 text-right align-top font-mono font-bold text-[#1a1a2e] whitespace-nowrap">
                            {item.ocorrencias}×
                          </td>
                          <td className="px-3 py-3 align-top font-mono text-[11px] text-[#5a6270] whitespace-nowrap">
                            {formatarDataBr(item.ultimo_visto_em)}
                          </td>
                          <td className="px-3 py-3 align-top whitespace-nowrap">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${CLASSE_STATUS[item.status]}`}
                            >
                              {LABEL_STATUS[item.status]}
                            </span>
                            {item.status !== "novo" && (
                              <p className="mt-1 font-mono text-[10px] text-[#5a6270]">
                                {formatarDataBr(item.atualizado_em)}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right align-top whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandidoId((atual) =>
                                    atual === item.id ? null : item.id,
                                  )
                                }
                                aria-expanded={expandido}
                                className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#e2e8f0] bg-white px-3 text-xs font-bold text-[#1a1a2e] transition hover:bg-[#f1f5f9]"
                              >
                                <span>{expandido ? "Fechar" : "Analisar"}</span>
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
                                aria-label="Copiar erro para análise"
                                title="Copiar erro para análise"
                                className={`flex h-11 w-11 items-center justify-center rounded-xl border transition active:scale-[0.98] ${
                                  copiado
                                    ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                                    : "border-[#cbd5e1] bg-white text-[#1a1a2e] hover:bg-[#f1f5f9] dark:border-[#274884] dark:bg-[#0d1e3d] dark:text-[#f1f5f9] dark:hover:bg-[#18366b]"
                                }`}
                              >
                                {copiado ? (
                                  <Check
                                    size={ICON_SIZE.sm}
                                    strokeWidth={ICON_STROKE}
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Copy
                                    size={ICON_SIZE.sm}
                                    strokeWidth={ICON_STROKE}
                                    aria-hidden="true"
                                  />
                                )}
                              </button>
                            </div>
                          </td>
                        </tr>
                        {expandido && (
                          <tr>
                            <td colSpan={6} className="bg-white px-4 pb-4 pt-1">
                              {renderDetalhes(item)}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Cards em linha para mobile */}
          <section className="space-y-3 md:hidden">
            {erros.map((item) => {
              const expandido = expandidoId === item.id;
              const copiado = copiadoId === item.id;
              const origemExibicao = obterOrigemExibicao(item);

              return (
                <article
                  key={item.id}
                  className="space-y-3 rounded-2xl border border-[#e2e8f0] bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${origemExibicao.classe}`}
                      >
                        {origemExibicao.label}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${CLASSE_STATUS[item.status]}`}
                      >
                        {LABEL_STATUS[item.status]}
                      </span>
                    </div>
                    <span className="font-mono text-xs font-bold text-[#1a1a2e]">
                      {item.ocorrencias}×
                    </span>
                  </div>

                  <div>
                    <p className="text-sm font-bold text-[#1a1a2e] break-words">
                      {item.codigo ? `[${item.codigo}] ` : ""}
                      {item.resumo || resumirRelatoLocalmente(item.mensagem)}
                    </p>
                    <p className="mt-1 font-mono text-xs text-[#5a6270] break-all">
                      {item.metodo_http ? `${item.metodo_http} ` : ""}
                      {item.rota || "Rota não informada"}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-[#5a6270]">
                      Último visto: {formatarDataBr(item.ultimo_visto_em)}
                    </p>
                    {item.status !== "novo" && (
                      <p className="mt-1.5">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${CLASSE_STATUS[item.status]}`}
                        >
                          {LABEL_STATUS[item.status]} ·{" "}
                          {formatarDataBr(item.atualizado_em)}
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandidoId((atual) =>
                          atual === item.id ? null : item.id,
                        )
                      }
                      aria-expanded={expandido}
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3 text-xs font-bold text-[#1a1a2e]"
                    >
                      <span>{expandido ? "Ocultar detalhes" : "Analisar e alterar status"}</span>
                      {expandido ? (
                        <ChevronUp size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
                      ) : (
                        <ChevronDown size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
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
                      aria-label="Copiar erro para análise"
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition active:scale-[0.98] ${
                        copiado
                          ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                          : "border-[#cbd5e1] bg-white text-[#1a1a2e] hover:bg-[#f1f5f9] dark:border-[#274884] dark:bg-[#0d1e3d] dark:text-[#f1f5f9] dark:hover:bg-[#18366b]"
                      }`}
                    >
                      {copiado ? (
                        <Check size={ICON_SIZE.md} strokeWidth={ICON_STROKE} aria-hidden="true" />
                      ) : (
                        <Copy size={ICON_SIZE.md} strokeWidth={ICON_STROKE} aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  {expandido && renderDetalhes(item)}
                </article>
              );
            })}
          </section>
        </>
      )}
    </div>
  );
}
