"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronLeft, CloudRain, CreditCard, Wallet, X } from "lucide-react";
import { formatarMoedaReal as real } from "@/src/domain/moeda";
import { formatarDataHoraFuso } from "@/src/domain/tempo";
import { AppLoader } from "@/src/components/AppLoader";
import { CaixaMensalClient } from "@/src/components/CaixaMensalClient";
import { ConfirmDialog } from "@/src/components/ConfirmDialog";
import { Toast } from "@/src/components/Toast";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import { useDialogA11y } from "@/src/components/useDialogA11y";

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
  pagador_comprovante?: string | null;
  alerta_adm?: string | null;
  pix_conjunto_lote_id?: string | null;
  pix_conjunto_ressalva?: boolean;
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

interface CreditoGrupoItem {
  id: string;
  apelido: string;
  nome: string;
  valor: number;
  status: "disponivel" | "utilizado" | "estornado";
  motivo: string;
  criado_em: string;
  utilizado_em: string | null;
  origem_jogo_data: string | null;
  utilizado_jogo_data: string | null;
}

interface CreditosGrupoResponse {
  creditos: CreditoGrupoItem[];
  resumo: {
    quantidadeDisponivel: number;
    totalDisponivel: number;
    quantidadeUtilizado: number;
    totalUtilizado: number;
  };
}

function urlEhPdf(url: string): boolean {
  try {
    return new URL(url).pathname.toLowerCase().endsWith(".pdf");
  } catch {
    return url.toLowerCase().includes(".pdf");
  }
}

export function FinanceiroGestaoClient() {
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");

  const [grupos, setGrupos] = useState<GrupoItem[]>([]);
  const [grupoId, setGrupoId] = useState("");
  const [secaoAtiva, setSecaoAtiva] = useState<
    "caixa" | "jogo" | "creditos" | null
  >(() => {
    const aba = searchParams.get("aba");
    return aba === "caixa" || aba === "jogo" || aba === "creditos" ? aba : null;
  });
  const [fuso, setFuso] = useState("America/Sao_Paulo");
  const [dados, setDados] = useState<FinanceiroResponse | null>(null);
  const [creditosDados, setCreditosDados] =
    useState<CreditosGrupoResponse | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [acaoId, setAcaoId] = useState<string | null>(null);
  const [comprovanteAberto, setComprovanteAberto] =
    useState<PagamentoItem | null>(null);
  const [erroImagemComprovante, setErroImagemComprovante] = useState(false);
  const modalComprovanteRef = useRef<HTMLDivElement>(null);
  const [acaoMotivoPendente, setAcaoMotivoPendente] = useState<{
    tipo: "contestar" | "estornar";
    pagamento: PagamentoItem;
  } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTipo, setToastTipo] = useState<"sucesso" | "erro">("sucesso");

  const fecharToast = useCallback(() => setToastMsg(null), []);
  const notificar = useCallback((msg: string, tipo: "sucesso" | "erro") => {
    setToastTipo(tipo);
    setToastMsg(msg);
  }, []);

  const carregar = useCallback(async (idGrupo: string) => {
    try {
      const resJogo = await fetch(`/api/grupos/${idGrupo}/jogo-atual`);
      const jsonJogo = await resJogo.json();
      if (!resJogo.ok || !jsonJogo.jogo?.id) {
        setDados(null);
        return;
      }
      setFuso(jsonJogo.grupo?.fuso || "America/Sao_Paulo");

      const [resFin, resCred] = await Promise.all([
        fetch(`/api/jogos/${jsonJogo.jogo.id}/financeiro`),
        fetch(`/api/grupos/${idGrupo}/creditos`),
      ]);
      const jsonFin = await resFin.json();
      if (!resFin.ok) {
        setToastTipo("erro");
        setToastMsg(jsonFin.erro || "Erro ao carregar financeiro.");
        return;
      }
      setDados(jsonFin as FinanceiroResponse);
      if (resCred.ok) {
        const jsonCred = (await resCred.json()) as CreditosGrupoResponse;
        setCreditosDados(jsonCred);
      }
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

  useDialogA11y({
    aberto: Boolean(comprovanteAberto?.comprovante_url),
    onFechar: () => setComprovanteAberto(null),
    containerRef: modalComprovanteRef,
  });

  function contestar(p: PagamentoItem) {
    setAcaoMotivoPendente({ tipo: "contestar", pagamento: p });
  }

  function estornar(p: PagamentoItem) {
    setAcaoMotivoPendente({ tipo: "estornar", pagamento: p });
  }

  async function executarAcaoComMotivo(motivoInformado?: string) {
    if (!acaoMotivoPendente) return;
    const motivo = (motivoInformado ?? "").trim();
    if (motivo.length < 3) {
      setToastTipo("erro");
      setToastMsg("Informe um motivo com pelo menos 3 caracteres.");
      return;
    }

    const { tipo, pagamento: p } = acaoMotivoPendente;
    setAcaoId(p.id);
    try {
      const endpoint =
        tipo === "contestar"
          ? `/api/pagamentos/${p.id}/contestar`
          : `/api/pagamentos/${p.id}/estornar`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ motivo }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(
          json.erro ||
            (tipo === "contestar"
              ? "Não foi possível contestar."
              : "Não foi possível registrar estorno."),
        );
        return;
      }
      setAcaoMotivoPendente(null);
      setToastTipo("sucesso");
      setToastMsg(
        tipo === "contestar"
          ? "Comprovante contestado."
          : "Estorno registrado no histórico.",
      );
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
      <ConfirmDialog
        aberto={acaoMotivoPendente !== null}
        titulo={
          acaoMotivoPendente?.tipo === "contestar"
            ? `Contestar Pix de ${acaoMotivoPendente.pagamento.apelido}?`
            : `Registrar estorno para ${acaoMotivoPendente?.pagamento.apelido ?? ""}?`
        }
        descricao={
          acaoMotivoPendente?.tipo === "contestar"
            ? "O comprovante será marcado como contestado e o jogador precisará enviar um novo comprovante."
            : "O estorno ficará registrado no histórico financeiro desta partida."
        }
        labelConfirmar={
          acaoMotivoPendente?.tipo === "contestar"
            ? "Confirmar contestação"
            : "Confirmar estorno"
        }
        variante="destrutivo"
        comCampoMotivo
        motivoObrigatorio
        labelCampoMotivo={
          acaoMotivoPendente?.tipo === "contestar"
            ? "Motivo da contestação *"
            : "Motivo do estorno *"
        }
        placeholderCampoMotivo="Mínimo de 3 caracteres..."
        processando={acaoId !== null}
        onCancelar={() => setAcaoMotivoPendente(null)}
        onConfirmar={executarAcaoComMotivo}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
            Financeiro
          </h1>
          <p className="text-sm text-[#5a6270]">
            Controle de caixa mensal (abertura, entradas, saídas e fechamento) e
            comprovantes Pix do jogo atual.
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

      {/* Seções do Financeiro no padrão de cards do Painel de Gestão */}
      {secaoAtiva !== null && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSecaoAtiva(null)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#e2e8f0] bg-white px-4 py-2 text-xs font-bold text-[#021849] shadow-xs transition hover:border-[#cbd5e1] hover:bg-[#f8fafc] active:scale-[0.98]"
          >
            <ChevronLeft
              size={ICON_SIZE.sm}
              strokeWidth={ICON_STROKE}
              aria-hidden="true"
            />
            <span>Voltar para Financeiro</span>
          </button>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e8f4ff] px-3 py-1.5 text-xs font-bold text-[#0066e6]">
            {secaoAtiva === "caixa" ? (
              <Wallet
                size={ICON_SIZE.sm}
                strokeWidth={ICON_STROKE}
                aria-hidden="true"
              />
            ) : secaoAtiva === "creditos" ? (
              <CloudRain
                size={ICON_SIZE.sm}
                strokeWidth={ICON_STROKE}
                aria-hidden="true"
              />
            ) : (
              <CreditCard
                size={ICON_SIZE.sm}
                strokeWidth={ICON_STROKE}
                aria-hidden="true"
              />
            )}
            <span>
              {secaoAtiva === "caixa"
                ? "Caixa do Mês"
                : secaoAtiva === "creditos"
                  ? "Créditos de Cancelamento"
                  : "Pagamentos do Jogo"}
            </span>
          </span>
        </div>
      )}

      {secaoAtiva === null ? (
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => setSecaoAtiva("caixa")}
            className="group relative flex flex-col justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 text-left transition hover:border-[#cbd5e1] active:scale-[0.98]"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e8f4ff] text-[#0066e6]">
                <Wallet
                  size={ICON_SIZE.md}
                  strokeWidth={ICON_STROKE}
                  aria-hidden="true"
                />
              </span>
              <span className="text-xs font-bold text-[#475569] transition group-hover:translate-x-0.5 group-hover:text-[#0066e6]">
                →
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-sm leading-snug font-extrabold text-[#1a1a2e]">
                Caixa do Mês
              </p>
              <p className="mt-0.5 text-xs leading-snug text-[#5a6270]">
                Abertura, entradas, saídas e fechamento
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSecaoAtiva("jogo")}
            className="group relative flex flex-col justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 text-left transition hover:border-[#cbd5e1] active:scale-[0.98]"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e8f4ff] text-[#0066e6]">
                <CreditCard
                  size={ICON_SIZE.md}
                  strokeWidth={ICON_STROKE}
                  aria-hidden="true"
                />
              </span>
              <span className="text-xs font-bold text-[#475569] transition group-hover:translate-x-0.5 group-hover:text-[#0066e6]">
                →
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-sm leading-snug font-extrabold text-[#1a1a2e]">
                Pagamentos do Jogo
              </p>
              <p className="mt-0.5 text-xs leading-snug text-[#5a6270]">
                Comprovantes Pix, local e estornos
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSecaoAtiva("creditos")}
            className="group relative flex flex-col justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 text-left transition hover:border-[#cbd5e1] active:scale-[0.98]"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <CloudRain
                  size={ICON_SIZE.md}
                  strokeWidth={ICON_STROKE}
                  aria-hidden="true"
                />
              </span>
              <span className="text-xs font-bold text-[#475569] transition group-hover:translate-x-0.5 group-hover:text-[#0066e6]">
                →
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-sm leading-snug font-extrabold text-[#1a1a2e]">
                Créditos de Cancelamento
              </p>
              <p className="mt-0.5 text-xs leading-snug text-[#5a6270]">
                {creditosDados
                  ? `${creditosDados.resumo.quantidadeDisponivel} disponível(is) · ${real(creditosDados.resumo.totalDisponivel)}`
                  : "Créditos de partidas canceladas"}
              </p>
            </div>
          </button>
        </section>
      ) : secaoAtiva === "caixa" ? (
        grupoId ? (
          <CaixaMensalClient grupoId={grupoId} onNotificar={notificar} />
        ) : carregando ? (
          <AppLoader mensagem="Carregando caixa mensal..." />
        ) : (
          <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-sm text-[#5a6270]">
            Nenhum grupo encontrado.
          </div>
        )
      ) : secaoAtiva === "creditos" ? (
        carregando ? (
          <AppLoader mensagem="Carregando créditos do grupo..." />
        ) : !creditosDados ? (
          <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-sm text-[#5a6270]">
            Nenhum crédito registrado neste grupo.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-emerald-200 bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  Disponíveis ({creditosDados.resumo.quantidadeDisponivel})
                </p>
                <p className="mt-1 text-xl font-extrabold text-emerald-700">
                  {real(creditosDados.resumo.totalDisponivel)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#e2e8f0] bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#5a6270]">
                  Já utilizados ({creditosDados.resumo.quantidadeUtilizado})
                </p>
                <p className="mt-1 text-xl font-extrabold text-[#1a1a2e]">
                  {real(creditosDados.resumo.totalUtilizado)}
                </p>
              </div>
            </div>

            <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
              <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-[#1a1a2e]">
                Histórico de créditos ({creditosDados.creditos.length})
              </h2>
              {creditosDados.creditos.length === 0 ? (
                <p className="rounded-xl bg-[#f4f7fc] p-4 text-center text-sm text-[#5a6270]">
                  Nenhum crédito gerado até o momento.
                </p>
              ) : (
                <ul className="divide-y divide-[#f1f5f9]">
                  {creditosDados.creditos.map((c) => (
                    <li
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-[#1a1a2e]">
                          {c.apelido}{" "}
                          <span className="text-xs font-normal text-[#5a6270]">
                            ({c.nome})
                          </span>
                        </p>
                        <p className="text-xs text-[#5a6270]">
                          {c.motivo}
                          {c.origem_jogo_data
                            ? ` · Jogo ${formatarDataHoraFuso(c.origem_jogo_data, fuso)}`
                            : ""}
                        </p>
                        {c.status === "utilizado" && c.utilizado_em && (
                          <p className="text-[11px] text-[#5a6270]">
                            Abatido em{" "}
                            {c.utilizado_jogo_data
                              ? formatarDataHoraFuso(c.utilizado_jogo_data, fuso)
                              : formatarDataHoraFuso(c.utilizado_em, fuso)}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-extrabold text-[#1a1a2e]">
                          {real(c.valor)}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            c.status === "disponivel"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-zinc-100 text-zinc-700"
                          }`}
                        >
                          {c.status === "disponivel"
                            ? "Disponível"
                            : c.status === "utilizado"
                              ? "Utilizado"
                              : "Estornado"}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )
      ) : carregando ? (
        <AppLoader mensagem="Carregando pagamentos do jogo..." />
      ) : !dados ? (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-sm text-[#5a6270]">
          Nenhum jogo encontrado.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#5a6270]">
                Pix arrecadado
              </p>
              <p className="mt-1.5 text-xl font-extrabold text-[#0066e6]">
                {real(dados.resumo.totalPixArrecadado)}
              </p>
              <p className="mt-0.5 text-xs text-[#5a6270]">
                {dados.resumo.quantidadePagosPix} pago(s)
              </p>
            </div>
            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#5a6270]">
                No local
              </p>
              <p className="mt-1.5 text-xl font-extrabold text-[#021849]">
                {real(dados.resumo.totalLocalPrevisto)}
              </p>
              <p className="mt-0.5 text-xs text-[#5a6270]">
                {dados.resumo.quantidadeLocal} titular(es)
              </p>
            </div>
            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#5a6270]">
                Pendentes / Contest.
              </p>
              <p className="mt-1.5 text-xl font-extrabold text-amber-600">
                {dados.resumo.quantidadePendentes} /{" "}
                {dados.resumo.quantidadeContestados}
              </p>
              <p className="mt-0.5 text-xs text-[#5a6270]">titulares</p>
            </div>
            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#5a6270]">
                Estornados
              </p>
              <p className="mt-1.5 text-xl font-extrabold text-[#1a1a2e]">
                {real(dados.resumo.totalEstornado)}
              </p>
              <p className="mt-0.5 text-xs text-[#5a6270]">histórico</p>
            </div>
          </div>

          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#1a1a2e]">
                Comprovantes Pix enviados ({dados.pagamentos.length})
              </h2>
              <span className="rounded-full bg-[#f4f7fc] px-2.5 py-1 text-xs font-semibold text-[#5a6270]">
                Jogo: {formatarDataHoraFuso(dados.jogo.data_hora, fuso)}
              </span>
            </div>

            {dados.pagamentos.length === 0 ? (
              <p className="rounded-xl bg-[#f4f7fc] p-4 text-center text-sm text-[#5a6270]">
                Nenhum comprovante Pix enviado neste jogo ainda.
              </p>
            ) : (
              <ul className="divide-y divide-[#f1f5f9]">
                {dados.pagamentos.map((p) => (
                  <li
                    key={p.id}
                    className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold text-[#1a1a2e]">
                        {p.apelido}{" "}
                        <span className="font-medium text-[#5a6270]">
                          · {real(p.valor)}
                        </span>
                      </p>
                      {p.pix_conjunto_ressalva && !p.contestado && !p.estornado && (
                        <p className="mt-1">
                          <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                            Pix conjunto — conferência ADM
                          </span>
                        </p>
                      )}
                      <p className="text-xs text-[#5a6270]">
                        Código:{" "}
                        <code className="rounded bg-[#f4f7fc] px-1.5 py-0.5 font-semibold text-[#1a1a2e]">
                          {p.codigo_transacao}
                        </code>{" "}
                        · {formatarDataHoraFuso(p.data_hora_pix, fuso)}
                      </p>
                      {p.alerta_adm && !p.contestado && !p.estornado && (
                        <p className="mt-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900">
                          ⚠️ {p.alerta_adm}
                        </p>
                      )}
                      {p.contestado && (
                        <p className="text-xs font-semibold text-red-700">
                          Contestado: {p.motivo_contestacao}
                        </p>
                      )}
                      {p.estornado && (
                        <p className="text-xs font-semibold text-amber-700">
                          Estornado: {p.motivo_estorno}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {p.comprovante_url ? (
                        <button
                          type="button"
                          onClick={() => {
                            setErroImagemComprovante(false);
                            setComprovanteAberto(p);
                          }}
                          className="inline-flex min-h-11 items-center rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3.5 py-2 text-xs font-semibold text-[#021849] transition hover:bg-[#f1f5f9]"
                        >
                          Ver comprovante
                        </button>
                      ) : (
                        <span className="rounded-lg bg-[#f4f7fc] px-2.5 py-1 text-xs font-medium text-[#5a6270]">
                          Arquivo limpo
                        </span>
                      )}

                      {dados.permissoes.podeGerenciarAdm && !p.contestado && !p.estornado && (
                        <button
                          type="button"
                          disabled={acaoId === p.id}
                          onClick={() => contestar(p)}
                          className="inline-flex min-h-11 items-center rounded-xl border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                        >
                          Contestar
                        </button>
                      )}

                      {dados.permissoes.podeGerenciarAdm && !p.estornado && (
                        <button
                          type="button"
                          disabled={acaoId === p.id}
                          onClick={() => estornar(p)}
                          className="inline-flex min-h-11 items-center rounded-xl border border-amber-300 px-3.5 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-50 disabled:opacity-50"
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

      {/* Modal in-app para visualização do comprovante Pix */}
      {comprovanteAberto && comprovanteAberto.comprovante_url && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Comprovante Pix de ${comprovanteAberto.apelido}`}
          onClick={() => setComprovanteAberto(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
        >
          <div
            ref={modalComprovanteRef}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#e2e8f0] px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[#1a1a2e]">
                  {comprovanteAberto.apelido} · {real(comprovanteAberto.valor)}
                </p>
                <p className="truncate text-xs text-[#5a6270]">
                  {formatarDataHoraFuso(comprovanteAberto.data_hora_pix, fuso)}
                </p>
                <p className="mt-0.5 truncate font-mono text-xs text-[#5a6270]">
                  {comprovanteAberto.codigo_transacao}
                </p>
                {comprovanteAberto.pagador_comprovante && (
                  <p className="mt-0.5 truncate text-xs text-[#5a6270]">
                    Pagador lido:{" "}
                    <strong className="text-[#1a1a2e]">
                      {comprovanteAberto.pagador_comprovante}
                    </strong>
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setComprovanteAberto(null)}
                aria-label="Fechar comprovante"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#5a6270] transition hover:bg-[#f1f5f9] hover:text-[#1a1a2e]"
              >
                <X size={ICON_SIZE.md} strokeWidth={ICON_STROKE} aria-hidden="true" />
              </button>
            </div>

            {comprovanteAberto.alerta_adm &&
              !comprovanteAberto.contestado &&
              !comprovanteAberto.estornado && (
                <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900">
                  ⚠️ {comprovanteAberto.alerta_adm}
                </div>
              )}

            <div className="flex flex-1 items-center justify-center overflow-auto bg-[#f8fafc] p-3">
              {urlEhPdf(comprovanteAberto.comprovante_url) ? (
                <iframe
                  src={comprovanteAberto.comprovante_url}
                  title={`Comprovante PDF de ${comprovanteAberto.apelido}`}
                  className="h-[68vh] w-full rounded-xl border border-[#e2e8f0] bg-white"
                />
              ) : erroImagemComprovante ? (
                <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-center text-xs text-amber-900">
                  <p className="font-bold">
                    Não foi possível pré-visualizar este arquivo aqui.
                  </p>
                  <p>
                    Use o link &ldquo;Abrir original ↗&rdquo; abaixo para visualizar.
                  </p>
                </div>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={comprovanteAberto.comprovante_url}
                  alt={`Comprovante Pix de ${comprovanteAberto.apelido}`}
                  onError={() => setErroImagemComprovante(true)}
                  className="max-h-[68vh] w-auto max-w-full rounded-xl object-contain shadow-xs"
                />
              )}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-[#e2e8f0] px-4 py-2.5">
              <a
                href={comprovanteAberto.comprovante_url}
                target="_blank"
                rel="noopener noreferrer"
                className="tap-target text-xs font-semibold text-[#0066e6] hover:underline"
              >
                Abrir original ↗
              </a>
              <button
                type="button"
                onClick={() => setComprovanteAberto(null)}
                className="inline-flex min-h-11 items-center rounded-xl bg-[#021849] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#0a2a6b]"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
