"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity } from "lucide-react";
import { AppLoader } from "@/src/components/AppLoader";
import {
  FeedbackRegistroCard,
  formatarDataFeedbackBr,
  type StatusRegistroFeedback,
} from "@/src/components/FeedbackRegistroCard";
import { Toast } from "@/src/components/Toast";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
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

export const LABEL_ORIGEM_ERRO: Record<OrigemErroSistema, string> = {
  api_500: "API 500",
  react_render: "Tela React",
  client_js: "JS Navegador",
  client_fetch: "Fetch 5xx",
  feedback_usuario: "Relato do jogador",
  pagamento_pix: "Pagamento Pix",
};

export const CLASSE_ORIGEM_ERRO: Record<OrigemErroSistema, string> = {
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

const OPCOES_STATUS: { valor: StatusRegistroFeedback; label: string }[] = [
  { valor: "novo", label: "Novo" },
  { valor: "em_analise", label: "Em análise" },
  { valor: "resolvido", label: "Resolvido" },
  { valor: "ignorado", label: "Ignorado" },
];

function montarTextoAntigravityErro(item: ErroSistemaItem): string {
  const origemLabel = LABEL_ORIGEM_ERRO[item.origem];
  const linhas = [
    `[Radar: ${origemLabel}${item.nivel === "fatal" ? " · FATAL" : ""}] ${item.mensagem}`,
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
    `Primeiro visto: ${formatarDataFeedbackBr(item.primeiro_visto_em)} | Último visto: ${formatarDataFeedbackBr(item.ultimo_visto_em)}`,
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
  recarregarSeqExterno?: number;
  onCarregandoChange?: (carregando: boolean) => void;
}

export function RadarErrosTab({
  onNovosCountChange,
  onHistoricoCountChange,
  recarregarSeqExterno = 0,
  onCarregandoChange,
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
    onCarregandoChange?.(carregando);
  }, [carregando, onCarregandoChange]);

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
          setToastMsg(
            json.erro || "Não foi possível carregar o radar de erros.",
          );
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
    recarregarSeqExterno,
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
      const mudouStatus = Boolean(
        antigo && antigo.status !== atualizado.status,
      );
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

  return (
    <div className="space-y-4">
      <Toast mensagem={toastMsg} tipo={toastTipo} onFechar={fecharToast} />

      {/* Filtros padronizados */}
      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
        </div>
      </section>

      {carregando ? (
        <AppLoader mensagem="Carregando radar de erros..." />
      ) : erros.length === 0 ? (
        <section className="rounded-2xl border border-[#e2e8f0] bg-white p-8 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
            <Activity
              size={ICON_SIZE.md}
              strokeWidth={ICON_STROKE}
              aria-hidden="true"
            />
          </div>
          <p className="mt-3 text-sm font-semibold text-[#1a1a2e]">
            Nenhum erro capturado para os filtros selecionados.
          </p>
          <p className="mt-1 text-xs text-[#5a6270]">
            Falhas 500 nas APIs, crashes de tela React e erros de execução no
            navegador aparecem aqui agrupados em cards.
          </p>
        </section>
      ) : (
        <section className="space-y-4">
          {erros.map((item) => {
            const salvando = salvandoId === item.id;
            const expandido = expandidoId === item.id;
            const copiado = copiadoId === item.id;
            const notaAtual = notasEditadas[item.id] ?? "";

            return (
              <FeedbackRegistroCard
                key={item.id}
                id={`erro-${item.id}`}
                tipo="bug"
                origemLabel={LABEL_ORIGEM_ERRO[item.origem]}
                origemClasse={CLASSE_ORIGEM_ERRO[item.origem]}
                nivel={item.nivel}
                ocorrencias={item.ocorrencias}
                codigo={item.codigo}
                resumo={item.resumo}
                mensagem={item.mensagem}
                rota={item.rota}
                metodoHttp={item.metodo_http}
                rotasRecentes={item.rotas_recentes}
                usuarioNome={item.ultimo_usuario_nome || "Anônimo"}
                usuarioIsSuperadmin={item.ultimo_usuario_is_superadmin}
                grupoNome={item.ultimo_grupo_nome}
                status={item.status}
                criadoEm={item.primeiro_visto_em}
                ultimoVistoEm={item.ultimo_visto_em}
                atualizadoEm={item.atualizado_em}
                userAgent={item.user_agent}
                viewport={item.viewport}
                pwa={item.pwa}
                printUrl={item.print_url}
                detalheTecnico={
                  item.origem !== "feedback_usuario"
                    ? item.detalhe_tecnico
                    : null
                }
                notaInterna={item.nota_interna}
                notaEditada={notaAtual}
                onNotaChange={(valor) =>
                  setNotasEditadas((prev) => ({
                    ...prev,
                    [item.id]: valor,
                  }))
                }
                onSalvarNota={() =>
                  atualizarErro(
                    item.id,
                    { nota_interna: notaAtual.trim() || null },
                    "Nota interna salva.",
                  )
                }
                opcoesStatus={OPCOES_STATUS}
                onAlterarStatus={(novoStatus) => {
                  const statusErro = novoStatus as StatusErroSistema;
                  void atualizarErro(
                    item.id,
                    { status: statusErro },
                    `Status alterado para ${LABEL_STATUS[statusErro]}.`,
                  );
                }}
                expandido={expandido}
                onToggleExpandir={() =>
                  setExpandidoId((atual) =>
                    atual === item.id ? null : item.id,
                  )
                }
                copiado={copiado}
                onCopiar={() => void copiarParaAntigravity(item)}
                copiarLabel="Copiar erro para análise"
                salvando={salvando}
                notaPlaceholder="Ex.: Corrigido na migration 0026 / monitorando..."
              />
            );
          })}
        </section>
      )}
    </div>
  );
}
