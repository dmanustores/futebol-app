"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CloudRain, CreditCard, History, TrendingUp, Users, Wallet, X } from "lucide-react";
import { formatarMoedaReal as real } from "@/src/domain/moeda";
import {
  formatarDataHoraCurtaFuso,
  formatarDataHoraFuso,
  formatarHoraFuso,
} from "@/src/domain/tempo";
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
import {
  resolverPermissoesGrupo,
  temAcessoTelaFinanceiro,
  temPermissaoGestao,
} from "@/src/domain/permissoes";
import type { GrupoConfigDados } from "@/src/schemas/grupos";

interface GrupoItem {
  id: string;
  nome: string;
  papel_adm: boolean;
  papel_fiscal: boolean;
  is_superadmin?: boolean;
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
  credito_criado_em?: string | null;
  pode_gerar_credito?: boolean;
  apelido: string;
  nome: string;
  situacao_inscricao?: "ativa" | "cancelada" | "removida_nao_pago" | "removida_adm";
}

function ehPagamentoParaAprovar(p: PagamentoItem): boolean {
  return (
    Boolean(p.alerta_adm || p.pix_conjunto_ressalva) &&
    !p.contestado &&
    !p.estornado
  );
}

interface TitularFinanceiroItem {
  inscricao_id: string;
  apelido: string;
  eh_convidado: boolean;
  forma_pagamento: string;
  status_pagamento: string;
  usou_credito: boolean;
  tem_pix_ativo: boolean;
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
  titulares?: TitularFinanceiroItem[];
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
        temAcessoTelaFinanceiro({
          isSuperadmin: Boolean(g.is_superadmin),
          papelAdm: Boolean(g.papel_adm),
          papelFiscal: Boolean(g.papel_fiscal),
          permissoes: resolverPermissoesGrupo(g.config?.permissoes),
        }),
      ),
    [gruposCtx],
  );
  const [grupoId] = useSelecaoGrupoSincronizada(grupos, grupoIdQuery);
  const grupoSelecionado = useMemo(
    () => grupos.find((g) => g.id === grupoId) ?? null,
    [grupos, grupoId],
  );
  const {
    podeVerCaixa,
    podeVerJogo,
    podeVerCreditos,
    podeVerMensalidades,
    podeVerHistorico,
  } = useMemo(() => {
    if (!grupoSelecionado) {
      return {
        podeVerCaixa: false,
        podeVerJogo: false,
        podeVerCreditos: false,
        podeVerMensalidades: false,
        podeVerHistorico: false,
      };
    }
    const ctx = {
      isSuperadmin: Boolean(grupoSelecionado.is_superadmin),
      papelAdm: Boolean(grupoSelecionado.papel_adm),
      papelFiscal: Boolean(grupoSelecionado.papel_fiscal),
      permissoes: resolverPermissoesGrupo(grupoSelecionado.config?.permissoes),
    };
    const telaFin = temPermissaoGestao(ctx, "tela.financeiro");
    const aprovar = temPermissaoGestao(ctx, "fin.aprovar_pix");
    const contestar = temPermissaoGestao(ctx, "fin.contestar_estornar");
    const caixa = temPermissaoGestao(ctx, "fin.caixa");
    const caixaExcluir = temPermissaoGestao(ctx, "fin.caixa_excluir");
    return {
      podeVerCaixa: telaFin || caixa || caixaExcluir,
      podeVerJogo: telaFin || aprovar || contestar,
      podeVerCreditos: telaFin,
      podeVerMensalidades: telaFin,
      podeVerHistorico: telaFin,
    };
  }, [grupoSelecionado]);
  const [secaoSelecionada, setSecaoAtiva] = useState<
    "caixa" | "jogo" | "creditos" | "mensalidades" | "historico" | null
  >(() => {
    const aba = searchParams.get("aba");
    return aba === "caixa" ||
      aba === "jogo" ||
      aba === "creditos" ||
      aba === "mensalidades" ||
      aba === "historico"
      ? aba
      : null;
  });
  const secaoAtiva:
    | "caixa"
    | "jogo"
    | "creditos"
    | "mensalidades"
    | "historico"
    | null =
    !grupoSelecionado || secaoSelecionada === null
      ? null
      : (secaoSelecionada === "caixa" && podeVerCaixa) ||
          (secaoSelecionada === "jogo" && podeVerJogo) ||
          (secaoSelecionada === "creditos" && podeVerCreditos) ||
          (secaoSelecionada === "mensalidades" && podeVerMensalidades) ||
          (secaoSelecionada === "historico" && podeVerHistorico)
        ? secaoSelecionada
        : null;
  const [fuso, setFuso] = useState("America/Sao_Paulo");
  const [dados, setDados] = useState<FinanceiroResponse | null>(null);
  const [rodadasAnteriores, setRodadasAnteriores] = useState<
    RodadaAnteriorItem[]
  >([]);
  const [historicoRodadaId, setHistoricoRodadaId] = useState<string>("");
  const [dadosHistorico, setDadosHistorico] =
    useState<FinanceiroResponse | null>(null);
  const [carregandoHistorico, setCarregandoHistorico] = useState(false);
  const [filtroHistorico, setFiltroHistorico] = useState<
    "todos" | "pagos" | "estornados"
  >("todos");
  const [dadosUltimaEncerrada, setDadosUltimaEncerrada] =
    useState<FinanceiroResponse | null>(null);
  const [creditosDados, setCreditosDados] =
    useState<CreditosGrupoResponse | null>(null);
  const [caixaResumo, setCaixaResumo] = useState<{
    ano: number;
    mes: number;
    status: "aberto" | "fechado" | null;
    saldoInicial: number;
    totalEntradas: number;
    totalSaidas: number;
    saldoAtual: number;
  } | null>(null);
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
  const [filtroPagamentos, setFiltroPagamentos] = useState<
    | "todos"
    | "pix"
    | "local"
    | "pendentes"
    | "para_aprovar"
    | "estornados"
    | "desistentes"
  >("todos");
  const [filtroCreditos, setFiltroCreditos] = useState<
    "disponivel" | "utilizado" | "todos"
  >("disponivel");
  const [buscaCreditos, setBuscaCreditos] = useState("");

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

  const carregar = useCallback(
    async (idGrupo: string) => {
      const seq = ++loadSeqRef.current;
      setDadosUltimaEncerrada(null);
      setDadosHistorico(null);
      setHistoricoRodadaId("");
      try {
        const [resJogo, resCred, resRodadas, resCaixa] = await Promise.all([
          podeVerJogo ? fetch(`/api/grupos/${idGrupo}/jogo-atual`) : Promise.resolve(null),
          podeVerCreditos ? fetch(`/api/grupos/${idGrupo}/creditos`) : Promise.resolve(null),
          podeVerHistorico
            ? fetch(`/api/grupos/${idGrupo}/financeiro/rodadas`)
            : Promise.resolve(null),
          podeVerCaixa ? fetch(`/api/grupos/${idGrupo}/caixa`) : Promise.resolve(null),
        ]);
        if (seq !== loadSeqRef.current) return;

        if (resCaixa && resCaixa.ok) {
          const jsonCaixa = (await resCaixa.json()) as {
            periodo?: { ano: number; mes: number };
            caixaMes?: { status: "aberto" | "fechado" } | null;
            resumo?: {
              saldoInicial: number;
              totalEntradas: number;
              totalSaidas: number;
              saldoAtual: number;
            } | null;
          };
          if (seq === loadSeqRef.current) {
            setCaixaResumo(
              jsonCaixa.periodo
                ? {
                    ano: jsonCaixa.periodo.ano,
                    mes: jsonCaixa.periodo.mes,
                    status: jsonCaixa.caixaMes?.status ?? null,
                    saldoInicial: Number(jsonCaixa.resumo?.saldoInicial ?? 0),
                    totalEntradas: Number(jsonCaixa.resumo?.totalEntradas ?? 0),
                    totalSaidas: Number(jsonCaixa.resumo?.totalSaidas ?? 0),
                    saldoAtual: Number(jsonCaixa.resumo?.saldoAtual ?? 0),
                  }
                : null,
            );
          }
        } else if (seq === loadSeqRef.current) {
          setCaixaResumo(null);
        }

        if (resCred && resCred.ok) {
          const jsonCred = (await resCred.json()) as CreditosGrupoResponse;
          if (seq === loadSeqRef.current) {
            setCreditosDados(jsonCred);
          }
        } else {
          setCreditosDados(null);
        }

        let listaRodadas: RodadaAnteriorItem[] = [];
        if (resRodadas && resRodadas.ok) {
          const jsonRodadas = (await resRodadas.json()) as {
            rodadas?: RodadaAnteriorItem[];
          };
          listaRodadas = jsonRodadas.rodadas ?? [];
        }
        if (seq === loadSeqRef.current) {
          setRodadasAnteriores(listaRodadas);
          if (listaRodadas.length > 0) {
            setHistoricoRodadaId(listaRodadas[0].id);
          }
        }

        if (!resJogo) {
          setDados(null);
          return;
        }
        const jsonJogo = await resJogo.json();
        if (seq !== loadSeqRef.current) return;
        if (!resJogo.ok || !jsonJogo.jogo?.id) {
          setDados(null);
          return;
        }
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
        if (atualVazia && ultimaEncerrada && podeVerHistorico) {
          const resUltima = await fetch(
            `/api/jogos/${ultimaEncerrada.id}/financeiro`,
          );
          if (seq !== loadSeqRef.current) return;
          if (resUltima.ok) {
            const ultimaJson = (await resUltima.json()) as FinanceiroResponse;
            setDadosUltimaEncerrada(ultimaJson);
            if (listaRodadas[0]?.id === ultimaEncerrada.id) {
              setDadosHistorico(ultimaJson);
            }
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
    },
    [podeVerCaixa, podeVerCreditos, podeVerHistorico, podeVerJogo],
  );

  const carregarHistoricoRodada = useCallback(async (rodadaId: string) => {
    if (!rodadaId) return;
    setHistoricoRodadaId(rodadaId);
    setCarregandoHistorico(true);
    try {
      const resFin = await fetch(`/api/jogos/${rodadaId}/financeiro`);
      const jsonFin = await resFin.json();
      if (!resFin.ok) {
        setToastTipo("erro");
        setToastMsg(jsonFin.erro || "Erro ao carregar histórico da rodada.");
        return;
      }
      setDadosHistorico(jsonFin as FinanceiroResponse);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setCarregandoHistorico(false);
    }
  }, []);

  const abrirHistoricoRodada = useCallback(
    (rodadaId?: string) => {
      const alvo = rodadaId || historicoRodadaId || rodadasAnteriores[0]?.id;
      setSecaoAtiva("historico");
      if (alvo && dadosHistorico?.jogo.id !== alvo) {
        void carregarHistoricoRodada(alvo);
      }
    },
    [carregarHistoricoRodada, dadosHistorico?.jogo.id, historicoRodadaId, rodadasAnteriores],
  );

  useEffect(() => {
    if (
      secaoAtiva !== "historico" ||
      !historicoRodadaId ||
      dadosHistorico?.jogo.id === historicoRodadaId
    ) {
      return;
    }
    let cancelado = false;
    fetch(`/api/jogos/${historicoRodadaId}/financeiro`)
      .then(async (res) => {
        if (!res.ok || cancelado) return;
        const json = (await res.json()) as FinanceiroResponse;
        if (!cancelado) {
          setDadosHistorico(json);
        }
      })
      .catch(() => {});
    return () => {
      cancelado = true;
    };
  }, [secaoAtiva, historicoRodadaId, dadosHistorico?.jogo.id]);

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

  const modoSomenteLeitura = false;
  const rodadaAtualSemDados =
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
          : secaoAtiva === "historico"
            ? "Histórico de Rodadas"
            : "Financeiro";

  const subtituloPagina =
    secaoAtiva === "caixa"
      ? "Abertura, entradas, saídas e fechamento mensal do grupo."
      : secaoAtiva === "jogo"
        ? "Comprovantes Pix, pagamentos no local, contestação e estornos da rodada atual."
        : secaoAtiva === "creditos"
          ? "Créditos gerados em partidas canceladas e histórico de utilização."
          : secaoAtiva === "historico"
            ? "Resumo em linhas das rodadas anteriores dos últimos 90 dias."
            : "Controle de caixa mensal, pagamentos do jogo atual, créditos e histórico.";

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

      {secaoAtiva !== null && (
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e] dark:text-white">
            {tituloPagina}
          </h1>
          <p className="mt-1 text-sm text-[#5a6270] dark:text-[#94a3b8]">
            {subtituloPagina}
          </p>
        </div>
      )}

      {/* Menu principal do Financeiro no padrão de cabeçalho + 2 colunas do Painel de Gestão + Dashboard minimalista */}
      {secaoAtiva === null ? (
        <div className="space-y-4">
          <header className="rounded-2xl border border-[#bfdbfe] bg-gradient-to-br from-[#e8f4ff] to-white p-5 shadow-sm dark:border-[#1e3a5f] dark:from-[#0a224d] dark:to-[#07152e] sm:p-6">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#0066e6] dark:text-[#38bdf8]">
              FINANCEIRO
            </p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#021849] dark:text-white">
              {tituloPagina}
            </h1>
            <p className="mt-1 text-sm text-[#475569] dark:text-[#cbd5e1]">
              {subtituloPagina}
            </p>
          </header>

          {/* Dashboard financeiro minimalista animado (somente se tem acesso ao caixa) */}
          {podeVerCaixa && (
          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 shadow-sm dark:border-[#1e3a5f] dark:bg-[#0d1c36] sm:p-5">
            {(() => {
              const entradas = caixaResumo?.totalEntradas ?? 0;
              const saidas = caixaResumo?.totalSaidas ?? 0;
              const baseFluxo = Math.max(entradas + saidas, 1);
              const pctEntradas = Math.min(
                100,
                Math.round((entradas / baseFluxo) * 100),
              );
              const pctSaidas = Math.min(
                100 - pctEntradas,
                Math.round((saidas / baseFluxo) * 100),
              );
              const pendenciasJogo =
                (dados?.resumo.quantidadePendentes ?? 0) +
                (dados?.resumo.quantidadeContestados ?? 0);
              const pagosJogo =
                (dados?.resumo.quantidadePagosPix ?? 0) +
                (dados?.resumo.quantidadeLocal ?? 0);
              const alertasAdm = (dados?.pagamentos ?? []).filter(
                ehPagamentoParaAprovar,
              ).length;

              return (
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#e8f4ff] text-[#0066e6] dark:bg-[#13294b] dark:text-[#38bdf8]">
                        <TrendingUp
                          size={16}
                          strokeWidth={ICON_STROKE}
                          aria-hidden="true"
                        />
                      </span>
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#5a6270] dark:text-[#94a3b8]">
                          Saldo em caixa
                          {caixaResumo
                            ? ` · ${String(caixaResumo.mes).padStart(2, "0")}/${caixaResumo.ano}`
                            : ""}
                        </p>
                        <p
                          className={`text-xl font-extrabold tracking-tight ${
                            (caixaResumo?.saldoAtual ?? 0) >= 0
                              ? "text-[#021849] dark:text-white"
                              : "text-red-600 dark:text-red-400"
                          }`}
                        >
                          {caixaResumo ? real(caixaResumo.saldoAtual) : "—"}
                        </p>
                      </div>
                    </div>

                    {caixaResumo && (
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                          caixaResumo.status === "aberto"
                            ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:text-emerald-300"
                            : caixaResumo.status === "fechado"
                              ? "border-[#cbd5e1] bg-[#f8fafc] text-[#475569] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#cbd5e1]"
                              : "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/50 dark:text-amber-300"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            caixaResumo.status === "aberto"
                              ? "animate-pulse bg-emerald-500"
                              : caixaResumo.status === "fechado"
                                ? "bg-slate-400"
                                : "bg-amber-500"
                          }`}
                        />
                        {caixaResumo.status === "aberto"
                          ? "Caixa aberto"
                          : caixaResumo.status === "fechado"
                            ? "Mês fechado"
                            : "Não aberto"}
                      </span>
                    )}
                  </div>

                  {/* Barra proporcional animada: Entradas vs Saídas */}
                  <div className="space-y-1.5">
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#f1f5f9] dark:bg-[#162a4c]">
                      <div
                        className="h-full bg-[#0066e6] transition-all duration-700 ease-out dark:bg-[#38bdf8]"
                        style={{
                          width:
                            entradas + saidas > 0 ? `${pctEntradas}%` : "0%",
                        }}
                      />
                      <div
                        className="h-full bg-rose-500 transition-all duration-700 ease-out dark:bg-rose-400"
                        style={{
                          width: entradas + saidas > 0 ? `${pctSaidas}%` : "0%",
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-semibold">
                      <span className="text-[#0066e6] dark:text-[#38bdf8]">
                        Entradas: {caixaResumo ? real(entradas) : "—"}
                      </span>
                      <span className="text-rose-600 dark:text-rose-400">
                        Saídas: {caixaResumo ? real(saidas) : "—"}
                      </span>
                    </div>
                  </div>

                  {/* Indicadores rápidos clicáveis */}
                  <div
                    className={`grid gap-2 pt-1 ${
                      podeVerJogo && podeVerCreditos
                        ? "grid-cols-3"
                        : podeVerJogo || podeVerCreditos
                          ? "grid-cols-2"
                          : "grid-cols-1"
                    }`}
                  >
                    {podeVerJogo && (
                    <button
                      type="button"
                      onClick={() => setSecaoAtiva("jogo")}
                      className="flex min-w-0 flex-col justify-between rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-2.5 py-2 text-left transition hover:border-[#0066e6]/40 dark:border-[#1e3a5f] dark:bg-[#081326] dark:hover:border-[#38bdf8]/40"
                    >
                      <p className="truncate text-[10px] font-bold uppercase tracking-wider text-[#5a6270] dark:text-[#94a3b8]">
                        Jogo atual
                      </p>
                      <p className="mt-1 flex items-center gap-1 whitespace-nowrap text-[11px] font-extrabold leading-tight text-[#1a1a2e] sm:text-xs dark:text-white">
                        {!dados ? (
                          <span className="text-[#5a6270] dark:text-[#94a3b8]">
                            Sem partida
                          </span>
                        ) : pagosJogo === 0 &&
                          pendenciasJogo === 0 &&
                          alertasAdm === 0 ? (
                          <span className="text-[#5a6270] dark:text-[#94a3b8]">
                            —
                          </span>
                        ) : (
                          <>
                            {pagosJogo > 0 && <span>{pagosJogo} ok</span>}
                            {pagosJogo > 0 &&
                              (pendenciasJogo > 0 || alertasAdm > 0) && (
                                <span className="text-[#94a3b8] dark:text-[#475569]">
                                  ·
                                </span>
                              )}
                            {(pendenciasJogo > 0 || alertasAdm > 0) && (
                              <span className="text-amber-600 dark:text-amber-400">
                                {pendenciasJogo + alertasAdm} pend.
                              </span>
                            )}
                          </>
                        )}
                      </p>
                    </button>
                    )}

                    {podeVerCreditos && (
                    <button
                      type="button"
                      onClick={() => setSecaoAtiva("creditos")}
                      className="flex min-w-0 flex-col justify-between rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-2.5 py-2 text-left transition hover:border-emerald-400/60 dark:border-[#1e3a5f] dark:bg-[#081326]"
                    >
                      <p className="truncate text-[10px] font-bold uppercase tracking-wider text-[#5a6270] dark:text-[#94a3b8]">
                        Créditos
                      </p>
                      <p className="mt-1 truncate text-[11px] font-extrabold leading-tight text-emerald-700 sm:text-xs dark:text-emerald-300">
                        {creditosDados
                          ? `${creditosDados.resumo.quantidadeDisponivel} · ${real(creditosDados.resumo.totalDisponivel)}`
                          : "—"}
                      </p>
                    </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setSecaoAtiva("caixa")}
                      className="flex min-w-0 flex-col justify-between rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-2.5 py-2 text-left transition hover:border-[#0066e6]/40 dark:border-[#1e3a5f] dark:bg-[#081326]"
                    >
                      <p className="truncate text-[10px] font-bold uppercase tracking-wider text-[#5a6270] dark:text-[#94a3b8]">
                        Abertura
                      </p>
                      <p className="mt-1 truncate text-[11px] font-extrabold leading-tight text-[#1a1a2e] sm:text-xs dark:text-white">
                        {caixaResumo ? real(caixaResumo.saldoInicial) : "—"}
                      </p>
                    </button>
                  </div>
                </div>
              );
            })()}
          </section>
          )}

          {(() => {
            const cardsVisiveis = [
              podeVerCaixa && "caixa",
              podeVerJogo && "jogo",
              podeVerCreditos && "creditos",
              podeVerMensalidades && "mensalidades",
              podeVerHistorico && "historico",
            ].filter(Boolean) as string[];
            const ultimoCard =
              cardsVisiveis.length % 2 === 1
                ? cardsVisiveis[cardsVisiveis.length - 1]
                : null;

            return (
          <section className="grid grid-cols-2 gap-3">
          {podeVerCaixa && (
          <button
            type="button"
            onClick={() => setSecaoAtiva("caixa")}
            className={`group relative flex flex-col justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 text-left transition hover:border-[#cbd5e1] active:scale-[0.98] ${
              ultimoCard === "caixa" ? "col-span-2" : ""
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="icon-futuristic-blue flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#0066e6] dark:text-[#38bdf8]">
                <Wallet
                  size={ICON_SIZE.md}
                  strokeWidth={ICON_STROKE}
                  className="icon-futuristic-svg"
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
          )}

          {podeVerJogo && (
          <button
            type="button"
            onClick={() => setSecaoAtiva("jogo")}
            className={`group relative flex flex-col justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 text-left transition hover:border-[#cbd5e1] active:scale-[0.98] ${
              ultimoCard === "jogo" ? "col-span-2" : ""
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="icon-futuristic-blue flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#0066e6] dark:text-[#38bdf8]">
                <CreditCard
                  size={ICON_SIZE.md}
                  strokeWidth={ICON_STROKE}
                  className="icon-futuristic-svg"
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
          )}

          {podeVerCreditos && (
          <button
            type="button"
            onClick={() => setSecaoAtiva("creditos")}
            className={`group relative flex flex-col justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 text-left transition hover:border-[#cbd5e1] active:scale-[0.98] ${
              ultimoCard === "creditos" ? "col-span-2" : ""
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="icon-futuristic-emerald flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-emerald-700 dark:text-emerald-400">
                <CloudRain
                  size={ICON_SIZE.md}
                  strokeWidth={ICON_STROKE}
                  className="icon-futuristic-svg"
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
          )}

          {podeVerMensalidades && (
          <button
            type="button"
            onClick={() => setSecaoAtiva("mensalidades")}
            className={`group relative flex flex-col justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 text-left transition hover:border-[#cbd5e1] active:scale-[0.98] ${
              ultimoCard === "mensalidades" ? "col-span-2" : ""
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="icon-futuristic-emerald flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-emerald-700 dark:text-emerald-400">
                <Users
                  size={ICON_SIZE.md}
                  strokeWidth={ICON_STROKE}
                  className="icon-futuristic-svg"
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
          )}

          {podeVerHistorico && (
          <button
            type="button"
            onClick={() => abrirHistoricoRodada()}
            className={
              ultimoCard === "historico"
                ? "group relative col-span-2 flex items-center justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 text-left transition hover:border-[#cbd5e1] active:scale-[0.98]"
                : "group relative flex flex-col justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 text-left transition hover:border-[#cbd5e1] active:scale-[0.98]"
            }
          >
            {ultimoCard === "historico" ? (
              <>
                <div className="flex min-w-0 items-center gap-3">
                  <span className="icon-futuristic-amber flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-amber-700 dark:text-amber-400">
                    <History
                      size={ICON_SIZE.md}
                      strokeWidth={ICON_STROKE}
                      className="icon-futuristic-svg"
                      aria-hidden="true"
                    />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm leading-snug font-extrabold text-[#1a1a2e]">
                      Histórico de Rodadas
                    </p>
                    <p className="mt-0.5 truncate text-xs leading-snug text-[#5a6270]">
                      {rodadasAnteriores.length > 0
                        ? `${rodadasAnteriores.length} rodada(s) nos últimos 90 dias`
                        : "Resumo em linhas dos últimos 90 dias"}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 text-xs font-bold text-[#475569] transition group-hover:translate-x-0.5 group-hover:text-[#0066e6]">
                  →
                </span>
              </>
            ) : (
              <>
                <div className="flex items-start justify-between gap-2">
                  <span className="icon-futuristic-amber flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-amber-700 dark:text-amber-400">
                    <History
                      size={ICON_SIZE.md}
                      strokeWidth={ICON_STROKE}
                      className="icon-futuristic-svg"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="text-xs font-bold text-[#475569] transition group-hover:translate-x-0.5 group-hover:text-[#0066e6]">
                    →
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="text-sm leading-snug font-extrabold text-[#1a1a2e]">
                    Histórico de Rodadas
                  </p>
                  <p className="mt-0.5 text-xs leading-snug text-[#5a6270]">
                    {rodadasAnteriores.length > 0
                      ? `${rodadasAnteriores.length} rodada(s) nos últimos 90 dias`
                      : "Resumo em linhas dos últimos 90 dias"}
                  </p>
                </div>
              </>
            )}
          </button>
          )}
        </section>
            );
          })()}
        </div>
      ) : secaoAtiva === "historico" ? (
        carregando || carregandoHistorico ? (
          <AppLoader mensagem="Carregando histórico financeiro..." />
        ) : rodadasAnteriores.length === 0 ? (
          <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-sm text-[#5a6270] dark:border-[#1e3a5f] dark:bg-[#0d1c36] dark:text-[#94a3b8]">
            Nenhuma rodada anterior encontrada nos últimos 90 dias.
          </div>
        ) : (
          <div className="space-y-4">
            <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 dark:border-[#1e3a5f] dark:bg-[#0d1c36]">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <label
                    htmlFor="financeiro-seletor-historico"
                    className="block text-xs font-bold uppercase tracking-wider text-[#5a6270] dark:text-[#94a3b8]"
                  >
                    Histórico financeiro (últimos 90 dias)
                  </label>
                  <p className="mt-0.5 text-xs text-[#5a6270] dark:text-[#94a3b8]">
                    Visualização em linhas sem exposição de comprovantes ou códigos E2E.
                  </p>
                </div>
                <select
                  id="financeiro-seletor-historico"
                  value={historicoRodadaId}
                  onChange={(e) => void carregarHistoricoRodada(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#eef2f8] px-3 py-2 text-sm font-semibold text-[#0f172a] outline-none focus:border-[#0066e6] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#f0f4f9] sm:w-auto sm:min-w-[16rem]"
                >
                  {rodadasAnteriores.map((r) => (
                    <option key={r.id} value={r.id}>
                      {formatarDataHoraFuso(r.data_hora, fuso)} ·{" "}
                      {formatarStatusRodada(r.status)}
                    </option>
                  ))}
                </select>
              </div>
            </section>

            {dadosHistorico && (
              <>
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-2xl border border-[#e2e8f0] bg-white p-3.5 dark:border-[#1e3a5f] dark:bg-[#0d1c36]">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#5a6270] dark:text-[#94a3b8]">
                      Pix
                    </p>
                    <p className="mt-1 text-base font-extrabold text-[#0066e6] dark:text-[#38bdf8] sm:text-lg">
                      {real(dadosHistorico.resumo.totalPixArrecadado)}
                    </p>
                    <p className="text-[11px] text-[#5a6270] dark:text-[#94a3b8]">
                      {dadosHistorico.resumo.quantidadePagosPix} pago(s)
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#e2e8f0] bg-white p-3.5 dark:border-[#1e3a5f] dark:bg-[#0d1c36]">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#5a6270] dark:text-[#94a3b8]">
                      No local
                    </p>
                    <p className="mt-1 text-base font-extrabold text-[#021849] dark:text-white sm:text-lg">
                      {real(dadosHistorico.resumo.totalLocalPrevisto)}
                    </p>
                    <p className="text-[11px] text-[#5a6270] dark:text-[#94a3b8]">
                      {dadosHistorico.resumo.quantidadeLocal} titular(es)
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#e2e8f0] bg-white p-3.5 dark:border-[#1e3a5f] dark:bg-[#0d1c36]">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#5a6270] dark:text-[#94a3b8]">
                      Estornados
                    </p>
                    <p className="mt-1 text-base font-extrabold text-amber-600 dark:text-amber-400 sm:text-lg">
                      {real(dadosHistorico.resumo.totalEstornado)}
                    </p>
                    <p className="text-[11px] text-[#5a6270] dark:text-[#94a3b8]">
                      {dadosHistorico.pagamentos.filter((p) => p.estornado).length}{" "}
                      registro(s)
                    </p>
                  </div>
                </div>

                <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 dark:border-[#1e3a5f] dark:bg-[#0d1c36] sm:p-5">
                  {(() => {
                    const linhasFiltradas = dadosHistorico.pagamentos.filter(
                      (p) => {
                        if (filtroHistorico === "pagos") {
                          return !p.estornado && !p.contestado;
                        }
                        if (filtroHistorico === "estornados") {
                          return p.estornado || p.contestado;
                        }
                        return true;
                      },
                    );
                    return (
                      <>
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <h2 className="text-sm font-bold uppercase tracking-wider text-[#1a1a2e] dark:text-white">
                            Registros da rodada ({linhasFiltradas.length})
                          </h2>
                          <div className="inline-flex rounded-xl border border-[#cbd5e1] bg-[#eef2f8] p-0.5 dark:border-[#1e3a5f] dark:bg-[#081326]">
                            {(
                              [
                                { id: "todos", label: "Todos" },
                                { id: "pagos", label: "Pagos" },
                                { id: "estornados", label: "Estornados" },
                              ] as const
                            ).map((tab) => (
                              <button
                                key={tab.id}
                                type="button"
                                onClick={() => setFiltroHistorico(tab.id)}
                                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                                  filtroHistorico === tab.id
                                    ? "bg-[#0066e6] text-white shadow-xs"
                                    : "text-[#3f4a5c] hover:text-[#0f172a] dark:text-[#94a3b8] dark:hover:text-white"
                                }`}
                              >
                                {tab.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {linhasFiltradas.length === 0 ? (
                          <p className="rounded-xl bg-[#eef2f8] p-4 text-center text-xs text-[#3f4a5c] dark:bg-[#081326] dark:text-[#94a3b8]">
                            Nenhum registro encontrado para este filtro.
                          </p>
                        ) : (
                          <ul className="divide-y divide-[#e2e8f0] dark:divide-[#1e3a5f]">
                            {linhasFiltradas.map((p) => {
                              const formaTexto =
                                p.origem === "mercadopago"
                                  ? "Mercado Pago"
                                  : p.pix_conjunto_lote_id
                                    ? "Pix conjunto"
                                    : "Pix manual";
                              const statusTexto = p.estornado
                                ? p.credito_gerado
                                  ? "Estornado · Crédito"
                                  : "Estornado"
                                : p.contestado
                                  ? "Contestado"
                                  : "Pago";
                              const statusBadge = p.estornado
                                ? "border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
                                : p.contestado
                                  ? "border-rose-300 bg-rose-100 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                                  : "border-emerald-300 bg-emerald-100 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300";

                              return (
                                <li
                                  key={p.id}
                                  className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-bold text-[#0f172a] dark:text-white">
                                      {p.apelido}
                                    </p>
                                    <p className="truncate text-xs text-[#3f4a5c] dark:text-[#94a3b8]">
                                      {formaTexto} ·{" "}
                                      {formatarDataHoraCurtaFuso(
                                        p.estornado && p.credito_criado_em
                                          ? p.credito_criado_em
                                          : p.data_hora_pix,
                                        fuso,
                                      )}
                                    </p>
                                  </div>
                                  <div className="shrink-0 text-right">
                                    <p className="text-sm font-extrabold text-[#0f172a] dark:text-white">
                                      {real(p.valor)}
                                    </p>
                                    <span
                                      className={`mt-0.5 inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusBadge}`}
                                    >
                                      {statusTexto}
                                    </span>
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        )}

                        <p className="mt-3 text-[11px] text-[#3f4a5c] dark:text-[#94a3b8]">
                          Dados sensíveis (imagem do comprovante, código E2E e nome de terceiros) não são exibidos no histórico.
                        </p>
                      </>
                    );
                  })()}
                </section>
              </>
            )}
          </div>
        )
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
          (() => {
            const termo = buscaCreditos.trim().toLowerCase();
            const creditosPorStatus = creditosDados.creditos.filter((c) =>
              filtroCreditos === "todos" ? true : c.status === filtroCreditos,
            );
            const creditosFiltrados = termo
              ? creditosPorStatus.filter(
                  (c) =>
                    c.apelido.toLowerCase().includes(termo) ||
                    c.nome.toLowerCase().includes(termo) ||
                    c.motivo.toLowerCase().includes(termo),
                )
              : creditosPorStatus;

            const tituloLista =
              filtroCreditos === "disponivel"
                ? `Créditos disponíveis (${creditosFiltrados.length})`
                : filtroCreditos === "utilizado"
                  ? `Créditos utilizados (${creditosFiltrados.length})`
                  : `Histórico de créditos (${creditosFiltrados.length})`;

            return (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setFiltroCreditos("disponivel")}
                    className={`rounded-2xl border p-4 text-left transition ${
                      filtroCreditos === "disponivel"
                        ? "border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/30 dark:border-emerald-400 dark:bg-emerald-950/40 dark:ring-emerald-400/30"
                        : "border-emerald-300 bg-white hover:bg-emerald-50/40 dark:border-emerald-500/50 dark:bg-[#0d1c36] dark:hover:bg-emerald-950/20"
                    }`}
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                      Disponíveis ({creditosDados.resumo.quantidadeDisponivel})
                    </p>
                    <p className="mt-1 text-xl font-extrabold text-emerald-700 dark:text-emerald-300">
                      {real(creditosDados.resumo.totalDisponivel)}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFiltroCreditos("utilizado")}
                    className={`rounded-2xl border p-4 text-left transition ${
                      filtroCreditos === "utilizado"
                        ? "border-[#0066e6] bg-[#e8f4ff]/70 ring-2 ring-[#0066e6]/30 dark:border-sky-400 dark:bg-sky-950/40 dark:ring-sky-400/30"
                        : "border-[#93c5fd] bg-white hover:bg-[#e8f4ff]/40 dark:border-sky-500/50 dark:bg-[#0d1c36] dark:hover:bg-sky-950/20"
                    }`}
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#0066e6] dark:text-sky-300">
                      Já utilizados ({creditosDados.resumo.quantidadeUtilizado})
                    </p>
                    <p className="mt-1 text-xl font-extrabold text-[#0066e6] dark:text-sky-300">
                      {real(creditosDados.resumo.totalUtilizado)}
                    </p>
                  </button>
                </div>

                <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 dark:border-[#1e3a5f] dark:bg-[#0d1c36] sm:p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold uppercase tracking-wider text-[#1a1a2e] dark:text-white">
                      {tituloLista}
                    </h2>
                    <div className="inline-flex rounded-xl border border-[#e2e8f0] bg-[#f4f7fc] p-0.5 dark:border-[#1e3a5f] dark:bg-[#081326]">
                      {(
                        [
                          { id: "disponivel", label: "Disponíveis" },
                          { id: "utilizado", label: "Utilizados" },
                          { id: "todos", label: "Todos" },
                        ] as const
                      ).map((abaFiltro) => {
                        const ativo = filtroCreditos === abaFiltro.id;
                        return (
                          <button
                            key={abaFiltro.id}
                            type="button"
                            onClick={() => setFiltroCreditos(abaFiltro.id)}
                            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                              ativo
                                ? "bg-[#0066e6] text-white shadow-sm"
                                : "text-[#5a6270] hover:text-[#1a1a2e] dark:text-[#94a3b8] dark:hover:text-white"
                            }`}
                          >
                            {abaFiltro.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {creditosDados.creditos.length > 3 && (
                    <div className="mb-3">
                      <input
                        type="search"
                        value={buscaCreditos}
                        onChange={(e) => setBuscaCreditos(e.target.value)}
                        placeholder="Buscar por jogador ou motivo..."
                        aria-label="Buscar créditos por jogador ou motivo"
                        className="w-full rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-xs text-[#1a1a2e] placeholder:text-[#94a3b8] focus:border-[#0066e6] focus:outline-none dark:border-[#1e3a5f] dark:bg-[#081326] dark:text-white dark:placeholder:text-[#64748b]"
                      />
                    </div>
                  )}

                  {creditosFiltrados.length === 0 ? (
                    <p className="rounded-xl bg-[#f4f7fc] p-4 text-center text-sm text-[#5a6270] dark:bg-[#081326] dark:text-[#94a3b8]">
                      {termo
                        ? "Nenhum crédito encontrado para esta busca."
                        : filtroCreditos === "disponivel"
                          ? "Nenhum crédito disponível no momento."
                          : filtroCreditos === "utilizado"
                            ? "Nenhum crédito utilizado até o momento."
                            : "Nenhum crédito gerado até o momento."}
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#f1f5f9] dark:divide-[#1e3a5f]">
                      {creditosFiltrados.map((c) => (
                        <li
                          key={c.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm first:pt-0 last:pb-0"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-[#1a1a2e] dark:text-white">
                              {c.apelido}{" "}
                              <span className="text-xs font-normal text-[#5a6270] dark:text-[#94a3b8]">
                                ({c.nome})
                              </span>
                            </p>
                            <p className="text-xs text-[#5a6270] dark:text-[#94a3b8]">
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
                            <span className="font-extrabold text-[#1a1a2e] dark:text-white">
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
            );
          })()
        )
      ) : carregando ? (
        <AppLoader mensagem="Carregando pagamentos do jogo..." />
      ) : !dados ? (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-sm text-[#5a6270]">
          Nenhum jogo encontrado.
        </div>
      ) : (
        <>
          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 dark:border-[#1e3a5f] dark:bg-[#0d1c36]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-[#0066e6] dark:text-[#38bdf8]">
                  Rodada atual
                </p>
                <p className="mt-0.5 text-sm font-extrabold text-[#0f172a] dark:text-white">
                  {formatarDataHoraFuso(dados.jogo.data_hora, fuso)}
                </p>
              </div>
              {rodadasAnteriores.length > 0 && (
                <button
                  type="button"
                  onClick={() => abrirHistoricoRodada(rodadasAnteriores[0]?.id)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#cbd5e1] bg-[#eef2f8] px-3 py-1.5 text-xs font-bold text-[#021849] transition hover:border-[#0066e6] hover:text-[#0066e6] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#f0f4f9] dark:hover:border-[#38bdf8]"
                >
                  Ver histórico →
                </button>
              )}
            </div>
          </section>

          {rodadaAtualSemDados && (
            <div className="space-y-3">
              <section
            id="comprovantes-pix-enviados"
            className="rounded-2xl border border-[#e2e8f0] bg-white p-5"
          >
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
                        abrirHistoricoRodada(dadosUltimaEncerrada.jogo.id)
                      }
                      className="inline-flex min-h-11 items-center rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#0052bd]"
                    >
                      Abrir no histórico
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

          {(() => {
            const paraAprovarCount = dados.pagamentos.filter(
              ehPagamentoParaAprovar,
            ).length;
            const estornadosCount = dados.pagamentos.filter(
              (p) => p.estornado,
            ).length;
            const alternarFiltroCard = (
              alvo: "pix" | "local" | "pendentes" | "estornados",
            ) => {
              const proximo = filtroPagamentos === alvo ? "todos" : alvo;
              setFiltroPagamentos(proximo);
              if (proximo !== "todos") {
                document
                  .getElementById("comprovantes-pix-enviados")
                  ?.scrollIntoView({ behavior: "smooth", block: "start" });
              }
            };
            const pendenciasCardAtivo =
              filtroPagamentos === "pendentes" ||
              filtroPagamentos === "para_aprovar";

            return (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <button
                  type="button"
                  onClick={() => alternarFiltroCard("pix")}
                  className={`rounded-2xl border bg-white p-4 text-left transition dark:bg-[#0d1c36] ${
                    filtroPagamentos === "pix"
                      ? "border-[#0066e6] ring-1 ring-[#0066e6]/40 dark:border-[#38bdf8] dark:ring-[#38bdf8]/40"
                      : "border-[#e2e8f0] hover:border-[#0066e6]/50 dark:border-[#1e3a5f] dark:hover:border-[#38bdf8]/50"
                  }`}
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#5a6270] dark:text-[#94a3b8]">
                    Pix arrecadado
                  </p>
                  <p className="mt-1.5 text-xl font-extrabold text-[#0066e6] dark:text-[#38bdf8]">
                    {real(dados.resumo.totalPixArrecadado)}
                  </p>
                  <p className="mt-0.5 text-xs text-[#5a6270] dark:text-[#94a3b8]">
                    {dados.resumo.quantidadePagosPix} pago(s)
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => alternarFiltroCard("local")}
                  className={`rounded-2xl border bg-white p-4 text-left transition dark:bg-[#0d1c36] ${
                    filtroPagamentos === "local"
                      ? "border-[#0066e6] ring-1 ring-[#0066e6]/40 dark:border-[#38bdf8] dark:ring-[#38bdf8]/40"
                      : "border-[#e2e8f0] hover:border-[#0066e6]/50 dark:border-[#1e3a5f] dark:hover:border-[#38bdf8]/50"
                  }`}
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#5a6270] dark:text-[#94a3b8]">
                    No local
                  </p>
                  <p className="mt-1.5 text-xl font-extrabold text-[#021849] dark:text-white">
                    {real(dados.resumo.totalLocalPrevisto)}
                  </p>
                  <p className="mt-0.5 text-xs text-[#5a6270] dark:text-[#94a3b8]">
                    {dados.resumo.quantidadeLocal} titular(es)
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => alternarFiltroCard("pendentes")}
                  className={`rounded-2xl border bg-white p-4 text-left transition dark:bg-[#0d1c36] ${
                    pendenciasCardAtivo
                      ? "border-amber-500 ring-1 ring-amber-500/40 dark:border-amber-400"
                      : paraAprovarCount > 0
                        ? "border-emerald-300 hover:border-emerald-500 dark:border-emerald-500/40 dark:hover:border-emerald-400"
                        : "border-[#e2e8f0] hover:border-amber-400/60 dark:border-[#1e3a5f] dark:hover:border-amber-400/60"
                  }`}
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#5a6270] dark:text-[#94a3b8]">
                    Pendentes / Contest.
                  </p>
                  <p className="mt-1.5 text-xl font-extrabold text-amber-600 dark:text-amber-400">
                    {dados.resumo.quantidadePendentes} /{" "}
                    {dados.resumo.quantidadeContestados}
                  </p>
                  <p className="mt-0.5 text-xs text-[#5a6270] dark:text-[#94a3b8]">
                    titulares
                  </p>
                  {paraAprovarCount > 0 && (
                    <p className="mt-1 inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      {filtroPagamentos === "para_aprovar"
                        ? `Filtrando ${paraAprovarCount}`
                        : `${paraAprovarCount} para aprovar ↓`}
                    </p>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => alternarFiltroCard("estornados")}
                  className={`rounded-2xl border bg-white p-4 text-left transition dark:bg-[#0d1c36] ${
                    filtroPagamentos === "estornados"
                      ? "border-amber-500 ring-1 ring-amber-500/40 dark:border-amber-400"
                      : "border-[#e2e8f0] hover:border-[#0066e6]/50 dark:border-[#1e3a5f] dark:hover:border-[#38bdf8]/50"
                  }`}
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#5a6270] dark:text-[#94a3b8]">
                    Estornados
                  </p>
                  <p className="mt-1.5 text-xl font-extrabold text-[#1a1a2e] dark:text-white">
                    {real(dados.resumo.totalEstornado)}
                  </p>
                  <p className="mt-0.5 text-xs text-[#5a6270] dark:text-[#94a3b8]">
                    {estornadosCount > 0
                      ? `${estornadosCount} estorno(s)`
                      : "histórico"}
                  </p>
                </button>
              </div>
            );
          })()}

          <section
            id="comprovantes-pix-enviados"
            className="rounded-2xl border border-[#e2e8f0] bg-white p-5 dark:border-[#1e3a5f] dark:bg-[#0d1c36]"
          >
            {(() => {
              const titularesLista = dados.titulares ?? [];
              const paraAprovar = dados.pagamentos.filter(
                ehPagamentoParaAprovar,
              );
              const pixValidos = dados.pagamentos.filter(
                (p) => !p.contestado && !p.estornado,
              );
              const estornadosLista = dados.pagamentos.filter(
                (p) => p.estornado,
              );
              const contestadosLista = dados.pagamentos.filter(
                (p) => p.contestado && !p.estornado,
              );
              const desistentesComPix = dados.pagamentos.filter(
                (p) =>
                  p.situacao_inscricao &&
                  p.situacao_inscricao !== "ativa",
              );
              const titularesNoLocal = titularesLista.filter(
                (t) => t.status_pagamento === "local",
              );
              const titularesPendentes = titularesLista.filter(
                (t) =>
                  t.status_pagamento === "pendente" ||
                  t.status_pagamento === "contestado",
              );
              const titularesPagosCredito = titularesLista.filter(
                (t) =>
                  t.status_pagamento === "pago" &&
                  t.usou_credito &&
                  !t.tem_pix_ativo,
              );

              const listaFiltrada =
                filtroPagamentos === "pix"
                  ? pixValidos
                  : filtroPagamentos === "estornados"
                    ? estornadosLista
                    : filtroPagamentos === "para_aprovar"
                      ? paraAprovar
                      : filtroPagamentos === "pendentes"
                        ? [
                            ...paraAprovar,
                            ...contestadosLista.filter(
                              (c) => !paraAprovar.some((p) => p.id === c.id),
                            ),
                          ]
                        : filtroPagamentos === "desistentes"
                          ? desistentesComPix
                          : filtroPagamentos === "local"
                            ? []
                            : dados.pagamentos;

              const tituloSecao =
                filtroPagamentos === "pix"
                  ? `Pix arrecadado (${pixValidos.length})`
                  : filtroPagamentos === "local"
                    ? `Pagamento no local (${titularesNoLocal.length})`
                    : filtroPagamentos === "pendentes"
                      ? `Pendentes e contestados (${titularesPendentes.length})`
                      : filtroPagamentos === "para_aprovar"
                        ? `Para aprovar (${paraAprovar.length})`
                        : filtroPagamentos === "estornados"
                          ? `Estornados (${estornadosLista.length})`
                          : filtroPagamentos === "desistentes"
                            ? `Desistiram / saíram (${desistentesComPix.length})`
                            : `Comprovantes Pix enviados (${dados.pagamentos.length})`;

              const temFiltroAtivo = filtroPagamentos !== "todos";

              return (
                <>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold uppercase tracking-wider text-[#1a1a2e] dark:text-white">
                      {tituloSecao}
                    </h2>
                    <span className="rounded-full bg-[#f4f7fc] px-2.5 py-1 text-xs font-semibold text-[#5a6270] dark:bg-[#081326] dark:text-[#94a3b8]">
                      Jogo: {formatarDataHoraFuso(dados.jogo.data_hora, fuso)}
                    </span>
                  </div>

                  {(temFiltroAtivo ||
                    paraAprovar.length > 0 ||
                    desistentesComPix.length > 0) && (
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setFiltroPagamentos("todos")}
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                          filtroPagamentos === "todos"
                            ? "bg-[#0066e6] text-white"
                            : "bg-[#f4f7fc] text-[#5a6270] hover:bg-[#e2e8f0] dark:bg-[#081326] dark:text-[#94a3b8] dark:hover:text-white"
                        }`}
                      >
                        Todos ({dados.pagamentos.length})
                      </button>
                      {paraAprovar.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setFiltroPagamentos(
                              filtroPagamentos === "para_aprovar"
                                ? "todos"
                                : "para_aprovar",
                            )
                          }
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                            filtroPagamentos === "para_aprovar"
                              ? "bg-emerald-600 text-white"
                              : "bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950/70"
                          }`}
                        >
                          Para aprovar ({paraAprovar.length})
                        </button>
                      )}
                      {desistentesComPix.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setFiltroPagamentos(
                              filtroPagamentos === "desistentes"
                                ? "todos"
                                : "desistentes",
                            )
                          }
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                            filtroPagamentos === "desistentes"
                              ? "bg-amber-600 text-white"
                              : "bg-amber-50 text-amber-900 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-300 dark:hover:bg-amber-950/70"
                          }`}
                        >
                          Desistiram / saíram ({desistentesComPix.length})
                        </button>
                      )}
                    </div>
                  )}

                  {filtroPagamentos === "local" && (
                    titularesNoLocal.length === 0 ? (
                      <p className="rounded-xl bg-[#f4f7fc] p-4 text-center text-sm text-[#5a6270] dark:bg-[#081326] dark:text-[#94a3b8]">
                        Nenhum titular com pagamento no local neste jogo.
                      </p>
                    ) : (
                      <ul className="divide-y divide-[#f1f5f9] dark:divide-[#1e3a5f]/60">
                        {titularesNoLocal.map((t) => (
                          <li
                            key={t.inscricao_id}
                            className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                          >
                            <div>
                              <p className="text-sm font-bold text-[#1a1a2e] dark:text-white">
                                {t.apelido}
                              </p>
                              <p className="text-xs text-[#5a6270] dark:text-[#94a3b8]">
                                Pagamento no local
                              </p>
                            </div>
                            <span className="text-sm font-extrabold text-[#021849] dark:text-[#38bdf8]">
                              {real(dados.jogo.valor)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )
                  )}

                  {filtroPagamentos === "pendentes" && (
                    <div className="space-y-4">
                      {titularesPendentes.length === 0 &&
                      listaFiltrada.length === 0 ? (
                        <p className="rounded-xl bg-[#f4f7fc] p-4 text-center text-sm text-[#5a6270] dark:bg-[#081326] dark:text-[#94a3b8]">
                          Nenhum titular pendente ou contestado neste jogo.
                        </p>
                      ) : (
                        <>
                          {titularesPendentes.length > 0 && (
                            <ul className="divide-y divide-[#f1f5f9] dark:divide-[#1e3a5f]/60">
                              {titularesPendentes.map((t) => (
                                <li
                                  key={t.inscricao_id}
                                  className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                                >
                                  <div>
                                    <p className="text-sm font-bold text-[#1a1a2e] dark:text-white">
                                      {t.apelido}
                                    </p>
                                    <p className="text-xs text-[#5a6270] dark:text-[#94a3b8]">
                                      {t.status_pagamento === "contestado"
                                        ? "Pagamento contestado"
                                        : `Aguardando pagamento (${t.forma_pagamento === "local" ? "no local" : "Pix"})`}
                                    </p>
                                  </div>
                                  <span
                                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                      t.status_pagamento === "contestado"
                                        ? "bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300"
                                        : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                    }`}
                                  >
                                    {t.status_pagamento === "contestado"
                                      ? "Contestado"
                                      : "Pendente"}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                          {listaFiltrada.length > 0 && (
                            <div className="border-t border-[#e2e8f0] pt-3 dark:border-[#1e3a5f]">
                              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#5a6270] dark:text-[#94a3b8]">
                                Comprovantes para conferir / contestados ({listaFiltrada.length})
                              </p>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {filtroPagamentos === "pix" &&
                    titularesPagosCredito.length > 0 && (
                      <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-500/30 dark:bg-emerald-950/30">
                        <p className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                          Quitados com crédito ({titularesPagosCredito.length})
                        </p>
                        <p className="mt-1 text-xs text-emerald-900 dark:text-emerald-200">
                          {titularesPagosCredito.map((t) => t.apelido).join(", ")}
                        </p>
                      </div>
                    )}

                  {filtroPagamentos !== "local" &&
                    (listaFiltrada.length === 0 &&
                    filtroPagamentos !== "pendentes" ? (
                      <p className="rounded-xl bg-[#f4f7fc] p-4 text-center text-sm text-[#5a6270] dark:bg-[#081326] dark:text-[#94a3b8]">
                        {filtroPagamentos === "estornados"
                          ? "Nenhum pagamento estornado neste jogo."
                          : filtroPagamentos === "pix" &&
                              titularesPagosCredito.length > 0
                            ? "Nenhum comprovante Pix avulso além dos créditos acima."
                            : "Nenhum comprovante Pix encontrado para este filtro."}
                      </p>
                    ) : listaFiltrada.length > 0 ? (
                      <ul className="divide-y divide-[#f1f5f9] dark:divide-[#1e3a5f]/60">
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
                    ) : null)}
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
