"use client";

import {
  Bug,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  HelpCircle,
  Image as ImageIcon,
  Lightbulb,
  User,
} from "lucide-react";
import {
  BUTTON_BASE,
  BUTTON_VARIANTS,
  ICON_SIZE,
  ICON_STROKE,
} from "@/src/components/uiTokens";
import {
  resumirDispositivo,
  resumirRelatoLocalmente,
} from "@/src/domain/resumo-relato";
import type { TipoFeedback } from "@/src/schemas/feedback";

export type StatusRegistroFeedback =
  | "novo"
  | "em_analise"
  | "resolvido"
  | "ignorado";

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

const LABEL_STATUS: Record<StatusRegistroFeedback, string> = {
  novo: "Novo",
  em_analise: "Em análise",
  resolvido: "Resolvido",
  ignorado: "Ignorado",
};

const CLASSE_STATUS: Record<StatusRegistroFeedback, string> = {
  novo: "border-[#bfdbfe] bg-[#e8f4ff] text-[#0066e6]",
  em_analise: "border-amber-200 bg-amber-50 text-amber-800",
  resolvido: "border-emerald-200 bg-emerald-50 text-emerald-800",
  ignorado: "border-red-200 bg-red-50 text-red-700",
};

export function formatarDataFeedbackBr(iso: string): string {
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
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${CLASSE_TIPO[tipo]}`}
    >
      {tipo === "bug" && <Bug {...props} />}
      {tipo === "sugestao" && <Lightbulb {...props} />}
      {tipo === "duvida" && <HelpCircle {...props} />}
      <span>{LABEL_TIPO[tipo]}</span>
    </span>
  );
}

export interface FeedbackRegistroCardProps {
  id: string;
  tipo: TipoFeedback;
  origemLabel?: string | null;
  origemClasse?: string | null;
  nivel?: "erro" | "fatal" | null;
  ocorrencias?: number | null;
  codigo?: string | null;
  resumo: string | null;
  mensagem: string;
  rota: string | null;
  metodoHttp?: string | null;
  rotasRecentes: string[];
  usuarioNome: string;
  usuarioIsSuperadmin?: boolean;
  grupoNome: string | null;
  status: StatusRegistroFeedback;
  criadoEm: string;
  ultimoVistoEm?: string | null;
  atualizadoEm: string;
  userAgent: string | null;
  viewport: string | null;
  pwa: boolean | null;
  printUrl: string | null;
  detalheTecnico?: string | null;
  notaInterna: string | null;
  notaEditada: string;
  onNotaChange: (valor: string) => void;
  onSalvarNota: () => void;
  opcoesStatus?: { valor: StatusRegistroFeedback; label: string }[];
  onAlterarStatus?: (status: StatusRegistroFeedback) => void;
  somenteLeitura?: boolean;
  expandido: boolean;
  onToggleExpandir: () => void;
  copiado: boolean;
  onCopiar: () => void;
  copiarLabel: string;
  salvando: boolean;
  notaPlaceholder?: string;
}

export function FeedbackRegistroCard({
  id,
  tipo,
  origemLabel,
  origemClasse,
  nivel,
  ocorrencias,
  codigo,
  resumo,
  mensagem,
  rota,
  metodoHttp,
  rotasRecentes,
  usuarioNome,
  usuarioIsSuperadmin,
  grupoNome,
  status,
  criadoEm,
  ultimoVistoEm,
  atualizadoEm,
  userAgent,
  viewport,
  pwa,
  printUrl,
  detalheTecnico,
  notaInterna,
  notaEditada,
  onNotaChange,
  onSalvarNota,
  opcoesStatus,
  onAlterarStatus,
  somenteLeitura = false,
  expandido,
  onToggleExpandir,
  copiado,
  onCopiar,
  copiarLabel,
  salvando,
  notaPlaceholder = "Ex.: Reproduzido no iPhone, corrigido no commit...",
}: FeedbackRegistroCardProps) {
  const dataStatusIso =
    status === "novo" ? ultimoVistoEm || criadoEm : atualizadoEm;
  const textoResumo = resumo || resumirRelatoLocalmente(mensagem);
  const notaAlterada = notaEditada.trim() !== (notaInterna ?? "");

  return (
    <article className="space-y-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
      {/* Cabeçalho padronizado em 2 linhas alinhadas */}
      <div className="space-y-2">
        {/* Linha 1: Tipo/Origem à esquerda · Solicitante em pílula alinhada à direita */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <TipoBadge tipo={tipo} />
            {origemLabel && (
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                  origemClasse ||
                  "border-[#e2e8f0] bg-[#f1f5f9] text-[#5a6270]"
                }`}
              >
                {origemLabel}
              </span>
            )}
            {nivel === "fatal" && (
              <span className="inline-flex items-center rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                Fatal
              </span>
            )}
            {typeof ocorrencias === "number" && ocorrencias > 1 && (
              <span className="inline-flex items-center rounded-full border border-[#e2e8f0] bg-[#f1f5f9] px-2 py-0.5 font-mono text-xs font-bold text-[#1a1a2e]">
                {ocorrencias}×
              </span>
            )}
          </div>

          <div className="flex max-w-[55%] shrink-0 items-center justify-end gap-1.5">
            {usuarioIsSuperadmin && (
              <span className="inline-flex shrink-0 items-center rounded-full border border-orange-300 bg-orange-50 px-2 py-0.5 text-[11px] font-bold text-orange-700 dark:border-orange-400/50 dark:bg-orange-500/20 dark:text-orange-200">
                SuperAdmin
              </span>
            )}
            <span
              title={usuarioNome}
              className="inline-flex min-w-0 items-center gap-1 rounded-full border border-[#e2e8f0] bg-[#f1f5f9] px-2.5 py-0.5 text-xs font-semibold text-[#1a1a2e]"
            >
              <User
                size={12}
                strokeWidth={ICON_STROKE}
                className="shrink-0 text-[#5a6270]"
                aria-hidden="true"
              />
              <span className="truncate">{usuarioNome}</span>
            </span>
          </div>
        </div>

        {/* Linha 2: Grupo à esquerda · Status + Data em pílula alinhada à direita */}
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex max-w-[48%] items-center truncate rounded-full border border-[#e2e8f0] bg-[#f1f5f9] px-2.5 py-0.5 text-xs font-medium text-[#5a6270]">
            {grupoNome || "Sem grupo"}
          </span>

          <time
            dateTime={dataStatusIso}
            className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${CLASSE_STATUS[status]}`}
          >
            {LABEL_STATUS[status]} · {formatarDataFeedbackBr(dataStatusIso)}
          </time>
        </div>
      </div>

      {/* Resumo e rota (para erros) */}
      <div className="space-y-1">
        <p className="text-sm font-semibold leading-snug text-[#1a1a2e] break-words">
          {codigo ? `[${codigo}] ` : ""}
          {textoResumo}
        </p>
        {tipo === "bug" && rota && (
          <p className="font-mono text-[11px] text-[#5a6270] break-all">
            {metodoHttp ? `${metodoHttp} ` : ""}
            {rota}
          </p>
        )}
      </div>

      {/* Barra de ações */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleExpandir}
          aria-expanded={expandido}
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3 text-xs font-bold text-[#1a1a2e] transition-colors hover:bg-[#f1f5f9]"
        >
          <span>
            {expandido
              ? "Ocultar detalhes"
              : somenteLeitura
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

        {printUrl && (
          <a
            href={printUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Ver print anexado"
            title="Ver print anexado"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] text-[#0066e6] transition-colors hover:bg-[#d6ebff] active:scale-[0.98]"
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
          onClick={onCopiar}
          aria-label={copiado ? "Contexto copiado" : copiarLabel}
          title={copiado ? "Copiado!" : copiarLabel}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors active:scale-[0.98] ${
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

      {/* Detalhes expandidos */}
      {expandido && (
        <div className="space-y-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-4 text-xs text-[#5a6270]">
          <div>
            <p className="mb-1 font-bold text-[#1a1a2e]">Relato completo</p>
            <p className="whitespace-pre-wrap break-words rounded-lg border border-[#e2e8f0] bg-white p-3 text-xs leading-relaxed text-[#1a1a2e]">
              {mensagem}
            </p>
          </div>

          <div className="space-y-1">
            <p>
              <strong className="text-[#1a1a2e]">
                {ultimoVistoEm ? "Visto:" : "Enviado:"}
              </strong>{" "}
              {ultimoVistoEm
                ? ultimoVistoEm === criadoEm
                  ? formatarDataFeedbackBr(ultimoVistoEm)
                  : `${formatarDataFeedbackBr(criadoEm)} → ${formatarDataFeedbackBr(ultimoVistoEm)}`
                : formatarDataFeedbackBr(criadoEm)}
              {atualizadoEm !== (ultimoVistoEm || criadoEm) && (
                <>
                  {" "}
                  · <strong className="text-[#1a1a2e]">Atualizado:</strong>{" "}
                  {formatarDataFeedbackBr(atualizadoEm)}
                </>
              )}{" "}
              · <strong className="text-[#1a1a2e]">Tela:</strong>{" "}
              {rota || "Não informada"}
            </p>
            <p>
              <strong className="text-[#1a1a2e]">Aparelho:</strong>{" "}
              {resumirDispositivo(userAgent, viewport, pwa)}
            </p>
            {rotasRecentes.length > 0 && (
              <p>
                <strong className="text-[#1a1a2e]">Telas anteriores:</strong>{" "}
                {rotasRecentes.join(" → ")}
              </p>
            )}
          </div>

          {detalheTecnico && (
            <div>
              <p className="mb-1 font-bold text-[#1a1a2e]">
                Detalhe técnico / Stack
              </p>
              <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-[#e2e8f0] bg-white p-3 font-mono text-[11px] leading-relaxed text-[#1a1a2e]">
                {detalheTecnico}
              </pre>
            </div>
          )}

          {somenteLeitura ? (
            notaInterna ? (
              <div className="border-t border-[#e2e8f0] pt-3">
                <p className="mb-1 text-xs font-bold uppercase tracking-wider text-[#5a6270]">
                  Nota interna (só superadmin)
                </p>
                <p className="whitespace-pre-wrap rounded-lg border border-[#e2e8f0] bg-white px-3 py-2 text-xs text-[#1a1a2e]">
                  {notaInterna}
                </p>
              </div>
            ) : null
          ) : (
            <div className="flex flex-col gap-2 border-t border-[#e2e8f0] pt-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label
                  htmlFor={`nota-${id}`}
                  className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#5a6270]"
                >
                  Nota interna (só superadmin)
                </label>
                <input
                  id={`nota-${id}`}
                  type="text"
                  maxLength={1000}
                  value={notaEditada}
                  onChange={(e) => onNotaChange(e.target.value)}
                  placeholder={notaPlaceholder}
                  className="min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 text-sm text-[#1a1a2e]"
                />
              </div>
              <button
                type="button"
                disabled={salvando || !notaAlterada}
                onClick={onSalvarNota}
                className={`${BUTTON_BASE} ${BUTTON_VARIANTS.primary} shrink-0 text-xs`}
              >
                Salvar nota
              </button>
            </div>
          )}

          <div className="border-t border-[#e2e8f0] pt-3">
            {somenteLeitura || !opcoesStatus || !onAlterarStatus ? (
              <span
                className={`inline-flex min-h-11 items-center rounded-xl border px-3.5 py-2 text-xs font-bold ${
                  status === "ignorado"
                    ? "border-red-200 bg-red-50 text-red-700"
                    : "border-emerald-300 bg-emerald-50 text-emerald-800"
                }`}
              >
                {status === "ignorado"
                  ? "Ignorado · encerrado"
                  : "Concluído · não pode ser reaberto"}
              </span>
            ) : (
              <div
                className={`grid gap-2 ${
                  opcoesStatus.length === 4
                    ? "grid-cols-2 sm:grid-cols-4"
                    : "grid-cols-3"
                }`}
              >
                {opcoesStatus.map((op) => {
                  const ativo = status === op.valor;
                  return (
                    <button
                      key={op.valor}
                      type="button"
                      disabled={salvando || ativo}
                      onClick={() => onAlterarStatus(op.valor)}
                      className={`min-h-11 rounded-xl border px-3 py-2 text-xs font-bold transition-colors disabled:cursor-default ${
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
            )}
          </div>
        </div>
      )}
    </article>
  );
}
