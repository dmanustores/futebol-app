"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, CheckCheck, Repeat, Trash2 } from "lucide-react";
import { deveExibirPrazoPixNaLista } from "@/src/domain/cronograma";
import { formatarDataHoraFuso, formatarHoraFuso } from "@/src/domain/tempo";
import {
  gerarUrlGoogleMaps,
  type LocalSalvoGrupo,
} from "@/src/schemas/grupos";
import { AppLoader } from "@/src/components/AppLoader";
import { ConfirmDialog } from "@/src/components/ConfirmDialog";
import { useGrupos } from "@/src/components/GruposProvider";
import { useSelecaoGrupoSincronizada } from "@/src/components/GrupoSeletorTopo";
import { MapaLinksIcones } from "@/src/components/MapaLinksIcones";
import { PageContainer } from "@/src/components/PageContainer";
import { PlanoAvisoBanner } from "@/src/components/PlanoAvisoBanner";
import {
  IconeStatusPagamento,
  StatusPagamentoBadge,
} from "@/src/components/StatusPagamentoBadge";
import { Toast } from "@/src/components/Toast";
import {
  ICON_SIZE,
  ICON_STROKE,
  SURFACE_TOKENS,
} from "@/src/components/uiTokens";
import { WhatsappIcon } from "@/src/components/WhatsappIcon";

interface GrupoItem {
  id: string;
  nome: string;
}

interface JogoAtualResponse {
  grupo: {
    id: string;
    nome: string;
    fuso: string;
    codigo_convite?: string;
    chave_pix?: string;
    formas_pagamento_aceitas?: Array<"pix" | "dinheiro" | "cartao">;
    mp_pix_ativo?: boolean;
    local_nome?: string;
    local_url?: string;
    local_lat?: number | null;
    local_lng?: number | null;
    local_override_ativo?: boolean;
    local_padrao_nome?: string;
    locais_salvos?: LocalSalvoGrupo[];
    promover_suplente_antes_prazo?: boolean;
    credito_cancelamento_ativo?: boolean;
    convidados_ativo?: boolean;
    convidados_limite_por_membro?: number | null;
  };
  jogo: {
    id: string;
    data_hora: string;
    valor: number;
    status: string;
    abertura_prevista: string;
    prazo_pagamento_padrao: string;
    hora_sorteio_padrao?: string;
    reaberta_manual_pos_prazo?: boolean;
    titulares: number;
    suplentes: number;
    quantidade_times?: number;
    vagas_titulares?: number;
    vagas_suplentes?: number;
    vagas_totais?: number;
    motivo_cancelamento?: string | null;
  } | null;
  membro?: {
    id: string;
    apelido: string;
    posicao: "linha" | "goleiro";
    tipo_cobranca?: "avulso" | "mensalista";
  } | null;
  minhaMensalidade?: {
    tipo_cobranca: "avulso" | "mensalista";
    mensalidade_ativa: boolean;
    ano: number;
    mes: number;
    valor: number | null;
    dia_vencimento: number;
    status: "pendente" | "pago" | "isento";
    vencida: boolean;
    em_aberto_no_prazo: boolean;
  } | null;
  minhaInscricao: {
    id: string;
    tipo: "titular" | "suplente";
    ordem: number;
    posicao: "linha" | "goleiro";
    forma_pagamento: string;
    status_pagamento: string;
    pago_com_credito?: boolean;
  } | null;
  meuCreditoDisponivel?: {
    quantidade: number;
    valorTotal: number;
    proximoValor: number;
    motivo: string;
  } | null;
  permissoes: {
    podeLiberar: boolean;
    podePromover?: boolean;
    podeGerenciarInscritos?: boolean;
    podeAprovarPix?: boolean;
    podeVerSorteio?: boolean;
    podeVerEmergenciaCancelar?: boolean;
    podeCancelarJogo?: boolean;
    podeReabrirJogo?: boolean;
    podeInscrever: boolean;
    podeConfigurarConvidados?: boolean;
    podeVerPixValor?: boolean;
    podeVerStatusPgtoLista?: boolean;
    podeCompartilharWpp?: boolean;
    podeVerHistorico?: boolean;
    podeAlterarLocalJogo?: boolean;
  };
  convidadosInfo?: {
    ativo: boolean;
    limiteTotal?: number | null;
    limitePorMembro: number | null;
    meusConvidadosNoJogo: number;
    podeCancelarConvidado: boolean;
  };
  lista?: {
    titulares: LinhaInscricao[];
    suplentes: LinhaInscricao[];
    naoPagos: LinhaInscricao[];
    desistentes?: LinhaDesistente[];
    permissoes?: {
      podeRemoverAdm?: boolean;
      podeAprovarPix?: boolean;
    };
  };
}

interface LinhaDesistente extends LinhaInscricao {
  situacao?: string;
  saiu_em?: string | null;
  pix_estornado?: boolean;
  credito_gerado?: boolean;
  credito_status?: "disponivel" | "utilizado" | null;
}

interface LinhaInscricao {
  id: string;
  ordem: number;
  tipo: "titular" | "suplente";
  posicao: "linha" | "goleiro";
  forma_pagamento: "pix" | "dinheiro" | "cartao" | "mensalidade" | null;
  status_pagamento:
    | "pendente"
    | "pago"
    | "local"
    | "contestado"
    | "mensalista"
    | null;
  prazo_pagamento?: string | null;
  com_advertencia?: boolean;
  eh_convidado?: boolean;
  convidado_por_membro_id?: string | null;
  convidado_por_apelido?: string | null;
  pago_com_credito?: boolean;
  apelido: string;
  nome: string;
}

const BADGE_PAGAMENTO: Record<
  Exclude<LinhaInscricao["status_pagamento"], null>,
  { texto: string; classe: string }
> = {
  pago: {
    texto: "Pago",
    classe: "bg-emerald-100 text-emerald-800",
  },
  local: {
    texto: "No local",
    classe: "bg-blue-100 text-blue-800",
  },
  pendente: {
    texto: "Pendente",
    classe: "bg-amber-100 text-amber-800",
  },
  contestado: {
    texto: "Contestado",
    classe: "bg-red-100 text-red-700",
  },
  mensalista: {
    texto: "Mensalista",
    classe: "bg-emerald-100 text-emerald-800",
  },
};

const STATUS_JOGO_LABEL: Record<string, { texto: string; classe: string }> = {
  agendado: { texto: "Aguardando abertura", classe: "bg-zinc-100 text-zinc-700" },
  aberto: { texto: "Lista aberta", classe: "bg-emerald-100 text-emerald-800" },
  fechado: { texto: "Lista fechada", classe: "bg-amber-100 text-amber-800" },
  sorteado: { texto: "Times sorteados", classe: "bg-blue-100 text-blue-800" },
  encerrado: { texto: "Encerrado", classe: "bg-zinc-200 text-zinc-600" },
  cancelado: { texto: "Partida cancelada", classe: "bg-red-100 text-red-800" },
};

export function ListaJogoClient() {
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");

  const { grupos: gruposCtx, recarregarGrupos } = useGrupos();
  const grupos = gruposCtx as GrupoItem[];
  const [grupoId] = useSelecaoGrupoSincronizada(grupos, grupoIdQuery);
  const ultimoGrupoRecarregadoRef = useRef<string | null>(null);
  const [dadosJogo, setDadosJogo] = useState<JogoAtualResponse | null>(null);
  const [titulares, setTitulares] = useState<LinhaInscricao[]>([]);
  const [suplentes, setSuplentes] = useState<LinhaInscricao[]>([]);
  const [naoPagos, setNaoPagos] = useState<LinhaInscricao[]>([]);
  const [desistentes, setDesistentes] = useState<LinhaDesistente[]>([]);
  const [mostrarTodasDesistencias, setMostrarTodasDesistencias] = useState(false);
  const [podeRemoverAdm, setPodeRemoverAdm] = useState(false);
  const [carregando, setCarregando] = useState(() => gruposCtx.length > 0);
  const [liberando, setLiberando] = useState(false);
  const [processandoPresenca, setProcessandoPresenca] = useState(false);
  const [confirmacaoPendente, setConfirmacaoPendente] = useState<
    | { tipo: "cancelar_minha" }
    | { tipo: "remover_adm"; item: LinhaInscricao }
    | { tipo: "aprovar_pix"; item: LinhaInscricao }
    | { tipo: "promover_suplente"; item: LinhaInscricao }
    | { tipo: "promover_todos_suplentes"; quantidade: number; totalFila: number }
    | { tipo: "fechar_lista" }
    | { tipo: "reabrir_lista" }
    | { tipo: "cancelar_jogo" }
    | { tipo: "reabrir_jogo" }
    | { tipo: "zerar_sorteio"; mensagem: string }
    | null
  >(null);
  const [cancelandoJogo, setCancelandoJogo] = useState(false);
  const [formaPagamentoRapida, setFormaPagamentoRapida] = useState<
    "pix" | "dinheiro" | "cartao"
  >("pix");
  const [removendoId, setRemovendoId] = useState<string | null>(null);
  const [modoEstornoRemocaoAdm, setModoEstornoRemocaoAdm] = useState<
    "credito" | "sem_credito" | null
  >(null);
  const [mostrarFormConvidado, setMostrarFormConvidado] = useState(false);
  const [convidadoNome, setConvidadoNome] = useState("");
  const [convidadoPosicao, setConvidadoPosicao] = useState<"linha" | "goleiro">(
    "linha",
  );
  const [salvandoConvidado, setSalvandoConvidado] = useState(false);
  const [mostrarRegraConvidados, setMostrarRegraConvidados] = useState(false);
  const [modalLocalAberto, setModalLocalAberto] = useState(false);
  const [salvandoLocalJogo, setSalvandoLocalJogo] = useState(false);
  const [localCustomNome, setLocalCustomNome] = useState("");
  const [localCustomUrl, setLocalCustomUrl] = useState("");
  const [regraConvidadosAtivo, setRegraConvidadosAtivo] = useState(true);
  const [regraConvidadosLimiteTotal, setRegraConvidadosLimiteTotal] = useState<
    number | null
  >(5);
  const [regraConvidadosLimite, setRegraConvidadosLimite] = useState<
    number | null
  >(null);
  const [regraPromoverSuplenteAntesPrazo, setRegraPromoverSuplenteAntesPrazo] =
    useState(false);
  const [regraQuantidadeTimes, setRegraQuantidadeTimes] = useState(3);
  const [regraVagasSuplentes, setRegraVagasSuplentes] = useState(5);
  const [salvandoRegraConvidados, setSalvandoRegraConvidados] = useState(false);
  const [mostrarFormInscreverMembro, setMostrarFormInscreverMembro] =
    useState(false);
  const [membrosGrupo, setMembrosGrupo] = useState<
    Array<{
      id: string;
      apelido: string;
      posicao: "linha" | "goleiro";
      usuario: { nome: string };
    }>
  >([]);
  const [carregandoMembros, setCarregandoMembros] = useState(false);
  const [membroSelecionadoId, setMembroSelecionadoId] = useState("");
  const [formaPagamentoAdm, setFormaPagamentoAdm] = useState<
    "pix" | "dinheiro" | "cartao"
  >("pix");
  const [salvandoInscricaoAdm, setSalvandoInscricaoAdm] = useState(false);
  const [trocandoFormaId, setTrocandoFormaId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTipo, setToastTipo] = useState<"sucesso" | "erro">("sucesso");

  const fecharToast = useCallback(() => setToastMsg(null), []);

  const carregarTudo = useCallback(
    async (id: string, signal?: AbortSignal, opcoes?: { silencioso?: boolean }) => {
      try {
        const resJogo = await fetch(
          `/api/grupos/${id}/jogo-atual?incluirLista=1`,
          { signal },
        );
        const jsonJogo = (await resJogo.json()) as JogoAtualResponse & {
          erro?: string;
        };
        if (signal?.aborted) return;
        if (!resJogo.ok) {
          if (!opcoes?.silencioso) {
            setToastTipo("erro");
            setToastMsg(jsonJogo.erro || "Não foi possível carregar o jogo.");
          }
          return;
        }
        setDadosJogo(jsonJogo);

        if (jsonJogo.jogo?.id && jsonJogo.lista) {
          setTitulares(jsonJogo.lista.titulares ?? []);
          setSuplentes(jsonJogo.lista.suplentes ?? []);
          setNaoPagos(jsonJogo.lista.naoPagos ?? []);
          setDesistentes(jsonJogo.lista.desistentes ?? []);
          setPodeRemoverAdm(Boolean(jsonJogo.lista.permissoes?.podeRemoverAdm));
        } else {
          setTitulares([]);
          setSuplentes([]);
          setNaoPagos([]);
          setDesistentes([]);
          setPodeRemoverAdm(false);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (!opcoes?.silencioso) {
          setToastTipo("erro");
          setToastMsg("Erro de conexão.");
        }
      } finally {
        if (!signal?.aborted && !opcoes?.silencioso) {
          setCarregando(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (!grupoIdQuery) return;
    if (gruposCtx.some((g) => g.id === grupoIdQuery)) return;
    if (ultimoGrupoRecarregadoRef.current === grupoIdQuery) return;
    ultimoGrupoRecarregadoRef.current = grupoIdQuery;
    void recarregarGrupos();
  }, [grupoIdQuery, gruposCtx, recarregarGrupos]);

  useEffect(() => {
    if (!grupoId) return;
    const controller = new AbortController();
    (async () => {
      await carregarTudo(grupoId, controller.signal);
    })();
    return () => {
      controller.abort();
    };
  }, [grupoId, carregarTudo]);

  // Atualização silenciosa em segundo plano (somente com aba visível e jogo ativo)
  // + atualização imediata ao voltar para a aba/app (PC ou PWA mobile), sem pesar no servidor
  const statusJogoAtual = dadosJogo?.jogo?.status ?? null;
  const pausarAutoAtualizacao =
    confirmacaoPendente !== null ||
    mostrarFormConvidado ||
    mostrarFormInscreverMembro ||
    mostrarRegraConvidados ||
    processandoPresenca ||
    cancelandoJogo ||
    liberando;

  useEffect(() => {
    if (!grupoId) return;
    if (statusJogoAtual === "encerrado" || statusJogoAtual === "cancelado") {
      return;
    }

    let ultimaAtualizacaoMs = Date.now();
    let controllerAtual: AbortController | null = null;

    const atualizarSilencioso = (forcarPorFoco = false) => {
      if (document.visibilityState !== "visible") return;
      if (pausarAutoAtualizacao) return;
      const agoraMs = Date.now();
      // Evita disparos duplicados quando focus + visibilitychange ocorrem juntos
      if (forcarPorFoco && agoraMs - ultimaAtualizacaoMs < 5_000) return;

      ultimaAtualizacaoMs = agoraMs;
      controllerAtual?.abort();
      controllerAtual = new AbortController();
      void carregarTudo(grupoId, controllerAtual.signal, { silencioso: true });
    };

    const intervalo = window.setInterval(() => {
      atualizarSilencioso(false);
    }, 25_000);

    const aoFocarOuVoltar = () => {
      atualizarSilencioso(true);
    };

    document.addEventListener("visibilitychange", aoFocarOuVoltar);
    window.addEventListener("focus", aoFocarOuVoltar);

    return () => {
      window.clearInterval(intervalo);
      document.removeEventListener("visibilitychange", aoFocarOuVoltar);
      window.removeEventListener("focus", aoFocarOuVoltar);
      controllerAtual?.abort();
    };
  }, [grupoId, statusJogoAtual, pausarAutoAtualizacao, carregarTudo]);

  async function confirmarVouDireto() {
    if (!dadosJogo?.jogo?.id || processandoPresenca) return;
    const formasAceitas = dadosJogo.grupo.formas_pagamento_aceitas?.length
      ? dadosJogo.grupo.formas_pagamento_aceitas
      : (["pix", "dinheiro", "cartao"] as const);
    const formaEnvio = formasAceitas.includes(formaPagamentoRapida)
      ? formaPagamentoRapida
      : formasAceitas[0];
    setProcessandoPresenca(true);
    try {
      const optarAvulso = Boolean(dadosJogo.minhaMensalidade?.vencida);
      const res = await fetch(`/api/jogos/${dadosJogo.jogo.id}/inscricoes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          forma_pagamento: formaEnvio,
          ...(optarAvulso ? { optar_avulso: true } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(data.erro || "Não foi possível confirmar sua vaga.");
        return;
      }
      const insc = data.inscricao;
      const rotulo =
        insc?.tipo === "titular"
          ? `Titular #${insc.ordem}`
          : `Suplente #${insc?.ordem ?? ""}`;
      setToastTipo("sucesso");
      setToastMsg(
        insc?.credito_utilizado
          ? `Presença confirmada (${rotulo})! Crédito abatido automaticamente.`
          : `Presença confirmada! Você entrou como ${rotulo}.`,
      );
      await carregarTudo(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setProcessandoPresenca(false);
    }
  }

  function cancelarNaoVouDireto() {
    if (!dadosJogo?.jogo?.id || processandoPresenca) return;
    setConfirmacaoPendente({ tipo: "cancelar_minha" });
  }

  async function executarCancelarMinha() {
    if (!dadosJogo?.jogo?.id || processandoPresenca) return;
    setProcessandoPresenca(true);
    try {
      const res = await fetch(
        `/api/jogos/${dadosJogo.jogo.id}/inscricoes/minha`,
        { method: "DELETE" },
      );
      const data = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(data.erro || "Não foi possível cancelar sua inscrição.");
        return;
      }
      setConfirmacaoPendente(null);
      setToastTipo("sucesso");
      setToastMsg("Inscrição cancelada. Sua vaga foi liberada.");
      await carregarTudo(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setProcessandoPresenca(false);
    }
  }

  async function liberarLista() {
    if (!dadosJogo?.jogo?.id) return;
    setLiberando(true);
    try {
      const res = await fetch(`/api/jogos/${dadosJogo.jogo.id}/liberar`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(data.erro || "Não foi possível liberar a lista.");
        return;
      }
      setToastTipo("sucesso");
      setToastMsg("Lista liberada!");
      await carregarTudo(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setLiberando(false);
    }
  }

  async function executarCancelarJogo(motivo?: string) {
    if (!dadosJogo?.jogo?.id) return;
    setCancelandoJogo(true);
    try {
      const res = await fetch(
        `/api/jogos/${dadosJogo.jogo.id}/cancelar`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ motivo: motivo?.trim() || "Chuva" }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(data.erro || "Não foi possível cancelar a partida.");
        return;
      }
      setConfirmacaoPendente(null);
      setToastTipo("sucesso");
      const partes: string[] = ["Partida cancelada."];
      if (data.creditosGerados > 0) {
        partes.push(`${data.creditosGerados} crédito(s) gerado(s).`);
      }
      if (data.creditosDevolvidos > 0) {
        partes.push(`${data.creditosDevolvidos} crédito(s) devolvido(s).`);
      }
      if (data.pagamentosEstornados > 0) {
        partes.push(`${data.pagamentosEstornados} estorno(s) registrado(s).`);
      }
      setToastMsg(partes.join(" "));
      await carregarTudo(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setCancelandoJogo(false);
    }
  }

  async function executarReabrirJogo() {
    if (!dadosJogo?.jogo?.id) return;
    setCancelandoJogo(true);
    try {
      const res = await fetch(`/api/jogos/${dadosJogo.jogo.id}/reabrir`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(data.erro || "Não foi possível reabrir a partida.");
        return;
      }
      setConfirmacaoPendente(null);
      setToastTipo("sucesso");
      setToastMsg("Partida reaberta e lista restaurada!");
      await carregarTudo(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setCancelandoJogo(false);
    }
  }

  async function executarAlternarFechamentoLista(acao: "fechar" | "reabrir") {
    if (!jogo) return;
    setCancelandoJogo(true);
    try {
      const res = await fetch(`/api/jogos/${jogo.id}/fechar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(
          data.erro ||
            (acao === "fechar"
              ? "Não foi possível fechar a lista."
              : "Não foi possível reabrir a lista."),
        );
        return;
      }
      setToastTipo("sucesso");
      setToastMsg(
        acao === "fechar"
          ? "Lista fechada manualmente."
          : "Lista reaberta manualmente.",
      );
      await carregarTudo(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setConfirmacaoPendente(null);
      setCancelandoJogo(false);
    }
  }

  async function executarPromoverSuplente(item: LinhaInscricao) {
    setCancelandoJogo(true);
    try {
      const res = await fetch(`/api/inscricoes/${item.id}/promover`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setConfirmacaoPendente(null);
        setToastTipo("erro");
        setToastMsg(data.erro || "Não foi possível promover o suplente.");
        return;
      }
      const novaOrdem = Number(data.inscricao?.ordem ?? titulares.length + 1);
      const novoPrazo =
        (data.inscricao?.prazo_pagamento as string | null | undefined) ??
        item.prazo_pagamento ??
        null;
      const promovido: LinhaInscricao = {
        ...item,
        tipo: "titular",
        ordem: novaOrdem,
        prazo_pagamento: novoPrazo,
      };
      setSuplentes((prev) => prev.filter((s) => s.id !== item.id));
      setTitulares((prev) =>
        [...prev, promovido].sort((a, b) => a.ordem - b.ordem),
      );
      setDadosJogo((prev) =>
        prev?.minhaInscricao?.id === item.id
          ? {
              ...prev,
              minhaInscricao: {
                ...prev.minhaInscricao,
                tipo: "titular",
                ordem: novaOrdem,
              },
            }
          : prev,
      );
      setConfirmacaoPendente(null);
      setToastTipo("sucesso");
      setToastMsg(`${item.apelido} promovido(a) para os titulares!`);
      void carregarTudo(grupoId);
    } catch {
      setConfirmacaoPendente(null);
      setToastTipo("erro");
      setToastMsg("Erro de conexão ao promover suplente.");
    } finally {
      setCancelandoJogo(false);
    }
  }

  async function executarPromoverTodosSuplentes() {
    if (!dadosJogo?.jogo || dadosJogo.grupo.id !== grupoId) return;
    setCancelandoJogo(true);
    try {
      const res = await fetch(
        `/api/jogos/${dadosJogo.jogo.id}/suplentes/promover-todos`,
        {
          method: "POST",
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setConfirmacaoPendente(null);
        setToastTipo("erro");
        setToastMsg(
          data.erro || "Não foi possível promover os suplentes.",
        );
        return;
      }

      const atualizadas = (data.inscricoes ?? []) as Array<{
        id: string;
        ordem: number;
        prazo_pagamento?: string | null;
      }>;
      const mapaAtualizadas = new Map(atualizadas.map((i) => [i.id, i]));
      const promovidosItens: LinhaInscricao[] = [];

      setSuplentes((prev) =>
        prev.filter((s) => {
          const att = mapaAtualizadas.get(s.id);
          if (!att) return true;
          promovidosItens.push({
            ...s,
            tipo: "titular",
            ordem: Number(att.ordem ?? s.ordem),
            prazo_pagamento:
              (att.prazo_pagamento as string | null | undefined) ??
              s.prazo_pagamento ??
              null,
          });
          return false;
        }),
      );

      if (promovidosItens.length > 0) {
        setTitulares((prev) =>
          [...prev, ...promovidosItens].sort((a, b) => a.ordem - b.ordem),
        );
        setDadosJogo((prev) => {
          if (!prev?.minhaInscricao) return prev;
          const minhaAtt = mapaAtualizadas.get(prev.minhaInscricao.id);
          if (!minhaAtt) return prev;
          return {
            ...prev,
            minhaInscricao: {
              ...prev.minhaInscricao,
              tipo: "titular",
              ordem: Number(minhaAtt.ordem ?? prev.minhaInscricao.ordem),
            },
          };
        });
      }

      const total = Number(data.totalPromovidos ?? atualizadas.length);
      setConfirmacaoPendente(null);
      setToastTipo("sucesso");
      setToastMsg(
        total === 1
          ? "1 suplente promovido para os titulares!"
          : `${total} suplentes promovidos para os titulares!`,
      );
      void carregarTudo(grupoId);
    } catch {
      setConfirmacaoPendente(null);
      setToastTipo("erro");
      setToastMsg("Erro de conexão ao promover suplentes.");
    } finally {
      setCancelandoJogo(false);
    }
  }

  async function executarAprovarPix(
    item: LinhaInscricao,
    observacao?: string,
  ) {
    setCancelandoJogo(true);
    try {
      const res = await fetch(`/api/inscricoes/${item.id}/aprovar-pix`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(observacao?.trim() ? { observacao: observacao.trim() } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(data.erro || "Não foi possível aprovar o pagamento.");
        return;
      }
      setTitulares((prev) =>
        prev.map((t) =>
          t.id === item.id
            ? { ...t, forma_pagamento: "pix", status_pagamento: "pago" }
            : t,
        ),
      );
      setSuplentes((prev) =>
        prev.map((s) =>
          s.id === item.id
            ? { ...s, forma_pagamento: "pix", status_pagamento: "pago" }
            : s,
        ),
      );
      setDadosJogo((prev) =>
        prev?.minhaInscricao?.id === item.id
          ? {
              ...prev,
              minhaInscricao: {
                ...prev.minhaInscricao,
                forma_pagamento: "pix",
                status_pagamento: "pago",
              },
            }
          : prev,
      );
      setConfirmacaoPendente(null);
      setToastTipo("sucesso");
      setToastMsg(`Pix aprovado manualmente para ${item.apelido}!`);
      void carregarTudo(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setCancelandoJogo(false);
    }
  }

  function removerInscricaoAdm(item: LinhaInscricao) {
    if (!dadosJogo?.jogo?.id) return;
    setModoEstornoRemocaoAdm(null);
    setConfirmacaoPendente({ tipo: "remover_adm", item });
  }

  async function executarRemoverInscricaoAdm(
    item: LinhaInscricao,
    motivoInformado?: string,
  ) {
    if (!dadosJogo?.jogo?.id) return;
    const precisaEstorno =
      item.status_pagamento === "pago" && !item.pago_com_credito;
    if (precisaEstorno && modoEstornoRemocaoAdm === null) {
      setToastTipo("erro");
      setToastMsg("Escolha se deseja gerar crédito ou apenas estornar.");
      return;
    }
    const motivoFinal =
      (motivoInformado ?? "").trim() || "Remoção da lista pelo ADM";
    setRemovendoId(item.id);
    try {
      const res = await fetch(
        `/api/jogos/${dadosJogo.jogo.id}/inscricoes/${item.id}`,
        {
          method: "DELETE",
          headers: precisaEstorno
            ? { "Content-Type": "application/json" }
            : undefined,
          body: precisaEstorno
            ? JSON.stringify({
                estornarPagamento: true,
                gerarCredito: modoEstornoRemocaoAdm === "credito",
                motivoEstorno: motivoFinal,
              })
            : undefined,
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(data.erro || "Não foi possível remover a inscrição.");
        return;
      }
      setConfirmacaoPendente(null);
      setModoEstornoRemocaoAdm(null);
      setToastTipo("sucesso");
      const sufixoEstorno = data.creditoGerado
        ? " e crédito gerado para o próximo jogo"
        : data.estornado
          ? " e Pix estornado no financeiro"
          : data.creditoDevolvido
            ? " e crédito devolvido"
            : "";
      setToastMsg(
        data.promovidos > 0
          ? `${item.apelido} removido${sufixoEstorno}. Suplente promovido!`
          : `${item.apelido} removido da lista${sufixoEstorno}.`,
      );
      await carregarTudo(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setRemovendoId(null);
    }
  }

  async function adicionarConvidado(e: React.FormEvent) {
    e.preventDefault();
    if (!dadosJogo?.jogo?.id) return;
    const nomeLimpo = convidadoNome.trim();
    if (nomeLimpo.length < 2) {
      setToastTipo("erro");
      setToastMsg("Informe o nome do convidado (mínimo 2 caracteres).");
      return;
    }
    setSalvandoConvidado(true);
    try {
      const res = await fetch(`/api/jogos/${dadosJogo.jogo.id}/convidados`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: nomeLimpo,
          posicao: convidadoPosicao,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(data.erro || "Não foi possível adicionar o convidado.");
        return;
      }
      setConvidadoNome("");
      setConvidadoPosicao("linha");
      setMostrarFormConvidado(false);
      setToastTipo("sucesso");
      setToastMsg(`${nomeLimpo} adicionado na fila de suplentes!`);
      await carregarTudo(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setSalvandoConvidado(false);
    }
  }

  async function abrirFormInscreverMembro() {
    if (!grupoId) return;
    if (mostrarFormInscreverMembro) {
      setMostrarFormInscreverMembro(false);
      return;
    }
    const aceitas = dadosJogo?.grupo.formas_pagamento_aceitas ?? [
      "pix",
      "dinheiro",
      "cartao",
    ];
    if (!aceitas.includes(formaPagamentoAdm)) {
      setFormaPagamentoAdm(aceitas[0] ?? "pix");
    }
    setMostrarFormInscreverMembro(true);
    setCarregandoMembros(true);
    try {
      const res = await fetch(`/api/grupos/${grupoId}/membros`);
      const data = await res.json();
      if (res.ok) {
        setMembrosGrupo(data.membros ?? []);
      } else {
        setToastTipo("erro");
        setToastMsg(data.erro || "Não foi possível carregar os membros.");
      }
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setCarregandoMembros(false);
    }
  }

  async function inscreverMembroPeloAdm(e: React.FormEvent) {
    e.preventDefault();
    if (!dadosJogo?.jogo?.id || !membroSelecionadoId) return;
    setSalvandoInscricaoAdm(true);
    try {
      const res = await fetch(`/api/jogos/${dadosJogo.jogo.id}/inscricoes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          membroId: membroSelecionadoId,
          forma_pagamento: formaPagamentoAdm,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(data.erro || "Não foi possível inscrever o membro.");
        return;
      }
      const membroNome =
        membrosGrupo.find((m) => m.id === membroSelecionadoId)?.apelido ??
        "Membro";
      setMembroSelecionadoId("");
      setMostrarFormInscreverMembro(false);
      setToastTipo("sucesso");
      setToastMsg(
        data.inscricao?.tipo === "suplente"
          ? `${membroNome} inscrito na fila de suplentes!`
          : `${membroNome} inscrito na lista!`,
      );
      await carregarTudo(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setSalvandoInscricaoAdm(false);
    }
  }

  async function alternarFormaPagamentoAdm(
    item: LinhaInscricao,
    novaForma: "pix" | "dinheiro" | "cartao",
  ) {
    setTrocandoFormaId(item.id);
    try {
      const res = await fetch(`/api/inscricoes/${item.id}/forma-pagamento`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ forma_pagamento: novaForma }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(
          data.erro || "Não foi possível alterar a forma de pagamento.",
        );
        return;
      }
      const novoStatus = novaForma === "pix" ? "pendente" : "local";
      setTitulares((prev) =>
        prev.map((t) =>
          t.id === item.id
            ? { ...t, forma_pagamento: novaForma, status_pagamento: novoStatus }
            : t,
        ),
      );
      setSuplentes((prev) =>
        prev.map((s) =>
          s.id === item.id
            ? { ...s, forma_pagamento: novaForma, status_pagamento: novoStatus }
            : s,
        ),
      );
      setDadosJogo((prev) =>
        prev?.minhaInscricao?.id === item.id
          ? {
              ...prev,
              minhaInscricao: {
                ...prev.minhaInscricao,
                forma_pagamento: novaForma,
                status_pagamento: novoStatus,
              },
            }
          : prev,
      );
      setToastTipo("sucesso");
      setToastMsg(
        novaForma === "pix"
          ? `${item.apelido} alterado para Pix (pendente).`
          : `${item.apelido} alterado para pagamento no local.`,
      );
      void carregarTudo(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setTrocandoFormaId(null);
    }
  }

  async function salvarRegraConvidadosRapido(confirmarZerarSorteio = false) {
    if (!grupoId) return;
    setSalvandoRegraConvidados(true);
    try {
      const res = await fetch(`/api/grupos/${grupoId}/config/convidados`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          convidados_ativo: regraConvidadosAtivo,
          convidados_limite_total: regraConvidadosLimiteTotal ?? 5,
          convidados_limite_por_membro: regraConvidadosLimite,
          promover_suplente_antes_prazo: regraPromoverSuplenteAntesPrazo,
          quantidade_times: regraQuantidadeTimes,
          vagas_suplentes: regraVagasSuplentes,
          confirmar_zerar_sorteio: confirmarZerarSorteio,
        }),
      });
      const data = await res.json();
      if (res.status === 409 && data.codigo === "requer_confirmacao_zerar_sorteio") {
        setConfirmacaoPendente({
          tipo: "zerar_sorteio",
          mensagem:
            data.error ||
            "Este jogo já possui sorteios gerados. Alterar os times vai zerar os sorteios atuais.",
        });
        return;
      }
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(data.error || data.erro || "Não foi possível atualizar a regra.");
        return;
      }
      setConfirmacaoPendente(null);
      setMostrarRegraConvidados(false);
      setToastTipo("sucesso");
      setToastMsg("Configurações da lista atualizadas!");
      await carregarTudo(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setSalvandoRegraConvidados(false);
    }
  }

  const jogo = dadosJogo?.jogo ?? null;
  const fuso = dadosJogo?.grupo.fuso || "America/Sao_Paulo";

  const infoDataJogo = (() => {
    if (!jogo?.data_hora) return null;
    const d = new Date(jogo.data_hora);
    const diaSemanaBruto = new Intl.DateTimeFormat("pt-BR", {
      timeZone: fuso,
      weekday: "long",
    }).format(d);
    const diaSemana = diaSemanaBruto
      .replace(/-feira$/i, "")
      .replace(/^./, (c) => c.toUpperCase());
    const diaMes = new Intl.DateTimeFormat("pt-BR", {
      timeZone: fuso,
      day: "2-digit",
      month: "2-digit",
    }).format(d);
    const hora = new Intl.DateTimeFormat("pt-BR", {
      timeZone: fuso,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d);

    const paraDiaUtc = (data: Date) => {
      const partes = new Intl.DateTimeFormat("en-CA", {
        timeZone: fuso,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      })
        .format(data)
        .split("-")
        .map(Number);
      return Date.UTC(partes[0], partes[1] - 1, partes[2]);
    };
    const diffDias = Math.round(
      (paraDiaUtc(d) - paraDiaUtc(new Date())) / 86_400_000,
    );
    const contador =
      diffDias === 0
        ? "hoje"
        : diffDias === 1
          ? "amanhã"
          : diffDias > 1
            ? `em ${diffDias} dias`
            : null;

    return {
      diaData: `${diaSemana}, ${diaMes}`,
      hora,
      contador,
    };
  })();

  const localNome = dadosJogo?.grupo.local_nome?.trim() || "";
  const localLat =
    typeof dadosJogo?.grupo.local_lat === "number"
      ? dadosJogo.grupo.local_lat
      : null;
  const localLng =
    typeof dadosJogo?.grupo.local_lng === "number"
      ? dadosJogo.grupo.local_lng
      : null;
  const temCoordenadas = localLat !== null && localLng !== null;
  const mapaUrl =
    dadosJogo?.grupo.local_url?.trim() ||
    (temCoordenadas ? gerarUrlGoogleMaps(localLat, localLng) : "");
  const temLocal = Boolean(localNome || mapaUrl);
  const prazoCompacto = (() => {
    if (!jogo) return "";
    const formasAceitas = dadosJogo?.grupo.formas_pagamento_aceitas?.length
      ? dadosJogo.grupo.formas_pagamento_aceitas
      : (["pix", "dinheiro", "cartao"] as const);
    const aceitaPixGrupo =
      Boolean(dadosJogo?.grupo.mp_pix_ativo) || formasAceitas.includes("pix");
    if (
      jogo.status !== "agendado" &&
      !deveExibirPrazoPixNaLista({
        statusJogo: jogo.status,
        aceitaPix: aceitaPixGrupo,
      })
    ) {
      return "";
    }

    const alvo = new Date(
      jogo.status === "agendado"
        ? jogo.abertura_prevista
        : jogo.prazo_pagamento_padrao,
    );
    const dia = new Intl.DateTimeFormat("pt-BR", {
      timeZone: fuso,
      day: "2-digit",
      month: "2-digit",
    }).format(alvo);
    const hora = new Intl.DateTimeFormat("pt-BR", {
      timeZone: fuso,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(alvo);
    return jogo.status === "agendado"
      ? `Abertura: ${dia} · ${hora}`
      : `Pix: ${hora}`;
  })();
  const sorteioCompacto = (() => {
    if (!jogo || jogo.status === "agendado" || !jogo.hora_sorteio_padrao) {
      return "";
    }
    const alvo = new Date(jogo.hora_sorteio_padrao);
    if (Number.isNaN(alvo.getTime())) return "";
    const hora = new Intl.DateTimeFormat("pt-BR", {
      timeZone: fuso,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(alvo);
    return `Sorteio: ${hora}`;
  })();
  const statusInfo = jogo
    ? (STATUS_JOGO_LABEL[jogo.status] ?? {
        texto: jogo.status,
        classe: "bg-zinc-100 text-zinc-700",
      })
    : null;

  const pixPendentes = titulares.filter(
    (t) => t.status_pagamento === "pendente" || t.status_pagamento === "contestado",
  );
  const vagasTitulares = jogo?.vagas_titulares ?? 15;
  const vagasSuplentes = jogo?.vagas_suplentes ?? 5;
  const titularesCheios =
    vagasTitulares > 0 && titulares.length >= vagasTitulares;
  const suplentesCheios = suplentes.length >= vagasSuplentes;
  const listaTotalmenteLotada = titularesCheios && suplentesCheios;
  const percentualTitulares =
    vagasTitulares > 0
      ? Math.min(100, Math.round((titulares.length / vagasTitulares) * 100))
      : 100;
  const vagasTitularesLivres = Math.max(0, vagasTitulares - titulares.length);

  async function alterarLocalRodada(
    payload:
      | { modo: "padrao" }
      | { modo: "salvo"; local_id: string }
      | { modo: "personalizado"; local_nome: string; local_url?: string },
  ) {
    if (!jogo || !grupoId) return;
    setSalvandoLocalJogo(true);
    try {
      const res = await fetch(`/api/jogos/${jogo.id}/local`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { erro?: string; error?: string };
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || json.error || "Não foi possível alterar o local.");
        return;
      }
      setModalLocalAberto(false);
      setLocalCustomNome("");
      setLocalCustomUrl("");
      await carregarTudo(grupoId, undefined, { silencioso: true });
      setToastTipo("sucesso");
      setToastMsg(
        payload.modo === "padrao"
          ? "Local voltou para o padrão do grupo."
          : "Local alterado apenas para esta rodada!",
      );
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão ao alterar o local.");
    } finally {
      setSalvandoLocalJogo(false);
    }
  }

  async function copiarLinkConviteGrupo() {
    const codigo = dadosJogo?.grupo.codigo_convite;
    if (!codigo) return;
    const url = `${window.location.origin}/convite/${codigo}`;
    try {
      await navigator.clipboard.writeText(url);
      setToastTipo("sucesso");
      setToastMsg(`Link de convite copiado! (Código: ${codigo})`);
    } catch {
      setToastTipo("erro");
      setToastMsg(`Código de convite: ${codigo}`);
    }
  }

  async function copiarListaWhatsApp() {
    if (!jogo || !dadosJogo) return;
    const podeVerPixValor = dadosJogo.permissoes.podeVerPixValor ?? true;
    const podeVerStatusPgto =
      dadosJogo.permissoes.podeVerStatusPgtoLista ?? true;
    const linhas: string[] = [
      `⚽ *${dadosJogo.grupo.nome}*`,
      `📅 ${formatarDataHoraFuso(jogo.data_hora, fuso)}`,
      ...(localNome ? [`📍 ${localNome}`] : []),
      ...(mapaUrl ? [`🗺️ Mapa: ${mapaUrl}`] : []),
      ...(podeVerPixValor
        ? [`💰 Valor: R$ ${jogo.valor.toFixed(2).replace(".", ",")}`]
        : []),
      "",
      `*TITULARES (${titulares.length}/15):*`,
      ...(titulares.length === 0
        ? ["_Nenhum inscrito ainda_"]
        : titulares.map((t, i) => {
            const iconePag = !podeVerStatusPgto
              ? ""
              : t.status_pagamento === "pago" || t.status_pagamento === "mensalista"
                ? " ✅"
                : t.status_pagamento === "local"
                  ? " 💵"
                  : " ⏳";
            const pos = t.posicao === "goleiro" ? " (Goleiro)" : "";
            return `${i + 1}. ${t.apelido}${pos}${iconePag}`;
          })),
    ];

    if (suplentes.length > 0) {
      linhas.push("", `*SUPLENTES (${suplentes.length}/5):*`);
      suplentes.forEach((s, i) => {
        const pos = s.posicao === "goleiro" ? " (Goleiro)" : "";
        linhas.push(`${16 + i}. ${s.apelido}${pos}`);
      });
    }

    if (podeVerStatusPgto && pixPendentes.length > 0) {
      linhas.push(
        "",
        `⏳ *Pix pendente (${pixPendentes.length}):* ${pixPendentes
          .map((p) => p.apelido)
          .join(", ")}`,
      );
    }

    const texto = linhas.join("\n");
    const urlWhatsapp = `https://wa.me/?text=${encodeURIComponent(texto)}`;
    const janela = window.open(urlWhatsapp, "_blank", "noopener,noreferrer");
    if (!janela) {
      window.location.assign(urlWhatsapp);
    }
  }

  const remocaoAdmComPixPago =
    confirmacaoPendente?.tipo === "remover_adm" &&
    confirmacaoPendente.item.status_pagamento === "pago" &&
    !confirmacaoPendente.item.pago_com_credito;
  const podeGerarCreditoRemocaoAdm =
    confirmacaoPendente?.tipo === "remover_adm" &&
    (!confirmacaoPendente.item.eh_convidado ||
      Boolean(confirmacaoPendente.item.convidado_por_membro_id));

  return (
    <PageContainer variante="padrao" className="space-y-5">
      <Toast mensagem={toastMsg} tipo={toastTipo} onFechar={fecharToast} />
      {grupoId && <PlanoAvisoBanner grupoId={grupoId} />}
      <ConfirmDialog
        aberto={
          confirmacaoPendente !== null &&
          (!dadosJogo?.grupo.id || dadosJogo.grupo.id === grupoId)
        }
        titulo={
          confirmacaoPendente?.tipo === "aprovar_pix"
            ? `Aprovar Pix de ${confirmacaoPendente.item.apelido}?`
            : confirmacaoPendente?.tipo === "promover_suplente"
              ? `Promover ${confirmacaoPendente.item.apelido} para titular?`
              : confirmacaoPendente?.tipo === "promover_todos_suplentes"
                ? confirmacaoPendente.quantidade < confirmacaoPendente.totalFila
                  ? `Promover os ${confirmacaoPendente.quantidade} primeiros suplentes?`
                  : confirmacaoPendente.quantidade === 1
                    ? "Promover o suplente da fila?"
                    : `Promover todos os ${confirmacaoPendente.quantidade} suplentes?`
                : confirmacaoPendente?.tipo === "fechar_lista"
                ? "Fechar a lista manualmente?"
                : confirmacaoPendente?.tipo === "reabrir_lista"
                  ? "Reabrir a lista manualmente?"
                  : confirmacaoPendente?.tipo === "reabrir_jogo"
                    ? "Reabrir partida cancelada?"
                    : confirmacaoPendente?.tipo === "cancelar_jogo"
                      ? "Cancelar partida do dia?"
                      : confirmacaoPendente?.tipo === "zerar_sorteio"
                        ? "Zerar sorteios do jogo atual?"
                        : confirmacaoPendente?.tipo === "remover_adm"
                        ? confirmacaoPendente.item.status_pagamento === "pago" &&
                          !confirmacaoPendente.item.pago_com_credito
                          ? `Estornar Pix e remover ${confirmacaoPendente.item.apelido}?`
                          : `Remover ${confirmacaoPendente.item.apelido} da lista?`
                        : "Confirmar que você não vai?"
        }
        descricao={
          confirmacaoPendente?.tipo === "aprovar_pix"
            ? "Use quando o jogador já pagou mas não conseguiu enviar o comprovante pelo app. O pagamento será marcado como Pago (Pix) e contabilizado no Financeiro e Caixa Mensal."
            : confirmacaoPendente?.tipo === "promover_suplente"
              ? "O suplente sobe imediatamente para a lista de titulares (mesmo antes das 16h) com prazo de pagamento atualizado."
              : confirmacaoPendente?.tipo === "promover_todos_suplentes"
                ? confirmacaoPendente.quantidade < confirmacaoPendente.totalFila
                  ? `Grupo ${dadosJogo?.grupo.nome ?? "atual"}: os ${confirmacaoPendente.quantidade} primeiros suplentes na ordem oficial da fila subirão imediatamente para os titulares (preenchendo todas as vagas disponíveis).`
                  : `Grupo ${dadosJogo?.grupo.nome ?? "atual"}: ${confirmacaoPendente.quantidade === 1 ? "o suplente subirá" : `todos os ${confirmacaoPendente.quantidade} suplentes subirão`} imediatamente para a lista de titulares na ordem oficial da fila (mesmo antes do prazo).`
                : confirmacaoPendente?.tipo === "fechar_lista"
                ? titulares.length >= vagasTitulares
                  ? `A lista de titulares já está completa (${titulares.length}/${vagasTitulares}). Ao fechar manualmente, novas inscrições na fila de espera ficarão bloqueadas. Você pode reabrir a qualquer momento clicando no card 'Lista fechada'.`
                  : `Ainda ${vagasTitulares - titulares.length === 1 ? "resta 1 vaga" : `restam ${vagasTitulares - titulares.length} vagas`} nos titulares (${titulares.length}/${vagasTitulares}). Ao fechar manualmente, novas inscrições ficarão bloqueadas. Você pode reabrir a qualquer momento clicando no card 'Lista fechada'.`
                : confirmacaoPendente?.tipo === "reabrir_lista"
                  ? titulares.length >= vagasTitulares
                    ? `A lista de titulares já está completa (${titulares.length}/${vagasTitulares}), mas voltará para aberta para permitir novos suplentes na fila de espera.`
                    : `A lista voltará para aberta e permitirá novas inscrições para ${vagasTitulares - titulares.length === 1 ? "a vaga restante" : `as ${vagasTitulares - titulares.length} vagas restantes`} nos titulares (${titulares.length}/${vagasTitulares}).`
                  : confirmacaoPendente?.tipo === "reabrir_jogo"
                    ? "A partida voltará ao status anterior com todos os inscritos, revogando créditos disponíveis gerados por este cancelamento e desfazendo estornos automáticos."
                    : confirmacaoPendente?.tipo === "cancelar_jogo"
                      ? "Ao cancelar a partida, membros com Pix pago receberão crédito automático (se ativo no grupo) para abater na próxima partida. Convidados pagos terão estorno registrado."
                      : confirmacaoPendente?.tipo === "zerar_sorteio"
                        ? confirmacaoPendente.mensagem
                        : confirmacaoPendente?.tipo === "remover_adm"
                        ? confirmacaoPendente.item.pago_com_credito
                          ? "Este jogador pagou usando crédito. Ao remover, o crédito volta automaticamente para o saldo dele."
                          : confirmacaoPendente.item.status_pagamento === "pago"
                            ? "Este jogador já possui Pix pago. Escolha abaixo se deseja deixar o valor como crédito ou apenas estornar no financeiro."
                            : "Se este jogador for titular, o primeiro suplente da fila sobe automaticamente."
                        : "Sua vaga será liberada imediatamente para o próximo da fila."
        }
        labelConfirmar={
          confirmacaoPendente?.tipo === "aprovar_pix"
            ? "Aprovar pagamento"
            : confirmacaoPendente?.tipo === "promover_suplente"
              ? "Confirmar promoção"
              : confirmacaoPendente?.tipo === "promover_todos_suplentes"
                ? "Aprovar todos"
                : confirmacaoPendente?.tipo === "fechar_lista"
                ? "Fechar lista"
                : confirmacaoPendente?.tipo === "reabrir_lista"
                  ? "Reabrir lista"
                  : confirmacaoPendente?.tipo === "reabrir_jogo"
                    ? "Sim, reabrir partida"
                    : confirmacaoPendente?.tipo === "cancelar_jogo"
                      ? "Confirmar cancelamento"
                      : confirmacaoPendente?.tipo === "zerar_sorteio"
                        ? "Sim, zerar sorteios e salvar"
                        : confirmacaoPendente?.tipo === "remover_adm"
                        ? remocaoAdmComPixPago
                          ? modoEstornoRemocaoAdm === "credito"
                            ? "Remover e gerar crédito"
                            : modoEstornoRemocaoAdm === "sem_credito"
                              ? "Estornar e remover"
                              : "Escolha como estornar"
                          : "Sim, remover"
                        : "Sim, liberar vaga"
        }
        variante={
          confirmacaoPendente?.tipo === "reabrir_jogo" ||
          confirmacaoPendente?.tipo === "aprovar_pix" ||
          confirmacaoPendente?.tipo === "promover_suplente" ||
          confirmacaoPendente?.tipo === "promover_todos_suplentes" ||
          confirmacaoPendente?.tipo === "reabrir_lista"
            ? "primario"
            : "destrutivo"
        }
        comCampoMotivo={
          confirmacaoPendente?.tipo === "cancelar_jogo" ||
          confirmacaoPendente?.tipo === "aprovar_pix" ||
          remocaoAdmComPixPago
        }
        motivoObrigatorio={
          confirmacaoPendente?.tipo === "cancelar_jogo" || remocaoAdmComPixPago
        }
        motivoInicial={
          remocaoAdmComPixPago ? "Remoção da lista pelo ADM" : ""
        }
        desabilitarConfirmar={
          remocaoAdmComPixPago && modoEstornoRemocaoAdm === null
        }
        labelCampoMotivo={
          confirmacaoPendente?.tipo === "aprovar_pix"
            ? "Observação (opcional)"
            : remocaoAdmComPixPago
              ? "Motivo do estorno *"
              : "Motivo do cancelamento *"
        }
        placeholderCampoMotivo={
          confirmacaoPendente?.tipo === "aprovar_pix"
            ? "Ex.: Comprovante enviado no WhatsApp"
            : remocaoAdmComPixPago
              ? "Ex.: Desistiu com antecedência, remoção pelo ADM..."
              : "Ex.: Chuva, falta de jogadores, falta de energia, feriado..."
        }
        processando={
          processandoPresenca || removendoId !== null || cancelandoJogo
        }
        onCancelar={() => {
          setConfirmacaoPendente(null);
          setModoEstornoRemocaoAdm(null);
        }}
        onConfirmar={(motivo) => {
          if (!confirmacaoPendente) return;
          if (confirmacaoPendente.tipo === "aprovar_pix") {
            return executarAprovarPix(confirmacaoPendente.item, motivo);
          }
          if (confirmacaoPendente.tipo === "promover_suplente") {
            return executarPromoverSuplente(confirmacaoPendente.item);
          }
          if (confirmacaoPendente.tipo === "promover_todos_suplentes") {
            return executarPromoverTodosSuplentes();
          }
          if (confirmacaoPendente.tipo === "fechar_lista") {
            return executarAlternarFechamentoLista("fechar");
          }
          if (confirmacaoPendente.tipo === "reabrir_lista") {
            return executarAlternarFechamentoLista("reabrir");
          }
          if (confirmacaoPendente.tipo === "reabrir_jogo") {
            return executarReabrirJogo();
          }
          if (confirmacaoPendente.tipo === "cancelar_jogo") {
            return executarCancelarJogo(motivo);
          }
          if (confirmacaoPendente.tipo === "cancelar_minha") {
            return executarCancelarMinha();
          }
          if (confirmacaoPendente.tipo === "zerar_sorteio") {
            return salvarRegraConvidadosRapido(true);
          }
          return executarRemoverInscricaoAdm(confirmacaoPendente.item, motivo);
        }}
      >
        {remocaoAdmComPixPago && confirmacaoPendente?.tipo === "remover_adm" && (
          <div className="space-y-2 text-left">
            <p className="text-xs font-bold uppercase tracking-wider text-[#5a6270] dark:text-[#9fb3d1]">
              Como deseja estornar este Pix? *
            </p>
            <button
              type="button"
              disabled={!podeGerarCreditoRemocaoAdm || removendoId !== null}
              onClick={() => setModoEstornoRemocaoAdm("credito")}
              className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                modoEstornoRemocaoAdm === "credito"
                  ? "border-emerald-500 bg-emerald-50 ring-2 ring-emerald-500/30 dark:border-emerald-500 dark:bg-emerald-950/60"
                  : "border-[#cbd5e1] bg-[#f8fafc] hover:border-emerald-400 dark:border-[#1e3a6e] dark:bg-[#08183a]"
              } disabled:cursor-not-allowed disabled:opacity-50`}
            >
              <strong className="block text-sm text-emerald-900 dark:text-emerald-200">
                Estornar e gerar crédito para o próximo jogo
              </strong>
              <span className="mt-0.5 block text-[#475569] dark:text-[#cbd5e1]">
                {!podeGerarCreditoRemocaoAdm
                  ? "Indisponível para convidado sem membro responsável vinculado."
                  : confirmacaoPendente.item.eh_convidado &&
                      confirmacaoPendente.item.convidado_por_apelido
                    ? `O valor fica disponível como crédito para ${confirmacaoPendente.item.convidado_por_apelido} abater na próxima inscrição.`
                    : "O valor fica disponível como crédito e será abatido automaticamente na próxima inscrição."}
              </span>
            </button>
            <button
              type="button"
              disabled={removendoId !== null}
              onClick={() => setModoEstornoRemocaoAdm("sem_credito")}
              className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                modoEstornoRemocaoAdm === "sem_credito"
                  ? "border-amber-500 bg-amber-50 ring-2 ring-amber-500/30 dark:border-amber-500 dark:bg-amber-950/50"
                  : "border-[#cbd5e1] bg-[#f8fafc] hover:border-amber-400 dark:border-[#1e3a6e] dark:bg-[#08183a]"
              } disabled:opacity-50`}
            >
              <strong className="block text-sm text-amber-900 dark:text-amber-200">
                Apenas estornar (sem gerar crédito)
              </strong>
              <span className="mt-0.5 block text-[#475569] dark:text-[#cbd5e1]">
                Registra apenas o estorno no financeiro, sem saldo para o próximo jogo (ex.: devolução via Pix por fora).
              </span>
            </button>
          </div>
        )}
      </ConfirmDialog>

      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-[#1a1a2e]">
          Lista do jogo
        </h1>

        {(dadosJogo?.permissoes.podeVerHistorico ?? true) && (
          <Link
            href={
              grupoId
                ? `/partidas?aba=historico&grupoId=${grupoId}`
                : "/partidas?aba=historico"
            }
            className="inline-flex min-h-10 shrink-0 items-center rounded-xl border border-[#e2e8f0] bg-white px-3 py-2 text-xs font-semibold text-[#5a6270] transition hover:border-[#cbd5e1] hover:text-[#1a1a2e]"
          >
            Rodadas anteriores
          </Link>
        )}
      </div>

      {carregando ? (
        <AppLoader mensagem="Carregando lista do jogo..." />
      ) : !jogo ? (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-sm text-[#5a6270]">
          Nenhum grupo ou jogo encontrado.
        </div>
      ) : (
        <>
          {/* Card Hero minimalista do jogo */}
          <section className={`rounded-2xl p-5 ${SURFACE_TOKENS.hero}`}>
            {/* Cabeçalho: Linha 1 (Grupo + Ícones alinhados) + Linha 2 (Data/Hora + Contador em largura total) */}
            <div className="flex items-center justify-between gap-3">
              <p className="min-w-0 truncate text-2xl font-extrabold leading-tight tracking-tight text-[#0f172a] dark:text-white">
                {dadosJogo?.grupo.nome || "Próxima rodada"}
              </p>

              <div className="flex shrink-0 items-center gap-2.5">
                {dadosJogo?.grupo.codigo_convite && (
                  <button
                    type="button"
                    onClick={copiarLinkConviteGrupo}
                    title="Copiar link de convite do grupo"
                    aria-label="Copiar link de convite do grupo"
                    className="tap-target inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#d5dbe6] bg-white text-[#475569] transition hover:bg-[#f1f5f9] hover:text-[#0f172a] dark:border-white/15 dark:bg-white/[0.07] dark:text-[#c5d5e9] dark:hover:bg-white/15 dark:hover:text-white"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-3.5 w-3.5"
                      aria-hidden="true"
                    >
                      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                      <circle cx="9" cy="7" r="4" />
                      <line x1="19" y1="8" x2="19" y2="14" />
                      <line x1="22" y1="11" x2="16" y2="11" />
                    </svg>
                  </button>
                )}

                {(dadosJogo?.permissoes.podeCompartilharWpp ?? true) && (
                  <button
                    type="button"
                    onClick={copiarListaWhatsApp}
                    title="Enviar lista no WhatsApp"
                    aria-label="Enviar lista no WhatsApp"
                    className="tap-target inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition hover:scale-105 hover:opacity-90"
                  >
                    <WhatsappIcon className="h-7 w-7" />
                  </button>
                )}
              </div>
            </div>

            {infoDataJogo ? (
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-[#475569] dark:text-[#c5d5e9]">
                  {infoDataJogo.diaData} - {infoDataJogo.hora}
                </p>
                {infoDataJogo.contador && (
                  <span className="shrink-0 rounded-full border border-[#d5dbe6] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#334155] dark:border-white/15 dark:bg-white/10 dark:text-[#dbeafe]">
                    {infoDataJogo.contador}
                  </span>
                )}
              </div>
            ) : (
              <p className="mt-1.5 text-sm font-bold capitalize text-[#475569] dark:text-[#c5d5e9]">
                {formatarDataHoraFuso(jogo.data_hora, fuso)}
              </p>
            )}

            {/* Linha de status: Pílulas Pix + Sorteio à esquerda e Status da lista à direita */}
            {(prazoCompacto || sorteioCompacto || statusInfo) && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                {prazoCompacto || sorteioCompacto ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {prazoCompacto && (
                      <span className="rounded-full border border-[#bfdbfe] bg-[#e8f4ff] px-2.5 py-0.5 text-[11px] font-bold text-[#0052bd] dark:border-[#38c6ff]/35 dark:bg-[#38c6ff]/15 dark:text-[#dbeafe]">
                        {prazoCompacto}
                      </span>
                    )}
                    {sorteioCompacto && (
                      <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 dark:border-indigo-400/35 dark:bg-indigo-500/15 dark:text-indigo-200">
                        {sorteioCompacto}
                      </span>
                    )}
                  </div>
                ) : (
                  <span />
                )}
                {statusInfo &&
                  (dadosJogo?.permissoes.podeLiberar &&
                  (jogo.status === "aberto" || jogo.status === "fechado") ? (
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmacaoPendente({
                          tipo:
                            jogo.status === "aberto"
                              ? "fechar_lista"
                              : "reabrir_lista",
                        })
                      }
                      title={
                        jogo.status === "aberto"
                          ? "Clique para fechar a lista manualmente"
                          : "Clique para reabrir a lista manualmente"
                      }
                      aria-label={
                        jogo.status === "aberto"
                          ? "Fechar lista manualmente"
                          : "Reabrir lista manualmente"
                      }
                      className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-bold transition hover:opacity-85 ${
                        jogo.status === "aberto" && listaTotalmenteLotada
                          ? "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300"
                          : jogo.status === "aberto" && titularesCheios
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                            : statusInfo.classe
                      }`}
                    >
                      {jogo.status === "aberto" && listaTotalmenteLotada
                        ? "Lista lotada"
                        : jogo.status === "aberto" && titularesCheios
                          ? "Lista cheia"
                          : statusInfo.texto}
                    </button>
                  ) : (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        jogo.status === "aberto" && listaTotalmenteLotada
                          ? "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300"
                          : jogo.status === "aberto" && titularesCheios
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                            : statusInfo.classe
                      }`}
                    >
                      {jogo.status === "aberto" && listaTotalmenteLotada
                        ? "Lista lotada"
                        : jogo.status === "aberto" && titularesCheios
                          ? "Lista cheia"
                          : statusInfo.texto}
                    </span>
                  ))}
              </div>
            )}

            {jogo.reaberta_manual_pos_prazo &&
              dadosJogo?.permissoes.podeLiberar && (
                <div className="mt-2.5 rounded-xl border border-amber-300/80 bg-amber-50 px-3 py-2 text-[11px] font-medium leading-snug text-amber-900 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-200">
                  <strong>Reaberta manualmente após o prazo:</strong> o
                  fechamento automático não roda novamente nesta lista — feche
                  manualmente pelo botão de status acima quando desejar.
                </div>
              )}

            {/* Linha compacta de informações: Valor + Local (com ícones de mapa) */}
            {((dadosJogo?.permissoes.podeVerPixValor ?? true) ||
              temLocal ||
              dadosJogo?.permissoes.podeAlterarLocalJogo) && (
              <div className="mt-3.5 flex items-center justify-between gap-3 border-t border-[#e2e8f0] pt-3 text-xs text-[#475569] dark:border-white/10 dark:text-[#c5d5e9]">
                {(dadosJogo?.permissoes.podeVerPixValor ?? true) ? (
                  <span className="shrink-0 font-bold text-[#0f172a] dark:text-white">
                    R$ {jogo.valor.toFixed(2).replace(".", ",")}
                  </span>
                ) : (
                  <span />
                )}
                {(temLocal || dadosJogo?.permissoes.podeAlterarLocalJogo) && (
                  <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5 font-semibold text-[#334155] dark:text-[#dbeafe]">
                    {temLocal && (
                      <>
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="h-3.5 w-3.5 shrink-0 text-[#0066e6] dark:text-[#38c6ff]"
                          aria-hidden="true"
                        >
                          <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                          <circle cx="12" cy="10" r="3" />
                        </svg>
                        <span className="min-w-0 truncate text-right">
                          {localNome || "Localização"}
                        </span>
                        {dadosJogo?.grupo.local_override_ativo && (
                          <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            Só hoje
                          </span>
                        )}
                        <MapaLinksIcones
                          variant="light"
                          localUrl={dadosJogo?.grupo.local_url}
                          localLat={localLat}
                          localLng={localLng}
                          localNome={localNome}
                        />
                      </>
                    )}
                    {dadosJogo?.permissoes.podeAlterarLocalJogo &&
                      !["cancelado", "encerrado"].includes(jogo.status) && (
                        <button
                          type="button"
                          onClick={() => setModalLocalAberto(true)}
                          className="shrink-0 rounded-lg border border-[#cbd5e1] bg-[#f8fafc] px-2 py-1 text-[11px] font-bold text-[#0066e6] transition hover:border-[#0066e6] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#38c6ff]"
                        >
                          {temLocal ? "Trocar" : "Definir local"}
                        </button>
                      )}
                  </div>
                )}
              </div>
            )}

            {modalLocalAberto && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Trocar local desta rodada"
                className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center"
                onClick={() => !salvandoLocalJogo && setModalLocalAberto(false)}
              >
                <div
                  className="w-full max-w-md space-y-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 shadow-xl dark:border-[#1e3a6e] dark:bg-[#0c1d3a]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold text-[#1a1a2e] dark:text-white">
                        Local desta rodada
                      </h3>
                      <p className="mt-0.5 text-xs text-[#5a6270] dark:text-[#94a3b8]">
                        Altera apenas este jogo. Na próxima semana volta ao padrão do grupo.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={salvandoLocalJogo}
                      onClick={() => setModalLocalAberto(false)}
                      className="rounded-lg px-2 py-1 text-xs font-bold text-[#5a6270] hover:bg-[#f1f5f9] dark:text-[#94a3b8]"
                    >
                      Fechar
                    </button>
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={salvandoLocalJogo}
                      onClick={() => alterarLocalRodada({ modo: "padrao" })}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                        !dadosJogo?.grupo.local_override_ativo
                          ? "border-[#0066e6] bg-[#e8f4ff]/70 dark:bg-[#0d224a]"
                          : "border-[#e2e8f0] hover:border-[#cbd5e1] dark:border-[#1e3a6e]"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[#1a1a2e] dark:text-white">
                          {dadosJogo?.grupo.local_padrao_nome?.trim() ||
                            "Local padrão do grupo"}
                        </p>
                        <p className="text-[11px] text-[#5a6270] dark:text-[#94a3b8]">
                          Usar padrão do grupo
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-[#e8f4ff] px-2 py-0.5 text-[10px] font-bold text-[#0066e6] dark:bg-[#102b5c] dark:text-[#38c6ff]">
                        Padrão
                      </span>
                    </button>

                    {(dadosJogo?.grupo.locais_salvos ?? []).map((loc) => (
                      <button
                        key={loc.id}
                        type="button"
                        disabled={salvandoLocalJogo}
                        onClick={() =>
                          alterarLocalRodada({ modo: "salvo", local_id: loc.id })
                        }
                        className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                          dadosJogo?.grupo.local_override_ativo &&
                          localNome === loc.nome
                            ? "border-[#0066e6] bg-[#e8f4ff]/70 dark:bg-[#0d224a]"
                            : "border-[#e2e8f0] hover:border-[#cbd5e1] dark:border-[#1e3a6e]"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#1a1a2e] dark:text-white">
                            {loc.nome}
                          </p>
                          <p className="text-[11px] text-[#5a6270] dark:text-[#94a3b8]">
                            {loc.url ? "Com link no mapa" : "Sem link no mapa"}
                          </p>
                        </div>
                        <span className="shrink-0 text-[11px] font-bold text-[#0066e6] dark:text-[#38c6ff]">
                          Escolher
                        </span>
                      </button>
                    ))}
                  </div>

                  <div className="space-y-2 border-t border-[#e2e8f0] pt-3 dark:border-[#1e3a6e]">
                    <p className="text-xs font-bold text-[#1a1a2e] dark:text-white">
                      Ou informar outro local só para hoje
                    </p>
                    <input
                      type="text"
                      maxLength={160}
                      disabled={salvandoLocalJogo}
                      placeholder="Nome do local *"
                      value={localCustomNome}
                      onChange={(e) => setLocalCustomNome(e.target.value)}
                      className="w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 py-2 text-xs text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:bg-white dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-white"
                    />
                    <input
                      type="url"
                      maxLength={500}
                      disabled={salvandoLocalJogo}
                      placeholder="Link do Maps / Waze (opcional)"
                      value={localCustomUrl}
                      onChange={(e) => setLocalCustomUrl(e.target.value)}
                      className="w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 py-2 text-xs text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:bg-white dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-white"
                    />
                    <button
                      type="button"
                      disabled={salvandoLocalJogo || localCustomNome.trim().length < 2}
                      onClick={() =>
                        alterarLocalRodada({
                          modo: "personalizado",
                          local_nome: localCustomNome.trim(),
                          local_url: localCustomUrl.trim() || undefined,
                        })
                      }
                      className="min-h-10 w-full rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#0052bd] disabled:opacity-50"
                    >
                      {salvandoLocalJogo ? "Salvando..." : "Aplicar só neste jogo"}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Ação principal com hierarquia clara por estado do jogador */}
            <div className="mt-4">
              {jogo.status === "cancelado" && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900 dark:border-red-300/40 dark:bg-red-500/20 dark:text-red-100">
                  <div>
                    <p className="font-extrabold">Partida cancelada</p>
                    {jogo.motivo_cancelamento && (
                      <p className="mt-0.5 text-red-800 dark:text-red-100/90">
                        Motivo: {jogo.motivo_cancelamento}
                      </p>
                    )}
                  </div>
                  {dadosJogo?.permissoes.podeReabrirJogo && (
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmacaoPendente({ tipo: "reabrir_jogo" })
                      }
                      className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-bold text-red-800 transition hover:bg-red-100 dark:border-white/30 dark:bg-white/15 dark:text-white dark:hover:bg-white/25"
                    >
                      Reabrir partida (Superadmin)
                    </button>
                  )}
                </div>
              )}

              {jogo.status === "agendado" && dadosJogo?.permissoes.podeLiberar && (
                <button
                  type="button"
                  disabled={liberando}
                  onClick={liberarLista}
                  className="inline-flex w-full items-center justify-center rounded-xl bg-[#0066e6] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60 sm:w-auto"
                >
                  {liberando ? "Liberando..." : "Liberar lista agora"}
                </button>
              )}

              {dadosJogo?.permissoes.podeInscrever &&
                !dadosJogo.minhaInscricao &&
                jogo.status === "aberto" && (
                  <div className="space-y-2.5">
                    {dadosJogo.minhaMensalidade?.tipo_cobranca === "mensalista" &&
                      dadosJogo.minhaMensalidade.vencida && (
                        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-700/60 dark:bg-red-950/40 dark:text-red-200">
                          <p className="font-bold">
                            Mensalidade de{" "}
                            {String(dadosJogo.minhaMensalidade.mes).padStart(2, "0")}/
                            {dadosJogo.minhaMensalidade.ano} vencida (dia{" "}
                            {dadosJogo.minhaMensalidade.dia_vencimento}).
                          </p>
                          <p className="mt-0.5">
                            Quite a mensalidade com o ADM ou confirme abaixo para entrar como{" "}
                            <strong>avulso</strong> neste jogo.
                          </p>
                        </div>
                      )}

                    {dadosJogo.minhaMensalidade?.tipo_cobranca === "mensalista" &&
                      !dadosJogo.minhaMensalidade.vencida &&
                      dadosJogo.minhaMensalidade.em_aberto_no_prazo && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
                          Mensalidade do mês em aberto (vence dia{" "}
                          {dadosJogo.minhaMensalidade.dia_vencimento}). Você já pode entrar na lista como mensalista.
                        </div>
                      )}

                    {dadosJogo.meuCreditoDisponivel ? (
                      <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900 dark:border-emerald-300/40 dark:bg-emerald-500/20 dark:text-emerald-100">
                        <strong className="font-extrabold text-emerald-800 dark:text-emerald-200">
                          Crédito disponível (R${" "}
                          {dadosJogo.meuCreditoDisponivel.proximoValor
                            .toFixed(2)
                            .replace(".", ",")}
                          ):
                        </strong>{" "}
                        será abatido automaticamente ao confirmar sua presença.
                      </div>
                    ) : dadosJogo.minhaMensalidade?.tipo_cobranca === "mensalista" &&
                      !dadosJogo.minhaMensalidade.vencida ? null : (
                      (() => {
                        const formasAceitas = dadosJogo.grupo
                          .formas_pagamento_aceitas?.length
                          ? dadosJogo.grupo.formas_pagamento_aceitas
                          : (["pix", "dinheiro", "cartao"] as const);
                        const formaAtual = formasAceitas.includes(
                          formaPagamentoRapida,
                        )
                          ? formaPagamentoRapida
                          : formasAceitas[0];
                        const opcoes = (
                          [
                            { id: "pix", label: "Pix" },
                            { id: "dinheiro", label: "Dinheiro" },
                            { id: "cartao", label: "Cartão" },
                          ] as const
                        ).filter((fp) => formasAceitas.includes(fp.id));

                        if (opcoes.length === 1) {
                          return (
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-[#475569] dark:text-[#c5d5e9]">
                                Forma de pagamento
                              </span>
                              <span className="rounded-lg border border-[#d5dbe6] bg-white px-2.5 py-1 text-xs font-bold text-[#0f172a] dark:border-transparent dark:bg-[#021849]/70 dark:text-white">
                                {opcoes[0].label}
                              </span>
                            </div>
                          );
                        }

                        return (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-[#475569] dark:text-[#c5d5e9]">
                              Forma de pagamento
                            </span>
                            <div className="inline-flex rounded-lg border border-[#d5dbe6] bg-white p-0.5 text-xs dark:border-transparent dark:bg-[#021849]/70">
                              {opcoes.map((fp) => (
                                <button
                                  key={fp.id}
                                  type="button"
                                  onClick={() => setFormaPagamentoRapida(fp.id)}
                                  className={`rounded-md px-2.5 py-1 font-bold transition ${
                                    formaAtual === fp.id
                                      ? "bg-[#0066e6] text-white shadow-xs"
                                      : "text-[#475569] hover:text-[#0f172a] dark:text-[#c5d5e9] dark:hover:text-white"
                                  }`}
                                >
                                  {fp.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })()
                    )}

                    <button
                      type="button"
                      disabled={processandoPresenca || listaTotalmenteLotada}
                      onClick={confirmarVouDireto}
                      className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-3 text-sm font-extrabold shadow-sm transition active:scale-[0.99] disabled:opacity-60 ${
                        listaTotalmenteLotada
                          ? "cursor-not-allowed border border-[#cbd5e1] bg-[#e2e8f0] text-[#64748b] dark:border-white/15 dark:bg-white/10 dark:text-[#94a3b8]"
                          : titularesCheios
                            ? "bg-amber-500 text-[#091326] hover:bg-amber-400"
                            : "bg-emerald-500 text-white hover:bg-emerald-600"
                      }`}
                    >
                      {processandoPresenca
                        ? "Confirmando..."
                        : listaTotalmenteLotada
                          ? "Lista e fila de espera lotadas"
                          : titularesCheios
                            ? "Entrar na fila de espera"
                            : dadosJogo.minhaMensalidade?.tipo_cobranca ===
                                  "mensalista" &&
                                dadosJogo.minhaMensalidade.vencida
                              ? "✓ Entrar como Avulso"
                              : dadosJogo.minhaMensalidade?.tipo_cobranca ===
                                  "mensalista"
                                ? "✓ Vou jogar (Mensalista)"
                                : dadosJogo.meuCreditoDisponivel
                                  ? "✓ Vou jogar (usar crédito)"
                                  : "✓ Vou jogar"}
                    </button>
                  </div>
                )}

              {dadosJogo?.minhaInscricao &&
                (dadosJogo.minhaInscricao.status_pagamento === "pendente" ||
                  dadosJogo.minhaInscricao.status_pagamento === "contestado") && (
                  <div className="space-y-2">
                    <Link
                      href={`/minha-inscricao?grupoId=${grupoId}`}
                      className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-3 text-sm font-extrabold text-white shadow-sm transition active:scale-[0.99] ${
                        dadosJogo.minhaInscricao.status_pagamento === "contestado"
                          ? "bg-red-600 hover:bg-red-700"
                          : "bg-[#0066e6] hover:bg-[#0052bd]"
                      }`}
                    >
                      {dadosJogo.minhaInscricao.status_pagamento === "contestado"
                        ? "Regularizar comprovante Pix →"
                        : "Enviar comprovante Pix →"}
                    </Link>

                    {["aberto", "fechado"].includes(jogo.status) && (
                      <div className="flex justify-center">
                        <button
                          type="button"
                          disabled={processandoPresenca}
                          onClick={cancelarNaoVouDireto}
                          className="text-xs font-semibold text-[#5a6270] transition hover:text-red-600 disabled:opacity-50 dark:text-[#c5d5e9]/80 dark:hover:text-red-300"
                        >
                          {processandoPresenca
                            ? "Cancelando..."
                            : "Não vou mais (liberar vaga)"}
                        </button>
                      </div>
                    )}
                  </div>
                )}

              {dadosJogo?.minhaInscricao &&
                dadosJogo.minhaInscricao.status_pagamento === "pago" && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 dark:border-emerald-400/30 dark:bg-emerald-500/15">
                    <span className="inline-flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm font-extrabold text-emerald-700 dark:text-emerald-300">
                      <span>
                        {dadosJogo.minhaInscricao.pago_com_credito
                          ? "Pago (Crédito) ✓"
                          : "Pago ✓"}
                      </span>
                      <span className="text-xs font-medium text-emerald-700/80 dark:text-emerald-100/80">
                        · Presença confirmada
                      </span>
                    </span>
                    {dadosJogo.minhaInscricao.pago_com_credito ? (
                      ["aberto", "fechado"].includes(jogo.status) && (
                        <button
                          type="button"
                          disabled={processandoPresenca}
                          onClick={cancelarNaoVouDireto}
                          className="tap-target shrink-0 text-xs font-semibold text-[#5a6270] transition hover:text-red-600 disabled:opacity-50 dark:text-[#c5d5e9]/80 dark:hover:text-red-300"
                        >
                          {processandoPresenca ? "Cancelando..." : "Não vou"}
                        </button>
                      )
                    ) : (
                      <Link
                        href={`/minha-inscricao?grupoId=${grupoId}`}
                        aria-label="Ver comprovante"
                        title="Ver comprovante"
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-300 bg-white text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-300/30 dark:bg-emerald-400/15 dark:text-[#dbeafe] dark:hover:bg-emerald-400/25 dark:hover:text-white"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="h-4 w-4"
                          aria-hidden="true"
                        >
                          <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
                          <path d="M8 7h8" />
                          <path d="M8 11h8" />
                          <path d="M8 15h5" />
                        </svg>
                      </Link>
                    )}
                  </div>
                )}

              {dadosJogo?.minhaInscricao &&
                dadosJogo.minhaInscricao.status_pagamento === "mensalista" && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 dark:border-emerald-400/30 dark:bg-emerald-500/15">
                    <span className="inline-flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm font-extrabold text-emerald-700 dark:text-emerald-300">
                      <span>Mensalista ✓</span>
                      <span className="text-xs font-medium text-emerald-700/80 dark:text-emerald-100/80">
                        · Presença confirmada
                      </span>
                    </span>
                    {["aberto", "fechado"].includes(jogo.status) && (
                      <button
                        type="button"
                        disabled={processandoPresenca}
                        onClick={cancelarNaoVouDireto}
                        className="tap-target shrink-0 text-xs font-semibold text-[#5a6270] transition hover:text-red-600 disabled:opacity-50 dark:text-[#c5d5e9]/80 dark:hover:text-red-300"
                      >
                        {processandoPresenca ? "Cancelando..." : "Não vou"}
                      </button>
                    )}
                  </div>
                )}

              {dadosJogo?.minhaInscricao &&
                dadosJogo.minhaInscricao.status_pagamento === "local" && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d5dbe6] bg-white px-3.5 py-2.5 dark:border-white/15 dark:bg-white/[0.08]">
                    <span className="text-xs font-bold text-[#0f172a] dark:text-[#dbeafe]">
                      ✓ Presença confirmada · Pagamento no local
                    </span>
                    <div className="flex items-center gap-3">
                      <Link
                        href={`/minha-inscricao?grupoId=${grupoId}`}
                        className="tap-target text-xs font-semibold text-[#0066e6] hover:underline dark:text-[#38c6ff]"
                      >
                        Pagar via Pix
                      </Link>
                      {["aberto", "fechado"].includes(jogo.status) && (
                        <button
                          type="button"
                          disabled={processandoPresenca}
                          onClick={cancelarNaoVouDireto}
                          className="text-xs font-semibold text-[#5a6270] transition hover:text-red-600 disabled:opacity-50 dark:text-[#c5d5e9]/80 dark:hover:text-red-300"
                        >
                          {processandoPresenca ? "Cancelando..." : "Não vou"}
                        </button>
                      )}
                    </div>
                  </div>
                )}
            </div>
          </section>

          <div
            aria-disabled={jogo.status === "agendado" ? true : undefined}
            className={`space-y-5 transition-opacity ${
              jogo.status === "agendado"
                ? "pointer-events-none select-none opacity-45 saturate-50"
                : ""
            }`}
          >
          {/* Bento Grid 2x2 de KPIs */}
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#5a6270]">
                Seu status
              </p>
              <p className="mt-1.5 text-base font-extrabold text-[#1a1a2e]">
                {dadosJogo?.minhaInscricao
                  ? dadosJogo.minhaInscricao.tipo === "titular"
                    ? `Titular #${dadosJogo.minhaInscricao.ordem}`
                    : `Suplente #${dadosJogo.minhaInscricao.ordem}`
                  : "Fora da lista"}
              </p>
              <p
                className={`mt-0.5 text-xs ${
                  !dadosJogo?.minhaInscricao && jogo.status === "aberto"
                    ? listaTotalmenteLotada
                      ? "font-bold text-rose-600 dark:text-rose-300"
                      : titularesCheios
                        ? "font-bold text-amber-700 dark:text-amber-300"
                        : "text-[#5a6270]"
                    : "text-[#5a6270]"
                }`}
              >
                {dadosJogo?.minhaInscricao
                  ? dadosJogo.minhaInscricao.posicao === "goleiro"
                    ? "Goleiro"
                    : "Linha"
                  : jogo.status === "aberto"
                    ? listaTotalmenteLotada
                      ? "Lista lotada"
                      : titularesCheios
                        ? "Só fila de espera"
                        : "Vagas abertas"
                    : "Acompanhe abaixo"}
              </p>
            </div>

            <div
              className={`rounded-2xl border p-3.5 transition ${
                listaTotalmenteLotada
                  ? "border-rose-300 bg-rose-50/70 dark:border-rose-400/70 dark:bg-rose-500/15"
                  : titularesCheios
                    ? "border-amber-300 bg-amber-50/70 dark:border-amber-400/70 dark:bg-amber-500/15"
                    : "border-[#e2e8f0] bg-white"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <p
                  className={`text-xs font-semibold uppercase tracking-wider ${
                    listaTotalmenteLotada
                      ? "text-rose-700 dark:text-rose-200"
                      : titularesCheios
                        ? "text-amber-800 dark:text-amber-200"
                        : "text-[#5a6270]"
                  }`}
                >
                  Titulares
                </p>
                <span
                  className={`shrink-0 text-xs font-bold ${
                    listaTotalmenteLotada
                      ? "text-rose-700 dark:text-rose-300"
                      : titularesCheios
                        ? "text-amber-700 dark:text-amber-300"
                        : "text-[#0066e6]"
                  }`}
                >
                  {percentualTitulares}%
                </span>
              </div>
              <p
                className={`mt-1.5 text-base font-extrabold ${
                  listaTotalmenteLotada
                    ? "text-rose-900 dark:text-rose-100"
                    : titularesCheios
                      ? "text-amber-900 dark:text-amber-100"
                      : "text-[#1a1a2e]"
                }`}
              >
                {titulares.length}
                <span
                  className={`text-xs font-semibold ${
                    listaTotalmenteLotada
                      ? "text-rose-700 dark:text-rose-300"
                      : titularesCheios
                        ? "text-amber-700 dark:text-amber-300"
                        : "text-[#5a6270]"
                  }`}
                >
                  /{vagasTitulares}
                </span>
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#e2e8f0]">
                <div
                  className={`h-full rounded-full transition-all ${
                    listaTotalmenteLotada
                      ? "bg-rose-500 dark:bg-rose-400"
                      : titularesCheios
                        ? "bg-amber-500 dark:bg-amber-400"
                        : "bg-[#0066e6]"
                  }`}
                  style={{ width: `${percentualTitulares}%` }}
                />
              </div>
            </div>

            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#5a6270]">
                Em espera
              </p>
              {vagasSuplentes === 0 ? (
                <>
                  <p className="mt-1.5 text-base font-extrabold text-[#5a6270]">
                    Fechada
                  </p>
                  <p className="mt-0.5 text-xs text-[#5a6270]">
                    {!(dadosJogo?.convidadosInfo?.ativo ?? true)
                      ? "Sem suplentes · Sem convidados"
                      : "Sem fila de suplentes"}
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-1.5 text-base font-extrabold text-[#1a1a2e]">
                    {suplentes.length}
                    <span className="text-xs font-semibold text-[#5a6270]">
                      /{vagasSuplentes}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-[#5a6270]">
                    {vagasTitularesLivres > 0
                      ? `${vagasTitularesLivres} vaga(s) titular(es)`
                      : "Fila automática ativa"}
                    {!(dadosJogo?.convidadosInfo?.ativo ?? true)
                      ? " · Sem convidados"
                      : ""}
                  </p>
                </>
              )}
            </div>

            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#5a6270]">
                Pix pendente
              </p>
              {!(dadosJogo?.permissoes.podeVerStatusPgtoLista ?? true) &&
              !(dadosJogo?.permissoes.podeAprovarPix ?? false) ? (
                <>
                  <p className="mt-1.5 text-base font-extrabold text-[#5a6270]">
                    —
                  </p>
                  <p className="mt-0.5 text-xs text-[#5a6270]">
                    Oculto pelo grupo
                  </p>
                </>
              ) : jogo.status === "agendado" || titulares.length === 0 ? (
                <>
                  <p className="mt-1.5 text-base font-extrabold text-[#5a6270]">
                    —
                  </p>
                  <p className="mt-0.5 text-xs text-[#5a6270]">
                    {jogo.status === "agendado"
                      ? "Aguardando abertura"
                      : "Sem inscritos ainda"}
                  </p>
                </>
              ) : (
                <>
                  <p
                    className={`mt-1.5 text-base font-extrabold ${
                      pixPendentes.length > 0
                        ? "text-amber-600"
                        : "text-[#0066e6]"
                    }`}
                  >
                    {pixPendentes.length > 0 ? pixPendentes.length : "Em dia ✓"}
                  </p>
                  <p className="mt-0.5 text-xs text-[#5a6270]">
                    {pixPendentes.length > 0
                      ? "Aguardando comprovante"
                      : "Todos confirmados"}
                  </p>
                </>
              )}
            </div>
          </section>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 xl:items-start">
          {/* Titulares */}
          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5 xl:col-span-7">
            <div className="mb-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-[#1a1a2e]">
                    Titulares ({titulares.length}/{vagasTitulares})
                  </h2>
                  <span className="rounded-full bg-[#e8f4ff] px-2.5 py-0.5 text-xs font-semibold text-[#0066e6]">
                    {titulares.filter((t) => t.posicao === "goleiro").length}{" "}
                    goleiro(s)
                  </span>
                </div>
                {dadosJogo?.permissoes.podeVerSorteio &&
                  ["aberto", "fechado", "sorteado"].includes(jogo.status) && (
                  <Link
                    href={`/gestao/sorteio?grupoId=${grupoId}`}
                    aria-label="Ir para o sorteio"
                    title="Ir para o sorteio"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#bfdbfe] bg-[#e8f4ff] text-[#0066e6] transition hover:bg-[#dbeafe]"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-4 w-4"
                      aria-hidden="true"
                    >
                      <path d="M16 3h5v5" />
                      <path d="M4 20 21 3" />
                      <path d="M21 16v5h-5" />
                      <path d="M15 15 21 21" />
                      <path d="M4 4l5 5" />
                    </svg>
                  </Link>
                )}
              </div>
              {podeRemoverAdm && dadosJogo?.jogo?.status === "aberto" && (
                <div>
                  <button
                    type="button"
                    onClick={() => void abrirFormInscreverMembro()}
                    className="inline-flex min-h-9 items-center rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-3 py-1.5 text-xs font-bold text-[#0066e6] transition hover:bg-[#dbeafe]"
                  >
                    {mostrarFormInscreverMembro
                      ? "Fechar"
                      : "+ Inscrever membro"}
                  </button>
                </div>
              )}
            </div>

            {podeRemoverAdm &&
              mostrarFormInscreverMembro &&
              dadosJogo?.jogo?.status === "aberto" && (
                <form
                  onSubmit={inscreverMembroPeloAdm}
                  className="mb-3 space-y-3 rounded-xl border border-[#bfdbfe] bg-[#f4f7fc] p-3.5"
                >
                  <p className="text-xs font-bold text-[#021849]">
                    Inscrever membro manualmente (ADM)
                  </p>
                  {carregandoMembros ? (
                    <p className="text-xs text-[#5a6270]">
                      Carregando membros...
                    </p>
                  ) : (
                    <div className="grid gap-2.5 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <label
                          htmlFor="adm-membro-select"
                          className="block text-xs font-semibold text-[#1a1a2e]"
                        >
                          Membro ativo
                        </label>
                        <select
                          id="adm-membro-select"
                          required
                          value={membroSelecionadoId}
                          onChange={(e) =>
                            setMembroSelecionadoId(e.target.value)
                          }
                          disabled={salvandoInscricaoAdm}
                          className="mt-1 w-full rounded-lg border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                        >
                          <option value="">Selecione um membro...</option>
                          {membrosGrupo
                            .filter((m) => {
                              const jaInscrito = [
                                ...titulares,
                                ...suplentes,
                              ].some(
                                (i) =>
                                  !i.eh_convidado &&
                                  i.apelido === m.apelido &&
                                  i.nome === m.usuario.nome,
                              );
                              return !jaInscrito;
                            })
                            .map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.usuario.nome && m.usuario.nome !== m.apelido
                                  ? `${m.apelido} (${m.usuario.nome})`
                                  : m.apelido}{" "}
                                · {m.posicao === "goleiro" ? "Goleiro" : "Linha"}
                              </option>
                            ))}
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="adm-forma-pagamento"
                          className="block text-xs font-semibold text-[#1a1a2e]"
                        >
                          Pagamento
                        </label>
                        <select
                          id="adm-forma-pagamento"
                          value={formaPagamentoAdm}
                          onChange={(e) =>
                            setFormaPagamentoAdm(
                              e.target.value as "pix" | "dinheiro" | "cartao",
                            )
                          }
                          disabled={salvandoInscricaoAdm}
                          className="mt-1 w-full rounded-lg border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                        >
                          {(
                            dadosJogo?.grupo.formas_pagamento_aceitas ?? [
                              "pix",
                              "dinheiro",
                              "cartao",
                            ]
                          ).map((fp) => (
                            <option key={fp} value={fp}>
                              {fp === "pix"
                                ? "Pix"
                                : fp === "dinheiro"
                                  ? "Dinheiro (no local)"
                                  : "Cartão (no local)"}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={
                        salvandoInscricaoAdm ||
                        carregandoMembros ||
                        !membroSelecionadoId
                      }
                      className="rounded-lg bg-[#0066e6] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#0052bd] disabled:opacity-60"
                    >
                      {salvandoInscricaoAdm
                        ? "Inscrevendo..."
                        : "Inscrever na lista"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMostrarFormInscreverMembro(false)}
                      className="rounded-lg border border-[#cbd5e1] bg-white px-3 py-2 text-xs font-semibold text-[#5a6270] hover:text-[#1a1a2e]"
                    >
                      Cancelar
                    </button>
                  </div>
                </form>
              )}

            {titulares.length === 0 ? (
              <p className="rounded-xl bg-[#f4f7fc] p-4 text-center text-sm text-[#5a6270]">
                Nenhum titular inscrito ainda.
              </p>
            ) : (
              <ul className="space-y-2">
                {titulares.map((item, idx) => {
                  const ehMinhaInscricao = Boolean(
                    dadosJogo?.minhaInscricao?.id &&
                      item.id === dadosJogo.minhaInscricao.id,
                  );
                  const podeVerStatusItem =
                    (dadosJogo?.permissoes.podeVerStatusPgtoLista ?? true) ||
                    ehMinhaInscricao ||
                    Boolean(dadosJogo?.permissoes.podeAprovarPix);
                  const badge = !podeVerStatusItem || !item.status_pagamento
                    ? null
                    : item.pago_com_credito
                      ? {
                          texto: "Crédito",
                          classe: "bg-emerald-100 text-emerald-800",
                        }
                      : BADGE_PAGAMENTO[item.status_pagamento];
                  const isGoleiro = item.posicao === "goleiro";
                  const admPodeAprovarPix =
                    Boolean(dadosJogo?.permissoes.podeAprovarPix) &&
                    (item.status_pagamento === "pendente" ||
                      item.status_pagamento === "contestado");
                  const podePagarAgora =
                    ehMinhaInscricao &&
                    !admPodeAprovarPix &&
                    (item.status_pagamento === "pendente" ||
                      item.status_pagamento === "contestado");
                  return (
                    <li
                      key={item.id}
                      className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2.5 dark:border-[#1e3a6e] dark:bg-[#0b1e47]/60"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                              isGoleiro
                                ? "bg-[#0066e6] text-white"
                                : "bg-white text-[#021849] ring-1 ring-[#e2e8f0]"
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <p className="min-w-0 flex-1 truncate text-sm font-semibold text-[#1a1a2e]">
                            {item.apelido}
                          </p>
                        </div>
                        {podeRemoverAdm && (
                          <button
                            type="button"
                            disabled={removendoId === item.id}
                            aria-label={`Remover ${item.apelido}`}
                            title={`Remover ${item.apelido}`}
                            onClick={() => removerInscricaoAdm(item)}
                            className="tap-target inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600 transition hover:bg-red-200 disabled:opacity-50 dark:bg-red-500/20 dark:text-red-300 sm:h-8 sm:w-auto sm:px-3 sm:text-xs sm:font-semibold"
                          >
                            <Trash2
                              size={ICON_SIZE.sm}
                              strokeWidth={ICON_STROKE}
                              className="sm:hidden"
                              aria-hidden="true"
                            />
                            <span className="hidden sm:inline">Remover</span>
                          </button>
                        )}
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#e2e8f0]/80 pt-2 dark:border-[#1e3a6e]/80">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span
                            className={`inline-flex h-7 shrink-0 items-center rounded-full px-2.5 text-xs font-semibold sm:h-8 ${
                              isGoleiro
                                ? "bg-[#0066e6] text-white"
                                : "bg-[#e2e8f0]/80 text-[#334155] dark:bg-[#163161] dark:text-[#cbd5e1]"
                            }`}
                          >
                            {isGoleiro ? "Goleiro" : "Linha"}
                          </span>
                          {item.eh_convidado && (
                            <span className="inline-flex h-7 min-w-0 items-center rounded-full bg-indigo-100 px-2.5 text-xs font-semibold text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200 sm:h-8">
                              <span className="truncate">
                                {item.convidado_por_apelido
                                  ? `Conv. ${item.convidado_por_apelido}`
                                  : "Convidado"}
                              </span>
                            </span>
                          )}
                        </div>
                        <div className="flex shrink-0 flex-nowrap items-center gap-1.5 sm:gap-2">
                        {podePagarAgora && badge && item.status_pagamento ? (
                          <Link
                            href={`/minha-inscricao?grupoId=${grupoId}`}
                            title="Clique para enviar seu comprovante de pagamento"
                            className={`tap-target inline-flex h-7 items-center justify-center gap-1 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold transition sm:h-8 sm:min-w-[6.5rem] ${
                              item.status_pagamento === "contestado"
                                ? "bg-red-100 text-red-700 hover:bg-red-200"
                                : "bg-amber-100 text-amber-900 hover:bg-amber-200"
                            }`}
                          >
                            <IconeStatusPagamento status={item.status_pagamento} />
                            <span>{badge.texto}</span>
                          </Link>
                        ) : admPodeAprovarPix && badge && item.status_pagamento ? (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmacaoPendente({
                                tipo: "aprovar_pix",
                                item,
                              })
                            }
                            title="Clique para aprovar o Pix manualmente"
                            className={`tap-target inline-flex h-7 items-center justify-center gap-1 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold transition sm:h-8 sm:min-w-[6.5rem] ${
                              item.status_pagamento === "contestado"
                                ? "bg-red-100 text-red-700 hover:bg-red-200"
                                : "bg-amber-100 text-amber-900 hover:bg-amber-200"
                            }`}
                          >
                            <IconeStatusPagamento status={item.status_pagamento} />
                            <span>{badge.texto}</span>
                          </button>
                        ) : badge && item.status_pagamento ? (
                          <StatusPagamentoBadge
                            status={item.status_pagamento}
                            textoCustom={badge.texto}
                            className="h-7 border-0 sm:h-8 sm:min-w-[6.5rem]"
                          />
                        ) : null}
                        {podeRemoverAdm &&
                          !item.eh_convidado &&
                          item.status_pagamento !== "pago" &&
                          item.status_pagamento !== "mensalista" && (() => {
                            const aceitas =
                              dadosJogo?.grupo.formas_pagamento_aceitas ?? [
                                "pix",
                                "dinheiro",
                                "cartao",
                              ];
                            const formaLocal = aceitas.includes("dinheiro")
                              ? "dinheiro"
                              : aceitas.includes("cartao")
                                ? "cartao"
                                : null;
                            const podeIrParaLocal =
                              item.forma_pagamento === "pix" && Boolean(formaLocal);
                            const podeIrParaPix =
                              item.forma_pagamento !== "pix" && aceitas.includes("pix");
                            if (!podeIrParaLocal && !podeIrParaPix) return null;
                            const destino: "pix" | "dinheiro" | "cartao" =
                              podeIrParaLocal
                                ? (formaLocal as "dinheiro" | "cartao")
                                : "pix";
                            return (
                              <button
                                type="button"
                                disabled={trocandoFormaId === item.id}
                                onClick={() =>
                                  void alternarFormaPagamentoAdm(item, destino)
                                }
                                title={
                                  podeIrParaLocal
                                    ? "Alterar pagamento para No local"
                                    : "Alterar pagamento para Pix"
                                }
                                className="tap-target inline-flex h-7 w-7 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-[#e2e8f0]/80 text-xs font-semibold text-[#334155] transition hover:bg-[#cbd5e1] disabled:opacity-50 dark:bg-[#163161] dark:text-[#cbd5e1] sm:h-8 sm:w-auto sm:px-2.5"
                              >
                                <Repeat
                                  size={13}
                                  strokeWidth={ICON_STROKE}
                                  aria-hidden="true"
                                />
                                <span className="hidden sm:inline">
                                  {trocandoFormaId === item.id
                                    ? "..."
                                    : podeIrParaLocal
                                      ? "No local"
                                      : "Pix"}
                                </span>
                              </button>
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

          {/* Suplentes */}
          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5 xl:col-span-5">
            <div className="mb-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#1a1a2e]">
                  Fila de suplentes ({suplentes.length}/{vagasSuplentes})
                </h2>

                {dadosJogo?.permissoes.podeConfigurarConvidados && (
                  <button
                    type="button"
                    aria-label="Configurar regras de suplentes"
                    title="Configurar regras de suplentes"
                    aria-expanded={mostrarRegraConvidados}
                    onClick={() => {
                      setRegraConvidadosAtivo(
                        dadosJogo.convidadosInfo?.ativo ?? true,
                      );
                      setRegraConvidadosLimiteTotal(
                        dadosJogo.convidadosInfo?.limiteTotal ?? 5,
                      );
                      setRegraConvidadosLimite(
                        dadosJogo.convidadosInfo?.limitePorMembro ?? null,
                      );
                      setRegraPromoverSuplenteAntesPrazo(
                        Boolean(dadosJogo.grupo.promover_suplente_antes_prazo),
                      );
                      setRegraQuantidadeTimes(jogo.quantidade_times ?? 3);
                      setRegraVagasSuplentes(vagasSuplentes);
                      setMostrarRegraConvidados((v) => !v);
                    }}
                    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition ${
                      mostrarRegraConvidados
                        ? "border-[#0066e6] bg-[#0066e6] text-white"
                        : "border-[#bfdbfe] bg-[#e8f4ff] text-[#0066e6] hover:bg-[#dbeafe]"
                    }`}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-4 w-4"
                      aria-hidden="true"
                    >
                      <circle cx="12" cy="12" r="3" />
                      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1.02 1.4 1.13H21a2 2 0 1 1 0 4h-.09c-.63.11-1.14.53-1.51 1.13Z" />
                    </svg>
                  </button>
                )}
              </div>

              {(() => {
                const podeAdicionarConvidado =
                  jogo.status === "aberto" &&
                  Boolean(dadosJogo?.permissoes.podeInscrever) &&
                  (dadosJogo?.convidadosInfo?.ativo ?? true) &&
                  suplentes.length < vagasSuplentes &&
                  titulares.length + suplentes.length <
                    vagasTitulares + vagasSuplentes &&
                  (dadosJogo?.convidadosInfo?.limitePorMembro === null ||
                    dadosJogo?.convidadosInfo?.limitePorMembro === undefined ||
                    (dadosJogo?.convidadosInfo?.meusConvidadosNoJogo ?? 0) <
                      dadosJogo.convidadosInfo.limitePorMembro);

                const podePromoverSuplentes =
                  Boolean(
                    dadosJogo?.permissoes.podePromover ??
                      dadosJogo?.permissoes.podeLiberar,
                  ) &&
                  ["aberto", "fechado"].includes(jogo.status) &&
                  titulares.length < vagasTitulares;

                const qtdPromoverLote = Math.min(
                  suplentes.length,
                  Math.max(0, vagasTitulares - titulares.length),
                );
                const mostrarPromoverTodos =
                  podePromoverSuplentes && qtdPromoverLote > 0;

                if (!podeAdicionarConvidado && !mostrarPromoverTodos) {
                  return null;
                }

                const labelPromoverTodos =
                  qtdPromoverLote < suplentes.length
                    ? `Promover os ${qtdPromoverLote} primeiros suplentes`
                    : qtdPromoverLote === 1
                      ? "Promover suplente da fila"
                      : `Aprovar todos os ${qtdPromoverLote} suplentes`;

                return (
                  <div className="flex items-center justify-between gap-2">
                    {podeAdicionarConvidado ? (
                      <button
                        type="button"
                        onClick={() => setMostrarFormConvidado((v) => !v)}
                        className="inline-flex min-h-9 items-center rounded-lg bg-[#0066e6] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd]"
                      >
                        {mostrarFormConvidado
                          ? "Fechar"
                          : "+ Adicionar convidado"}
                      </button>
                    ) : (
                      <span />
                    )}

                    {mostrarPromoverTodos && (
                      <button
                        type="button"
                        disabled={cancelandoJogo}
                        aria-label={labelPromoverTodos}
                        title={labelPromoverTodos}
                        onClick={() =>
                          setConfirmacaoPendente({
                            tipo: "promover_todos_suplentes",
                            quantidade: qtdPromoverLote,
                            totalFila: suplentes.length,
                          })
                        }
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
                      >
                        <CheckCheck
                          size={ICON_SIZE.sm}
                          strokeWidth={ICON_STROKE}
                          aria-hidden="true"
                        />
                      </button>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Painel rápido ADM/Fiscal minimalista para regras de suplentes e convidados */}
            {mostrarRegraConvidados &&
              dadosJogo?.permissoes.podeConfigurarConvidados && (
                <div className="mb-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3.5 py-2 text-xs">
                  <div className="divide-y divide-[#e2e8f0]">
                    <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <span className="font-semibold text-[#1a1a2e]">
                        Quantidade de times
                      </span>
                      <select
                        aria-label="Quantidade de times"
                        value={String(regraQuantidadeTimes)}
                        onChange={(e) =>
                          setRegraQuantidadeTimes(Number(e.target.value) || 3)
                        }
                        className="rounded-lg border border-[#cbd5e1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                      >
                        <option value="2">2 times (A, B)</option>
                        <option value="3">3 times (A, B, C)</option>
                        <option value="4">4 times (A, B, C, D)</option>
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <span className="font-semibold text-[#1a1a2e]">
                        Vagas de suplentes
                      </span>
                      <select
                        aria-label="Vagas de suplentes"
                        value={String(regraVagasSuplentes)}
                        onChange={(e) =>
                          setRegraVagasSuplentes(Number(e.target.value))
                        }
                        className="rounded-lg border border-[#cbd5e1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                      >
                        <option value="0">0 (Fechar suplentes)</option>
                        {Array.from({ length: 15 }, (_, idx) => idx + 1).map(
                          (n) => (
                            <option key={n} value={String(n)}>
                              {n} vaga{n > 1 ? "s" : ""}
                            </option>
                          ),
                        )}
                      </select>
                    </div>

                    <label className="flex cursor-pointer items-center justify-between gap-3 py-2.5">
                      <span className="font-semibold text-[#1a1a2e]">
                        Promover suplentes antes do prazo do Pix
                      </span>
                      <input
                        type="checkbox"
                        checked={regraPromoverSuplenteAntesPrazo}
                        onChange={(e) =>
                          setRegraPromoverSuplenteAntesPrazo(e.target.checked)
                        }
                        className="h-4 w-4 shrink-0 accent-[#0066e6]"
                      />
                    </label>

                    <div className="flex items-center justify-between gap-2 py-2.5">
                      <label
                        htmlFor="lista-permitir-convidados"
                        className="cursor-pointer font-semibold text-[#1a1a2e]"
                      >
                        Permitir convidados
                      </label>
                      <div className="flex shrink-0 items-center gap-2.5">
                        {regraConvidadosAtivo && (
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-medium text-[#5a6270]">
                              Máx.
                            </span>
                            <input
                              id="lista-limite-convidados-total"
                              type="number"
                              inputMode="numeric"
                              aria-label="Limite de convidados no jogo"
                              min={1}
                              max={30}
                              value={
                                regraConvidadosLimiteTotal === null
                                  ? ""
                                  : String(regraConvidadosLimiteTotal)
                              }
                              onChange={(e) => {
                                const raw = e.target.value;
                                if (raw.trim() === "") {
                                  setRegraConvidadosLimiteTotal(null);
                                  return;
                                }
                                const parsed = Number(raw);
                                if (Number.isFinite(parsed)) {
                                  setRegraConvidadosLimiteTotal(
                                    Math.max(1, Math.min(30, Math.trunc(parsed))),
                                  );
                                }
                              }}
                              onBlur={() => {
                                if (regraConvidadosLimiteTotal === null) {
                                  setRegraConvidadosLimiteTotal(5);
                                }
                              }}
                              className="h-9 w-14 rounded-lg border border-[#cbd5e1] bg-white px-2 py-1 text-center text-xs font-bold text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                            />
                          </div>
                        )}
                        <input
                          id="lista-permitir-convidados"
                          type="checkbox"
                          checked={regraConvidadosAtivo}
                          onChange={(e) =>
                            setRegraConvidadosAtivo(e.target.checked)
                          }
                          className="h-4 w-4 shrink-0 cursor-pointer accent-[#0066e6]"
                        />
                      </div>
                    </div>

                    {regraConvidadosAtivo && (
                      <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                        <span className="font-semibold text-[#1a1a2e]">
                          Limite por membro
                        </span>
                        <select
                          value={
                            regraConvidadosLimite === null
                              ? ""
                              : String(regraConvidadosLimite)
                          }
                          onChange={(e) =>
                            setRegraConvidadosLimite(
                              e.target.value === ""
                                ? null
                                : Number(e.target.value),
                            )
                          }
                          className="rounded-lg border border-[#cbd5e1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                        >
                          <option value="">Sem limite</option>
                          <option value="1">1 por membro</option>
                          <option value="2">2 por membro</option>
                          <option value="3">3 por membro</option>
                          <option value="4">4 por membro</option>
                          <option value="5">5 por membro</option>
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 border-t border-[#e2e8f0] pb-1 pt-2.5">
                    <button
                      type="button"
                      disabled={salvandoRegraConvidados}
                      onClick={() => void salvarRegraConvidadosRapido(false)}
                      className="rounded-lg bg-[#0066e6] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#0052bd] disabled:opacity-60"
                    >
                      {salvandoRegraConvidados ? "Salvando..." : "Salvar"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMostrarRegraConvidados(false)}
                      className="rounded-lg border border-[#cbd5e1] bg-white px-3 py-1.5 text-xs font-semibold text-[#5a6270] hover:text-[#1a1a2e]"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}

            {/* Formulário inline para adicionar convidado */}
            {mostrarFormConvidado && (
              <form
                onSubmit={adicionarConvidado}
                className="mb-3 space-y-3 rounded-xl border border-[#bfdbfe] bg-[#f4f7fc] p-3.5"
              >
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="convidado-nome"
                      className="block text-xs font-bold text-[#1a1a2e]"
                    >
                      Nome / apelido do convidado
                    </label>
                    <input
                      id="convidado-nome"
                      type="text"
                      required
                      minLength={2}
                      maxLength={60}
                      placeholder="Ex.: Carlos (amigo do João)"
                      value={convidadoNome}
                      onChange={(e) => setConvidadoNome(e.target.value)}
                      disabled={salvandoConvidado}
                      className="mt-1 w-full rounded-lg border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="convidado-posicao"
                      className="block text-xs font-bold text-[#1a1a2e]"
                    >
                      Posição
                    </label>
                    <select
                      id="convidado-posicao"
                      value={convidadoPosicao}
                      onChange={(e) =>
                        setConvidadoPosicao(
                          e.target.value as "linha" | "goleiro",
                        )
                      }
                      disabled={salvandoConvidado}
                      className="mt-1 w-full rounded-lg border border-[#cbd5e1] bg-white px-3 py-2 text-sm font-medium text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                    >
                      <option value="linha">Linha</option>
                      <option value="goleiro">Goleiro</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1 text-xs text-[#5a6270]">
                  <p>
                    O convidado entra na fila de suplentes{" "}
                    <strong>atrás dos membros do grupo</strong>.
                  </p>
                  <p>
                    Caso suba para titular, precisa realizar o pagamento{" "}
                    <strong>PIX em até 10 min</strong>.
                  </p>
                  <p className="italic">
                    (Caso não realize, a vaga será liberada para outro suplente.)
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={salvandoConvidado}
                    className="rounded-lg bg-[#0066e6] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#0052bd] disabled:opacity-60"
                  >
                    {salvandoConvidado
                      ? "Adicionando..."
                      : "Confirmar convidado"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMostrarFormConvidado(false)}
                    className="rounded-lg border border-[#cbd5e1] bg-white px-3 py-1.5 text-xs font-semibold text-[#5a6270] hover:text-[#1a1a2e]"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            )}

            {(() => {
              const qtdConvidadosSuplentes = suplentes.filter(
                (item) => item.eh_convidado,
              ).length;
              if (qtdConvidadosSuplentes === 0) return null;
              return (
                <p className="mb-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-center text-xs font-semibold text-indigo-800 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-200">
                  {qtdConvidadosSuplentes === 1
                    ? "1 convidado na fila"
                    : `${qtdConvidadosSuplentes} convidados na fila`}
                </p>
              );
            })()}

            {suplentes.length === 0 ? (
              <p className="rounded-xl bg-[#f4f7fc] p-4 text-center text-sm text-[#5a6270]">
                {vagasSuplentes === 0
                  ? "Fila de suplentes fechada."
                  : "Nenhum suplente na fila."}
              </p>
            ) : (
              <ul className="space-y-2">
                {suplentes.map((item, idx) => {
                  const podeCancelarMeuConvidado =
                    Boolean(item.eh_convidado) &&
                    Boolean(dadosJogo?.membro?.id) &&
                    item.convidado_por_membro_id === dadosJogo?.membro?.id &&
                    Boolean(dadosJogo?.convidadosInfo?.podeCancelarConvidado);
                  return (
                    <li
                      key={item.id}
                      className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2.5 dark:border-[#1e3a6e] dark:bg-[#0b1e47]/60"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-[#5a6270] ring-1 ring-[#e2e8f0]">
                            {16 + idx}
                          </span>
                          <p className="min-w-0 flex-1 truncate text-sm font-semibold text-[#1a1a2e]">
                            {item.apelido}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {(dadosJogo?.permissoes.podePromover ??
                            dadosJogo?.permissoes.podeLiberar) &&
                            ["aberto", "fechado"].includes(jogo.status) &&
                            titulares.length < vagasTitulares && (
                              <button
                                type="button"
                                disabled={cancelandoJogo}
                                aria-label={`Promover ${item.apelido} para titulares`}
                                title={`Promover ${item.apelido} para titulares`}
                                onClick={() =>
                                  setConfirmacaoPendente({
                                    tipo: "promover_suplente",
                                    item,
                                  })
                                }
                                className="tap-target inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 transition hover:bg-emerald-200 disabled:opacity-50 dark:bg-emerald-500/20 dark:text-emerald-300 sm:h-8 sm:w-auto sm:gap-1 sm:px-3 sm:text-xs sm:font-semibold"
                              >
                                <Check
                                  size={ICON_SIZE.sm}
                                  strokeWidth={ICON_STROKE}
                                  aria-hidden="true"
                                />
                                <span className="hidden sm:inline">
                                  Promover
                                </span>
                              </button>
                            )}
                          {(podeRemoverAdm || podeCancelarMeuConvidado) && (
                            <button
                              type="button"
                              disabled={removendoId === item.id}
                              aria-label={`Remover ${item.apelido}`}
                              title={`Remover ${item.apelido}`}
                              onClick={() => removerInscricaoAdm(item)}
                              className="tap-target inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600 transition hover:bg-red-200 disabled:opacity-50 dark:bg-red-500/20 dark:text-red-300 sm:h-8 sm:w-auto sm:px-3 sm:text-xs sm:font-semibold"
                            >
                              <Trash2
                                size={ICON_SIZE.sm}
                                strokeWidth={ICON_STROKE}
                                className="sm:hidden"
                                aria-hidden="true"
                              />
                              <span className="hidden sm:inline">Remover</span>
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#e2e8f0]/80 pt-2 dark:border-[#1e3a6e]/80">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span
                            className={`inline-flex h-7 shrink-0 items-center rounded-full px-2.5 text-xs font-semibold sm:h-8 ${
                              item.posicao === "goleiro"
                                ? "bg-[#0066e6] text-white"
                                : "bg-[#e2e8f0]/80 text-[#334155] dark:bg-[#163161] dark:text-[#cbd5e1]"
                            }`}
                          >
                            {item.posicao === "goleiro" ? "Goleiro" : "Linha"}
                          </span>
                          {item.eh_convidado && (
                            <span className="inline-flex h-7 min-w-0 items-center rounded-full bg-indigo-100 px-2.5 text-xs font-semibold text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200 sm:h-8">
                              <span className="truncate">
                                {item.convidado_por_apelido
                                  ? `Conv. ${item.convidado_por_apelido}`
                                  : "Convidado"}
                              </span>
                            </span>
                          )}
                        </div>
                        <div className="flex shrink-0 flex-nowrap items-center gap-1.5 sm:gap-2">
                          {item.com_advertencia && (
                            <span className="inline-flex h-7 items-center rounded-full bg-amber-100 px-2.5 text-xs font-semibold text-amber-800 sm:h-8">
                              Advertência
                            </span>
                          )}
                          {Boolean(item.prazo_pagamento) &&
                            item.status_pagamento === "pendente" && (
                              <StatusPagamentoBadge
                                status="nao_pago"
                                textoCustom="Não Pagou"
                                className="h-7 border-0 sm:h-8"
                              />
                            )}
                          <span className="inline-flex h-7 items-center justify-center rounded-full bg-[#e2e8f0]/80 px-2.5 text-xs font-semibold text-[#334155] dark:bg-[#163161] dark:text-[#cbd5e1] sm:h-8 sm:min-w-[6.5rem]">
                            Suplente #{idx + 1}
                          </span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          </div>

          {/* Desistências e saídas */}
          {desistentes.length > 0 && (
            <section className="rounded-2xl border border-amber-200 bg-white p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-amber-800">
                  Desistências e remoções ({desistentes.length})
                </h2>
                {desistentes.length > 3 && (
                  <button
                    type="button"
                    onClick={() => setMostrarTodasDesistencias((v) => !v)}
                    className="text-xs font-bold text-[#0066e6] hover:underline"
                  >
                    {mostrarTodasDesistencias
                      ? "Mostrar menos"
                      : `Ver todas (${desistentes.length})`}
                  </button>
                )}
              </div>
              <ul className="divide-y divide-[#f1f5f9]">
                {(mostrarTodasDesistencias
                  ? desistentes
                  : desistentes.slice(0, 3)
                ).map((item) => {
                  const horaSaida = item.saiu_em
                    ? formatarHoraFuso(
                        item.saiu_em,
                        dadosJogo?.grupo.fuso || "America/Sao_Paulo",
                      )
                    : null;
                  return (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm text-[#1a1a2e] first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold">
                          {item.apelido}
                          {item.eh_convidado ? " (convidado)" : ""}
                        </p>
                        <p className="text-xs text-[#5a6270]">
                          {item.tipo === "titular"
                            ? "Era titular"
                            : "Era suplente"}
                          {" · "}
                          {item.situacao === "removida_adm"
                            ? "Removido pelo ADM"
                            : "Desistiu"}
                          {horaSaida ? ` às ${horaSaida}` : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                        {item.credito_gerado ? (
                          <span className="inline-flex h-7 items-center rounded-full border border-emerald-300 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-600/60 dark:bg-emerald-950/50 dark:text-emerald-200 sm:h-8">
                            {item.credito_status === "utilizado"
                              ? "Crédito usado"
                              : "Crédito próx. jogo"}
                          </span>
                        ) : item.pix_estornado ||
                          (item.situacao === "removida_adm" &&
                            item.status_pagamento === "pago" &&
                            !item.pago_com_credito) ? (
                          <span className="inline-flex h-7 items-center rounded-full bg-[#f1f5f9] px-2.5 text-xs font-semibold text-[#475569] sm:h-8">
                            Pix estornado
                          </span>
                        ) : item.pago_com_credito ? (
                          <span className="inline-flex h-7 items-center rounded-full border border-[#93c5fd] bg-[#e8f4ff] px-2.5 text-xs font-semibold text-[#0052bd] sm:h-8">
                            Crédito devolvido
                          </span>
                        ) : (
                          item.status_pagamento === "pago" && (
                            <StatusPagamentoBadge
                              status="pago"
                              className="h-7 border-0 sm:h-8"
                            />
                          )
                        )}
                        <span
                          className={`inline-flex h-7 items-center rounded-full px-2.5 text-xs font-semibold sm:h-8 ${
                            item.situacao === "removida_adm"
                              ? "bg-red-100 text-red-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {item.situacao === "removida_adm"
                            ? "Removido"
                            : "Desistiu"}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Não pagos */}
          {naoPagos.length > 0 && (
            <section className="rounded-2xl border border-red-200 bg-white p-4 sm:p-5">
              <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-red-700">
                Não pagos ({naoPagos.length})
              </h2>
              <ul className="divide-y divide-[#f1f5f9]">
                {naoPagos.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between py-2 text-sm text-[#1a1a2e] first:pt-0 last:pb-0"
                  >
                    <span className="font-medium">{item.apelido}</span>
                    <StatusPagamentoBadge status="nao_pago" />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Emergências (permissão jogo.cancelar) ou Garantia de crédito (Jogador) */}
          {["aberto", "fechado", "sorteado"].includes(jogo.status) &&
            (dadosJogo?.permissoes.podeVerEmergenciaCancelar ? (
              <section className="rounded-2xl border border-red-200 bg-white p-4 sm:p-5">
                <div className="flex flex-col gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-red-700">
                      Emergências
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#5a6270]">
                      Use apenas em caso de imprevisto (chuva, falta de
                      jogadores, falta de energia, feriado). Ao cancelar,
                      membros com Pix pago recebem crédito automático se ativo
                      nas configurações do grupo.
                    </p>
                  </div>
                  {dadosJogo?.permissoes.podeCancelarJogo ? (
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmacaoPendente({ tipo: "cancelar_jogo" })
                        }
                        className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-red-300 bg-red-50 px-4 py-2 text-xs font-bold text-red-700 transition hover:bg-red-100 dark:border-red-400/40 dark:bg-red-500/20 dark:text-red-200 dark:hover:bg-red-500/30 sm:w-auto"
                      >
                        Cancelar partida
                      </button>
                    </div>
                  ) : (
                    <div>
                      <span className="inline-flex min-h-10 w-full items-center justify-center rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 dark:border-red-400/35 dark:bg-red-500/15 dark:text-red-200 sm:w-auto">
                        Cancelar partida (disponível no dia do jogo)
                      </span>
                    </div>
                  )}
                </div>
              </section>
            ) : (dadosJogo?.grupo.credito_cancelamento_ativo ?? true) ? (
              <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-[#0066e6]">
                  Garantia de crédito
                </p>
                <p className="mt-1 text-xs text-[#5a6270]">
                  Se a partida precisar ser cancelada por algum imprevisto
                  (chuva, falta de jogadores, falta de energia, feriado), o
                  valor do seu Pix pago fica reservado automaticamente como
                  crédito para você usar no próximo jogo.
                </p>
              </section>
            ) : null)}
          </div>
        </>
      )}
    </PageContainer>
  );
}
