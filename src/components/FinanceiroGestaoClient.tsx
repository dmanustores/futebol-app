"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CloudRain, CreditCard, Users, Wallet, X } from "lucide-react";
import { formatarMoedaReal as real } from "@/src/domain/moeda";
import { formatarDataHoraFuso, formatarHoraFuso } from "@/src/domain/tempo";
import { AppLoader } from "@/src/components/AppLoader";
import { CaixaMensalClient } from "@/src/components/CaixaMensalClient";
import { ConfirmDialog } from "@/src/components/ConfirmDialog";
import { MensalidadesGestaoClient } from "@/src/components/MensalidadesGestaoClient";
import { useGestaoVoltarOverride } from "@/src/components/GestaoTabs";
import { useSelecaoGrupoSincronizada } from "@/src/components/GrupoSeletorTopo";
import { useGrupos } from "@/src/components/GruposProvider";
import { Toast } from "@/src/components/Toast";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import { useDialogA11y } from "@/src/components/useDialogA11y";
import { resolverPermissoesGrupo, temPermissaoGestao } from "@/src/domain/permissoes";
import type { GrupoConfigDados } from "@/src/schemas/grupos";

interface GrupoItem {
  id: string;
  nome: string;
  papel_adm: boolean;
  papel_fiscal: boolean;
  config?: GrupoConfigDados;
}

interface PagamentoItem {
  id: string;
  valor: number;
  origem?: "manual" | "mercadopago";
  valor_bruto_mp?: number | null;
  taxa_mp?: number;
  valor_liquido_mp?: number | null;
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
  credito_gerado?: boolean;
  credito_status?: "disponivel" | "utilizado" | null;
  pode_gerar_credito?: boolean;
  apelido: string;
  nome: string;
  situacao_inscricao?: "ativa" | "cancelada" | "removida_nao_pago" | "removida_adm";
}

interface DesistenteFinanceiroItem {
  inscricao_id: string;
  apelido: string;
  eh_convidado: boolean;
  tipo: "titular" | "suplente";
  situacao: "cancelada" | "removida_adm";
  forma_pagamento: string;
  status_pagamento: string;
  saiu_em: string | null;
  tem_pix_ativo: boolean;
  tem_pix_estornado: boolean;
  credito_gerado?: boolean;
  credito_status?: "disponivel" | "utilizado" | null;
  valor_pix: number | null;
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
    quantidadeMensalistas?: number;
  };
  pagamentos: PagamentoItem[];
  desistentes?: DesistenteFinanceiroItem[];
  permissoes: {
    podeGerenciarAdm: boolean;
    podeAprovarPix?: boolean;
    podeContestarEstornar?: boolean;
    podeGerenciarCaixa?: boolean;
  };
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

interface RodadaAnteriorItem {
  id: string;
  data_hora: string;
  valor: number;
  status: string;
}

function formatarStatusRodada(status: string): string {
  if (status === "encerrado") return "Encerrada";
  if (status === "fechado") return "Fechada";
  if (status === "sorteado") return "Sorteada";
  return status;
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
          "tela.financeiro",
        ),
      ),
    [gruposCtx],
  );
  const [grupoId] = useSelecaoGrupoSincronizada(grupos, grupoIdQuery);
  const [secaoAtiva, setSecaoAtiva] = useState<
    "caixa" | "jogo" | "creditos" | "mensalidades" | null
  >(() => {
    const aba = searchParams.get("aba");
    return aba === "caixa" ||
      aba === "jogo" ||
      aba === "creditos" ||
      aba === "mensalidades"
      ? aba
      : null;
  });
  const [fuso, setFuso] = useState("America/Sao_Paulo");
  const [dados, setDados] = useState<FinanceiroResponse | null>(null);
  const [jogoAtualId, setJogoAtualId] = useState<string | null>(null);
  const [rodadasAnteriores, setRodadasAnteriores] = useState<
    RodadaAnteriorItem[]
  >([]);
  const [rodadaSelecionadaId, setRodadaSelecionadaId] =
    useState<string>("atual");
  const [dadosUltimaEncerrada, setDadosUltimaEncerrada] =
    useState<FinanceiroResponse | null>(null);
  const [carregandoRodada, setCarregandoRodada] = useState(false);
  const [creditosDados, setCreditosDados] =
    useState<CreditosGrupoResponse | null>(null);
  const [carregando, setCarregando] = useState(() => grupos.length > 0);
  const [acaoId, setAcaoId] = useState<string | null>(null);
  const [comprovanteAberto, setComprovanteAberto] =
    useState<PagamentoItem | null>(null);
  const [erroImagemComprovante, setErroImagemComprovante] = useState(false);
  const modalComprovanteRef = useRef<HTMLDivElement>(null);
  const [acaoMotivoPendente, setAcaoMotivoPendente] = useState<{
    tipo: "contestar" | "estornar" | "gerar_credito";
    pagamento: PagamentoItem;
  } | null>(null);
  const [gerarCreditoEstorno, setGerarCreditoEstorno] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTipo, setToastTipo] = useState<"sucesso" | "erro">("sucesso");
  const [filtroPagamentos, setFiltroPagamentos] = useState<"todos" | "desistentes">("todos");

  const { setVoltarOverride } = useGestaoVoltarOverride();

  useEffect(() => {
    if (secaoAtiva === null) {
      setVoltarOverride(null);
      return;
    }

    setVoltarOverride({
      label: "Voltar para Financeiro",
      onVoltar: () => setSecaoAtiva(null),
    });

    return () => setVoltarOverride(null);
  }, [secaoAtiva, setVoltarOverride]);

  const loadSeqRef = useRef(0);
  const fecharToast = useCallback(() => setToastMsg(null), []);
  const notificar = useCallback((msg: string, tipo: "sucesso" | "erro") => {
    setToastTipo(tipo);
    setToastMsg(msg);
  }, []);

  const carregar = useCallback(async (idGrupo: string) => {
    const seq = ++loadSeqRef.current;
    setRodadaSelecionadaId("atual");
    setDadosUltimaEncerrada(null);
    try {
      const [resJogo, resCred, resRodadas] = await Promise.all([
        fetch(`/api/grupos/${idGrupo}/jogo-atual`),
        fetch(`/api/grupos/${idGrupo}/creditos`),
        fetch(`/api/grupos/${idGrupo}/financeiro/rodadas`),
      ]);
      if (seq !== loadSeqRef.current) return;

      if (resCred.ok) {
        const jsonCred = (await resCred.json()) as CreditosGrupoResponse;
        if (seq === loadSeqRef.current) {
          setCreditosDados(jsonCred);
        }
      } else {
        setCreditosDados(null);
      }

      let listaRodadas: RodadaAnteriorItem[] = [];
      if (resRodadas.ok) {
        const jsonRodadas = (await resRodadas.json()) as {
          rodadas?: RodadaAnteriorItem[];
        };
        listaRodadas = jsonRodadas.rodadas ?? [];
      }
      if (seq === loadSeqRef.current) {
        setRodadasAnteriores(listaRodadas);
      }

      const jsonJogo = await resJogo.json();
      if (seq !== loadSeqRef.current) return;
      if (!resJogo.ok || !jsonJogo.jogo?.id) {
        setJogoAtualId(null);
        setDados(null);
        return;
      }
      setJogoAtualId(jsonJogo.jogo.id as string);
      setFuso(jsonJogo.grupo?.fuso || "America/Sao_Paulo");

      const resFin = await fetch(`/api/jogos/${jsonJogo.jogo.id}/financeiro`);
      if (seq !== loadSeqRef.current) return;
      const jsonFin = await resFin.json();
      if (seq !== loadSeqRef.current) return;
      if (!resFin.ok) {
        setToastTipo("erro");
        setToastMsg(jsonFin.erro || "Erro ao carregar financeiro.");
        return;
      }
      const finAtual = jsonFin as FinanceiroResponse;
      setDados(finAtual);

      const atualVazia =
        finAtual.pagamentos.length === 0 &&
        finAtual.resumo.quantidadePagosPix === 0 &&
        finAtual.resumo.quantidadeLocal === 0 &&
        finAtual.resumo.quantidadePendentes === 0 &&
        finAtual.resumo.quantidadeContestados === 0;

      const ultimaEncerrada = listaRodadas.find(
        (r) => r.status === "encerrado",
      );
      if (atualVazia && ultimaEncerrada) {
        const resUltima = await fetch(
          `/api/jogos/${ultimaEncerrada.id}/financeiro`,
        );
        if (seq !== loadSeqRef.current) return;
        if (resUltima.ok) {
          setDadosUltimaEncerrada((await resUltima.json()) as FinanceiroResponse);
        }
      }
    } catch {
      if (seq === loadSeqRef.current) {
        setToastTipo("erro");
        setToastMsg("Erro de conexão.");
      }
    } finally {
      if (seq === loadSeqRef.current) {
        setCarregando(false);
      }
    }
  }, []);

  const selecionarRodada = useCallback(
    async (destino: string) => {
      const alvoId = destino === "atual" ? jogoAtualId : destino;
      if (!alvoId) return;
      const seq = ++loadSeqRef.current;
      setRodadaSelecionadaId(destino);
      setCarregandoRodada(true);
      try {
        const resFin = await fetch(`/api/jogos/${alvoId}/financeiro`);
        if (seq !== loadSeqRef.current) return;
        const jsonFin = await resFin.json();
        if (seq !== loadSeqRef.current) return;
        if (!resFin.ok) {
          setToastTipo("erro");
          setToastMsg(jsonFin.erro || "Erro ao carregar rodada.");
          return;
        }
        setDados(jsonFin as FinanceiroResponse);
      } catch {
        if (seq === loadSeqRef.current) {
          setToastTipo("erro");
          setToastMsg("Erro de conexão.");
        }
      } finally {
        if (seq === loadSeqRef.current) {
          setCarregandoRodada(false);
        }
      }
    },
    [jogoAtualId],
  );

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
    setGerarCreditoEstorno(false);
    setAcaoMotivoPendente({ tipo: "contestar", pagamento: p });
  }

  function estornar(p: PagamentoItem) {
    setGerarCreditoEstorno(false);
    setAcaoMotivoPendente({ tipo: "estornar", pagamento: p });
  }

  function abrirGerarCredito(p: PagamentoItem) {
    setGerarCreditoEstorno(false);
    setAcaoMotivoPendente({ tipo: "gerar_credito", pagamento: p });
  }

  async function aprovarAlerta(p: PagamentoItem) {
    setAcaoId(p.id);
    try {
      const res = await fetch(`/api/pagamentos/${p.id}/aprovar-alerta`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível aprovar a conferência.");
        return;
      }
      setToastTipo("sucesso");
      setToastMsg("Conferência do comprovante aprovada.");
      setComprovanteAberto((atual) =>
        atual?.id === p.id
          ? { ...atual, alerta_adm: null, pix_conjunto_ressalva: false }
          : atual,
      );
      await carregar(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setAcaoId(null);
    }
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
          : tipo === "gerar_credito"
            ? `/api/pagamentos/${p.id}/gerar-credito`
            : `/api/pagamentos/${p.id}/estornar`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          tipo === "estornar"
            ? { motivo, gerar_credito: gerarCreditoEstorno }
            : { motivo },
        ),
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(
          json.erro ||
            (tipo === "contestar"
              ? "Não foi possível contestar."
              : tipo === "gerar_credito"
                ? "Não foi possível gerar o crédito."
                : "Não foi possível registrar estorno."),
        );
        return;
      }
      const gerouCredito =
        (tipo === "estornar" || tipo === "gerar_credito") &&
        Boolean(json.credito_gerado);
      setAcaoMotivoPendente(null);
      setGerarCreditoEstorno(false);
      setToastTipo("sucesso");
      setToastMsg(
        tipo === "contestar"
          ? "Comprovante contestado."
          : tipo === "gerar_credito"
            ? `Crédito de ${real(p.valor)} gerado para ${p.apelido}!`
            : gerouCredito
              ? `Estorno registrado e crédito de ${real(p.valor)} concedido para ${p.apelido}!`
              : "Estorno registrado no histórico.",
      );
      if (dados?.jogo.id) {
        const [resFin, resCred] = await Promise.all([
          fetch(`/api/jogos/${dados.jogo.id}/financeiro`),
          fetch(`/api/grupos/${grupoId}/creditos`),
        ]);
        if (resFin.ok) {
          setDados((await resFin.json()) as FinanceiroResponse);
        }
        if (resCred.ok) {
          setCreditosDados((await resCred.json()) as CreditosGrupoResponse);
        }
      } else {
        await carregar(grupoId);
      }
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setAcaoId(null);
    }
  }

  const modoSomenteLeitura = rodadaSelecionadaId !== "atual";
  const rodadaAtualSemDados =
    !modoSomenteLeitura &&
    dados !== null &&
    dados.pagamentos.length === 0 &&
    dados.resumo.quantidadePagosPix === 0 &&
    dados.resumo.quantidadeLocal === 0 &&
    dados.resumo.quantidadePendentes === 0 &&
    dados.resumo.quantidadeContestados === 0;

  const tituloPagina =
    secaoAtiva === "caixa"
      ? "Caixa do Mês"
      : secaoAtiva === "jogo"
        ? "Pagamentos do Jogo"
        : secaoAtiva === "creditos"
          ? "Créditos de Cancelamento"
          : "Financeiro";

  const subtituloPagina =
    secaoAtiva === "caixa"
      ? "Abertura, entradas, saídas e fechamento mensal do grupo."
      : secaoAtiva === "jogo"
        ? "Comprovantes Pix, pagamentos no local, contestação e estornos."
        : secaoAtiva === "creditos"
          ? "Créditos gerados em partidas canceladas e histórico de utilização."
          : "Controle de caixa mensal, pagamentos do jogo atual e créditos.";

  return (
    <div className="space-y-6">
      <Toast mensagem={toastMsg} tipo={toastTipo} onFechar={fecharToast} />
      <ConfirmDialog
        aberto={acaoMotivoPendente !== null}
        titulo={
          acaoMotivoPendente?.tipo === "contestar"
            ? `Contestar Pix de ${acaoMotivoPendente.pagamento.apelido}?`
            : acaoMotivoPendente?.tipo === "gerar_credito"
              ? `Gerar crédito de ${real(acaoMotivoPendente.pagamento.valor)} para ${acaoMotivoPendente.pagamento.apelido}?`
              : `Registrar estorno para ${acaoMotivoPendente?.pagamento.apelido ?? ""}?`
        }
        descricao={
          acaoMotivoPendente?.tipo === "contestar"
            ? "O comprovante será marcado como contestado e o jogador precisará enviar um novo comprovante."
            : acaoMotivoPendente?.tipo === "gerar_credito"
              ? "Este estorno já registrado passará a valer como crédito disponível para o próximo jogo."
              : "O estorno ficará registrado no histórico financeiro desta partida."
        }
        labelConfirmar={
          acaoMotivoPendente?.tipo === "contestar"
            ? "Confirmar contestação"
            : acaoMotivoPendente?.tipo === "gerar_credito"
              ? "Gerar crédito"
              : gerarCreditoEstorno
                ? "Estornar e gerar crédito"
                : "Confirmar estorno"
        }
        variante={
          acaoMotivoPendente?.tipo === "gerar_credito"
            ? "primario"
            : "destrutivo"
        }
        comCampoMotivo
        motivoObrigatorio
        motivoInicial={
          acaoMotivoPendente?.tipo === "gerar_credito"
            ? acaoMotivoPendente.pagamento.motivo_estorno ||
              "Estorno convertido em crédito pelo ADM"
            : ""
        }
        labelCampoMotivo={
          acaoMotivoPendente?.tipo === "contestar"
            ? "Motivo da contestação *"
            : acaoMotivoPendente?.tipo === "gerar_credito"
              ? "Motivo do crédito *"
              : "Motivo do estorno *"
        }
        placeholderCampoMotivo="Mínimo de 3 caracteres..."
        processando={acaoId !== null}
        onCancelar={() => {
          setAcaoMotivoPendente(null);
          setGerarCreditoEstorno(false);
        }}
        onConfirmar={executarAcaoComMotivo}
      >
        {acaoMotivoPendente?.tipo === "estornar" && (
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-left text-xs text-emerald-950 transition hover:bg-emerald-100/70 dark:border-emerald-600/60 dark:bg-emerald-950/40 dark:text-emerald-100">
            <input
              type="checkbox"
              checked={gerarCreditoEstorno}
              disabled={acaoId !== null}
              onChange={(e) => setGerarCreditoEstorno(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-emerald-400 text-[#007a38] focus:ring-[#007a38]"
            />
            <span>
              <strong className="block text-emerald-950 dark:text-emerald-200">
                Gerar crédito de {real(acaoMotivoPendente.pagamento.valor)} para{" "}
                {acaoMotivoPendente.pagamento.apelido}
              </strong>
              <span className="mt-0.5 block font-normal text-emerald-900 dark:text-emerald-200/90">
                Desistiu com antecedência? Marque para deixar o valor como
                crédito disponível — será abatido automaticamente na próxima
                inscrição.
              </span>
            </span>
          </label>
        )}
      </ConfirmDialog>

      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
          {tituloPagina}
        </h1>
        <p className="mt-1 text-sm text-[#5a6270]">{subtituloPagina}</p>
      </div>

      {/* Seções do Financeiro no padrão de cards do Painel de Gestão */}
      {secaoAtiva === null ? (
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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

          <button
            type="button"
            onClick={() => setSecaoAtiva("mensalidades")}
            className="group relative flex flex-col justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 text-left transition hover:border-[#cbd5e1] active:scale-[0.98]"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Users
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
                Mensalidades
              </p>
              <p className="mt-0.5 text-xs leading-snug text-[#5a6270]">
                Controle mensal de mensalistas
              </p>
            </div>
          </button>
        </section>
      ) : secaoAtiva === "mensalidades" ? (
        grupoId ? (
          <MensalidadesGestaoClient
            grupoId={grupoId}
            fuso={fuso}
            podeGerenciar={Boolean(
              dados?.permissoes?.podeAprovarPix ||
                dados?.permissoes?.podeGerenciarCaixa ||
                dados?.permissoes?.podeGerenciarAdm ||
                grupos.find((g) => g.id === grupoId)?.papel_adm,
            )}
            onNotificar={(m) => notificar(m.texto, m.tipo === "ok" ? "sucesso" : "erro")}
          />
        ) : (
          <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-sm text-[#5a6270]">
            Nenhum grupo encontrado.
          </div>
        )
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
              <div className="rounded-2xl border border-emerald-300 bg-white p-4 dark:border-emerald-500/50 dark:bg-[#0d1c36]">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  Disponíveis ({creditosDados.resumo.quantidadeDisponivel})
                </p>
                <p className="mt-1 text-xl font-extrabold text-emerald-700 dark:text-emerald-300">
                  {real(creditosDados.resumo.totalDisponivel)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#93c5fd] bg-white p-4 dark:border-sky-500/50 dark:bg-[#0d1c36]">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#0066e6] dark:text-sky-300">
                  Já utilizados ({creditosDados.resumo.quantidadeUtilizado})
                </p>
                <p className="mt-1 text-xl font-extrabold text-[#0066e6] dark:text-sky-300">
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
                          <p className="mt-1 inline-flex items-center gap-1 rounded-lg border border-[#bfdbfe] bg-[#e8f4ff] px-2 py-0.5 text-[11px] font-semibold text-[#0052bd] dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300">
                            ✓ Abatido em{" "}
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
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                            c.status === "disponivel"
                              ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/50 dark:bg-emerald-500/20 dark:text-emerald-200"
                              : c.status === "utilizado"
                                ? "border-[#93c5fd] bg-[#e8f4ff] text-[#0052bd] dark:border-sky-500/50 dark:bg-sky-500/20 dark:text-sky-200"
                                : "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/50 dark:bg-amber-500/20 dark:text-amber-200"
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
      ) : carregando || carregandoRodada ? (
        <AppLoader mensagem="Carregando pagamentos do jogo..." />
      ) : !dados ? (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-sm text-[#5a6270]">
          Nenhum jogo encontrado.
        </div>
      ) : (
        <>
          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <label
                  htmlFor="financeiro-seletor-rodada"
                  className="block text-xs font-bold uppercase tracking-wider text-[#5a6270]"
                >
                  Rodada selecionada
                </label>
                <p className="mt-0.5 text-xs text-[#5a6270]">
                  Consulte a rodada atual ou visualize rodadas anteriores dos
                  últimos 90 dias.
                </p>
              </div>
              <select
                id="financeiro-seletor-rodada"
                value={rodadaSelecionadaId}
                onChange={(e) => selecionarRodada(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 py-2 text-sm font-semibold text-[#1a1a2e] outline-none focus:border-[#0066e6] sm:w-auto sm:min-w-[16rem]"
              >
                <option value="atual">
                  Rodada atual (
                  {formatarDataHoraFuso(
                    dados.jogo.data_hora,
                    fuso,
                  )}
                  )
                </option>
                {rodadasAnteriores.map((r) => (
                  <option key={r.id} value={r.id}>
                    {formatarDataHoraFuso(r.data_hora, fuso)} ·{" "}
                    {formatarStatusRodada(r.status)}
                  </option>
                ))}
              </select>
            </div>

            {modoSomenteLeitura && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
                <span>
                  <strong>Rodada anterior ({formatarStatusRodada(dados.jogo.status)}):</strong>{" "}
                  contestações ficam desabilitadas; você ainda pode registrar
                  estorno com opção de crédito.
                </span>
                <button
                  type="button"
                  onClick={() => selecionarRodada("atual")}
                  className="inline-flex min-h-11 items-center rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-bold text-amber-950 transition hover:bg-amber-100 lg:min-h-9"
                >
                  Voltar para rodada atual
                </button>
              </div>
            )}
          </section>

          {rodadaAtualSemDados && (
            <div className="space-y-3">
              <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
                <h2 className="text-sm font-extrabold text-[#1a1a2e]">
                  Rodada atual ainda sem inscritos ou pagamentos
                </h2>
                <p className="mt-1 text-sm text-[#5a6270]">
                  A semana já virou para o jogo de{" "}
                  <strong>
                    {formatarDataHoraFuso(dados.jogo.data_hora, fuso)}
                  </strong>
                  , por isso os valores desta partida começam zerados. Os
                  pagamentos das semanas anteriores não foram apagados e
                  continuam somados normalmente no{" "}
                  <button
                    type="button"
                    onClick={() => setSecaoAtiva("caixa")}
                    className="font-bold text-[#0066e6] underline"
                  >
                    Caixa do Mês
                  </button>
                  .
                </p>
              </section>

              {dadosUltimaEncerrada && (
                <section className="rounded-2xl border border-[#cbd5e1] bg-[#f8fafc] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-[#5a6270]">
                        Última rodada encerrada
                      </p>
                      <p className="mt-0.5 text-sm font-extrabold text-[#1a1a2e]">
                        {formatarDataHoraFuso(
                          dadosUltimaEncerrada.jogo.data_hora,
                          fuso,
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        selecionarRodada(dadosUltimaEncerrada.jogo.id)
                      }
                      className="inline-flex min-h-11 items-center rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#0052bd]"
                    >
                      Abrir última rodada
                    </button>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-xl border border-[#e2e8f0] bg-white p-2.5">
                      <span className="block text-[#5a6270]">Pix</span>
                      <strong className="text-sm text-[#0066e6]">
                        {real(dadosUltimaEncerrada.resumo.totalPixArrecadado)}
                      </strong>
                      <span className="block text-[11px] text-[#5a6270]">
                        {dadosUltimaEncerrada.resumo.quantidadePagosPix} pago(s)
                      </span>
                    </div>
                    <div className="rounded-xl border border-[#e2e8f0] bg-white p-2.5">
                      <span className="block text-[#5a6270]">No local</span>
                      <strong className="text-sm text-[#021849]">
                        {real(dadosUltimaEncerrada.resumo.totalLocalPrevisto)}
                      </strong>
                      <span className="block text-[11px] text-[#5a6270]">
                        {dadosUltimaEncerrada.resumo.quantidadeLocal} titular(es)
                      </span>
                    </div>
                    <div className="rounded-xl border border-[#e2e8f0] bg-white p-2.5">
                      <span className="block text-[#5a6270]">Estornados</span>
                      <strong className="text-sm text-[#1a1a2e]">
                        {real(dadosUltimaEncerrada.resumo.totalEstornado)}
                      </strong>
                      <span className="block text-[11px] text-[#5a6270]">
                        {dadosUltimaEncerrada.pagamentos.length} registro(s)
                      </span>
                    </div>
                  </div>
                </section>
              )}
            </div>
          )}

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

            {(() => {
              const desistentesComPix = dados.pagamentos.filter(
                (p) =>
                  p.situacao_inscricao &&
                  p.situacao_inscricao !== "ativa",
              );
              const listaFiltrada =
                filtroPagamentos === "desistentes"
                  ? desistentesComPix
                  : dados.pagamentos;

              if (dados.pagamentos.length === 0) {
                return (
                  <p className="rounded-xl bg-[#f4f7fc] p-4 text-center text-sm text-[#5a6270]">
                    Nenhum comprovante Pix enviado neste jogo ainda.
                  </p>
                );
              }

              return (
                <>
                  {desistentesComPix.length > 0 && (
                    <div className="mb-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setFiltroPagamentos("todos")}
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                          filtroPagamentos === "todos"
                            ? "bg-[#0066e6] text-white"
                            : "bg-[#f4f7fc] text-[#5a6270] hover:bg-[#e2e8f0]"
                        }`}
                      >
                        Todos ({dados.pagamentos.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setFiltroPagamentos("desistentes")}
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                          filtroPagamentos === "desistentes"
                            ? "bg-amber-600 text-white"
                            : "bg-amber-50 text-amber-900 hover:bg-amber-100"
                        }`}
                      >
                        Desistiram / saíram ({desistentesComPix.length})
                      </button>
                    </div>
                  )}
                  <ul className="divide-y divide-[#f1f5f9]">
                    {listaFiltrada.map((p) => (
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
                        {p.origem === "mercadopago" && (
                          <span className="ml-2 inline-flex items-center rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                            Mercado Pago
                          </span>
                        )}
                        {p.situacao_inscricao &&
                          p.situacao_inscricao !== "ativa" && (
                            <span
                              className={`ml-2 inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                p.situacao_inscricao === "removida_adm"
                                  ? "bg-red-100 text-red-800"
                                  : "bg-amber-100 text-amber-900"
                              }`}
                            >
                              {p.situacao_inscricao === "removida_adm"
                                ? "Removido pelo ADM"
                                : p.situacao_inscricao === "removida_nao_pago"
                                  ? "Removido (não pagou)"
                                  : "Desistiu da lista"}
                            </span>
                          )}
                      </p>
                      {(p.situacao_inscricao === "cancelada" ||
                        p.situacao_inscricao === "removida_adm") &&
                        !p.estornado &&
                        !p.contestado && (
                          <p className="mt-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900">
                            ⚠️ Jogador saiu da lista após o pagamento — verifique se precisa estornar.
                          </p>
                        )}
                      {p.origem === "mercadopago" && p.valor_bruto_mp !== null && p.valor_bruto_mp !== undefined && (
                        <p className="text-[11px] text-[#5a6270] dark:text-[#9fb3d1]">
                          Pago: {real(p.valor_bruto_mp)} · Taxa MP:{" "}
                          {real(p.taxa_mp ?? 0)} · Líquido no caixa:{" "}
                          <strong className="text-emerald-700 dark:text-emerald-300">
                            {real(p.valor_liquido_mp ?? p.valor)}
                          </strong>
                        </p>
                      )}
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
                        <div className="mt-1 space-y-1">
                          <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                            {p.credito_gerado
                              ? `Estornado com crédito: ${p.motivo_estorno}`
                              : `Estornado: ${p.motivo_estorno}`}
                          </p>
                          {p.credito_gerado && (
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                                p.credito_status === "utilizado"
                                  ? "border-[#93c5fd] bg-[#e8f4ff] text-[#0052bd] dark:border-sky-500/50 dark:bg-sky-500/20 dark:text-sky-200"
                                  : "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-600/60 dark:bg-emerald-950/50 dark:text-emerald-200"
                              }`}
                            >
                              {p.credito_status === "utilizado"
                                ? "Crédito já utilizado"
                                : "Crédito disponível para o próximo jogo"}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-nowrap items-center gap-1.5 sm:flex-wrap sm:gap-2">
                      {p.comprovante_url ? (
                        <button
                          type="button"
                          onClick={() => {
                            setErroImagemComprovante(false);
                            setComprovanteAberto(p);
                          }}
                          className="inline-flex min-h-9 flex-auto items-center justify-center whitespace-nowrap rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-2 py-1.5 text-[11px] font-semibold text-[#021849] transition hover:bg-[#f1f5f9] sm:min-h-10 sm:flex-none sm:rounded-xl sm:px-3.5 sm:py-2 sm:text-xs"
                        >
                          <span className="sm:hidden">Comprovante</span>
                          <span className="hidden sm:inline">Ver comprovante</span>
                        </button>
                      ) : (
                        <span className="inline-flex min-h-9 items-center whitespace-nowrap rounded-lg bg-[#f4f7fc] px-2 py-1 text-[11px] font-medium text-[#5a6270] sm:px-2.5 sm:text-xs">
                          Arquivo limpo
                        </span>
                      )}

                      {!modoSomenteLeitura &&
                        (dados.permissoes.podeAprovarPix ??
                          dados.permissoes.podeGerenciarAdm) &&
                        !p.contestado &&
                        !p.estornado &&
                        (p.alerta_adm || p.pix_conjunto_ressalva) && (
                          <button
                            type="button"
                            disabled={acaoId === p.id}
                            onClick={() => aprovarAlerta(p)}
                            className="inline-flex min-h-9 flex-auto items-center justify-center whitespace-nowrap rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-1.5 text-[11px] font-bold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50 sm:min-h-10 sm:flex-none sm:rounded-xl sm:px-3.5 sm:py-2 sm:text-xs"
                          >
                            {acaoId === p.id ? "Aprovando..." : "Aprovar"}
                          </button>
                        )}

                      {!modoSomenteLeitura &&
                        (dados.permissoes.podeContestarEstornar ??
                          dados.permissoes.podeGerenciarAdm) &&
                        !p.contestado &&
                        !p.estornado && (
                          <button
                            type="button"
                            disabled={acaoId === p.id}
                            onClick={() => contestar(p)}
                            className="inline-flex min-h-9 flex-auto items-center justify-center whitespace-nowrap rounded-lg border border-red-200 px-2 py-1.5 text-[11px] font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-50 sm:min-h-10 sm:flex-none sm:rounded-xl sm:px-3.5 sm:py-2 sm:text-xs"
                          >
                            Contestar
                          </button>
                        )}

                      {(dados.permissoes.podeContestarEstornar ??
                        dados.permissoes.podeGerenciarAdm) &&
                        !p.estornado && (
                        <button
                          type="button"
                          disabled={acaoId === p.id}
                          onClick={() => estornar(p)}
                          className="inline-flex min-h-9 flex-auto items-center justify-center whitespace-nowrap rounded-lg border border-amber-300 px-2 py-1.5 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-50 disabled:opacity-50 sm:min-h-10 sm:flex-none sm:rounded-xl sm:px-3.5 sm:py-2 sm:text-xs"
                        >
                          Estornar
                        </button>
                      )}

                      {(dados.permissoes.podeContestarEstornar ??
                        dados.permissoes.podeGerenciarAdm) &&
                        p.estornado &&
                        !p.credito_gerado &&
                        p.pode_gerar_credito !== false && (
                        <button
                          type="button"
                          disabled={acaoId === p.id}
                          onClick={() => abrirGerarCredito(p)}
                          className="inline-flex min-h-9 flex-auto items-center justify-center whitespace-nowrap rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-1.5 text-[11px] font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-600/60 dark:bg-emerald-950/50 dark:text-emerald-200 sm:min-h-10 sm:flex-none sm:rounded-xl sm:px-3.5 sm:py-2 sm:text-xs"
                        >
                          Gerar crédito
                        </button>
                      )}
                    </div>
                  </li>
                ))}
                  </ul>
                </>
              );
            })()}
          </section>

          {dados.desistentes && dados.desistentes.length > 0 && (
            <section className="rounded-2xl border border-amber-200 bg-white p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-amber-800">
                  Desistências e remoções ({dados.desistentes.length})
                </h2>
                <span className="text-xs text-[#5a6270]">
                  Saídas registradas nesta rodada
                </span>
              </div>
              <ul className="divide-y divide-[#f1f5f9]">
                {dados.desistentes.map((d) => {
                  const horaSaida = d.saiu_em
                    ? formatarHoraFuso(d.saiu_em, fuso)
                    : null;
                  return (
                    <li
                      key={d.inscricao_id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[#1a1a2e]">
                          {d.apelido}
                        </p>
                        <p className="text-xs text-[#5a6270]">
                          {d.tipo === "titular" ? "Era titular" : "Era suplente"}
                          {" · "}
                          {d.situacao === "removida_adm"
                            ? "Removido pelo ADM"
                            : "Desistiu"}
                          {horaSaida ? ` às ${horaSaida}` : ""}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          d.tem_pix_ativo
                            ? "border border-amber-300 bg-amber-100 text-amber-900"
                            : d.credito_gerado
                              ? "border border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-600/60 dark:bg-emerald-950/50 dark:text-emerald-200"
                              : d.tem_pix_estornado
                                ? "bg-[#f1f5f9] text-[#5a6270]"
                                : "bg-[#f8fafc] text-[#5a6270]"
                        }`}
                      >
                        {d.tem_pix_ativo
                          ? `Pix pago${d.valor_pix ? ` (${real(d.valor_pix)})` : ""} · avaliar estorno`
                          : d.credito_gerado
                            ? d.credito_status === "utilizado"
                              ? "Crédito utilizado"
                              : "Crédito próx. jogo"
                            : d.tem_pix_estornado
                              ? "Pix estornado"
                              : d.status_pagamento === "local"
                                ? "No local"
                                : d.status_pagamento === "mensalista"
                                  ? "Mensalista"
                                  : "Não havia pago"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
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
                <div className="flex w-full flex-col gap-2">
                  <iframe
                    src={comprovanteAberto.comprovante_url}
                    title={`Comprovante PDF de ${comprovanteAberto.apelido}`}
                    className="h-[62vh] w-full rounded-xl border border-[#e2e8f0] bg-white"
                  />
                  <p className="text-center text-[11px] text-[#5a6270]">
                    Em alguns celulares o PDF não abre dentro da janela — use{" "}
                    <a
                      href={comprovanteAberto.comprovante_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-[#0066e6] underline"
                    >
                      Abrir original ↗
                    </a>{" "}
                    para visualizar em tela cheia.
                  </p>
                </div>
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

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e2e8f0] px-4 py-2.5">
              <a
                href={comprovanteAberto.comprovante_url}
                target="_blank"
                rel="noopener noreferrer"
                className="tap-target text-xs font-semibold text-[#0066e6] hover:underline"
              >
                Abrir original ↗
              </a>
              <div className="flex items-center gap-2">
                {!modoSomenteLeitura &&
                  (dados?.permissoes.podeAprovarPix ??
                    dados?.permissoes.podeGerenciarAdm) &&
                  !comprovanteAberto.contestado &&
                  !comprovanteAberto.estornado &&
                  (comprovanteAberto.alerta_adm ||
                    comprovanteAberto.pix_conjunto_ressalva) && (
                    <button
                      type="button"
                      disabled={acaoId === comprovanteAberto.id}
                      onClick={() => aprovarAlerta(comprovanteAberto)}
                      className="inline-flex min-h-11 items-center rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
                    >
                      {acaoId === comprovanteAberto.id
                        ? "Aprovando..."
                        : "Aprovar"}
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => setComprovanteAberto(null)}
                  className="inline-flex min-h-11 items-center rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#0052bd]"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
