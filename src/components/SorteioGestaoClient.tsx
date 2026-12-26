"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeftRight,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  Lock,
  Shirt,
  Shuffle,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/src/components/ConfirmDialog";
import { CoresColetesCard } from "@/src/components/CoresColetesCard";
import { EscolherSorteioManualModal } from "@/src/components/EscolherSorteioManualModal";
import { useSelecaoGrupoSincronizada } from "@/src/components/GrupoSeletorTopo";
import {
  useGrupos,
  type GrupoContextoItem,
} from "@/src/components/GruposProvider";
import { Toast } from "@/src/components/Toast";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import {
  obterEstiloCorTime,
  obterNomeCurtoTime,
  obterNomeTime,
  type NomesTimesJogo,
} from "@/src/domain/coletes";
import {
  formatarResponsaveisPermissao,
  obterVisibilidadePapeisPermissao,
  resolverPermissoesGrupo,
  temAcessoTelaSorteio,
} from "@/src/domain/permissoes";
import { avaliarSugestaoGoleirosFixos } from "@/src/domain/sorteio/gerar";
import {
  CONFIG_SORTEIO_PADRAO,
  obterTimesAtivos,
  type SlotAlocacaoTime,
  type TimeLetra,
} from "@/src/domain/sorteio/tipos";

interface TitularItem {
  inscricaoId: string;
  membroId: string;
  apelido: string;
  posicao: "linha" | "goleiro";
  estrelas: number | null;
  ehConvidado?: boolean;
  status_pagamento: string;
}

interface SuplenteConvidadoItem {
  inscricaoId: string;
  apelido: string;
  posicao: "linha" | "goleiro";
  estrelas: number | null;
  status_pagamento: string;
}

interface AlocacaoItem {
  inscricaoId: string;
  membroId: string;
  apelido: string;
  time: SlotAlocacaoTime;
  papel: "goleiro" | "linha";
  estrelas: number | null;
  ehConvidado?: boolean;
}

interface SorteioResumoItem {
  id: string;
  versao: number;
  tipo: "automatico" | "manual";
  status: "rascunho" | "confirmado" | "desatualizado" | "substituido";
  goleiros_fixos?: boolean;
  indice_repeticao: number;
  penalidade_total: number;
  criado_em?: string;
  confirmado_em?: string | null;
}

interface DetalheSorteioGestaoCache {
  sorteio: NonNullable<SorteioGestaoResponse["sorteio"]>;
  alocacoes: AlocacaoItem[];
  validacaoDura: SorteioGestaoResponse["validacaoDura"];
  penalidades: SorteioGestaoResponse["penalidades"];
  repeticao: SorteioGestaoResponse["repeticao"];
}

interface SorteioGestaoResponse {
  jogo: { id: string; data_hora: string; status: string };
  nomesTimes?: NomesTimesJogo;
  limites?: {
    quantidadeTimes?: number;
    jogadoresLinhaPorTime: number;
    jogadoresPorTime: number;
    vagasTitulares: number;
    vagasSuplentes: number;
    vagasTotais: number;
  };
  sorteioAutomaticoLiberado?: boolean;
  sorteioAntecipadoLiberado?: boolean;
  motivoBloqueioHorario?:
    | "antes_prazo_pagamento"
    | "lista_incompleta"
    | "pagamento_pendente"
    | "suplentes_na_fila"
    | null;
  horarioPrazoPagamento?: string;
  horarioSorteioAutomatico?: string;
  dataHoraSorteioAutomatico?: string;
  qtdAutomaticos?: number;
  sorteiosAutoExtrasLiberados?: boolean;
  limiteAutomaticos?: number;
  titulares: TitularItem[];
  suplentesConvidados?: SuplenteConvidadoItem[];
  permissoes?: {
    podeGestao: boolean;
    podeLiberarIncompleto: boolean;
    podeGerarSorteio?: boolean;
    podeConfirmarOuExtras?: boolean;
    podeVerEstrelas?: boolean;
    podeEstrelasConvidado?: boolean;
    podeEditarColetes?: boolean;
    podeExcluirColetes?: boolean;
    visibilidadeTela?: {
      adm: boolean;
      fiscal: boolean;
    };
  };
  partidaIniciada?: boolean;
  sorteios?: SorteioResumoItem[];
  detalhesPorSorteio?: Record<string, DetalheSorteioGestaoCache>;
  sorteio: {
    id: string;
    versao: number;
    tipo: "automatico" | "manual";
    status: "rascunho" | "confirmado" | "desatualizado" | "substituido";
    permitir_incompleto: boolean;
    goleiros_fixos?: boolean;
    indice_repeticao: number;
    penalidade_total: number;
    justificativa_repeticao: string | null;
  } | null;
  alocacoes: AlocacaoItem[];
  validacaoDura: {
    valido: boolean;
    violacoes: Array<{ codigo: string; mensagem: string }>;
  } | null;
  penalidades: {
    total: number;
    detalhes: Array<{ codigo: string; descricao: string; pontos: number }>;
    somaPorTime: Record<TimeLetra, number>;
  } | null;
  repeticao: {
    anterior: { indicePercentual: number };
    retrasada: { indicePercentual: number };
    alerta: {
      nivel: "nenhum" | "amarelo" | "vermelho";
      mensagem: string | null;
      exigeJustificativa: boolean;
    };
  } | null;
}

const _TIMES_PADRAO: TimeLetra[] = ["A", "B", "C"];

export function SorteioGestaoClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");
  const sorteioIdQuery = searchParams.get("sorteioId");

  const { grupos: gruposCtx } = useGrupos();
  const grupos = useMemo(
    () =>
      (gruposCtx as GrupoContextoItem[]).filter((g) => {
        const perms = resolverPermissoesGrupo(g.config?.permissoes);
        return temAcessoTelaSorteio({
          papelAdm: Boolean(g.papel_adm),
          papelFiscal: Boolean(g.papel_fiscal),
          permissoes: perms,
        });
      }),
    [gruposCtx],
  );
  const [grupoId] = useSelecaoGrupoSincronizada(grupos, grupoIdQuery);
  const [dados, setDados] = useState<SorteioGestaoResponse | null>(null);
  const [carregando, setCarregando] = useState(() => grupos.length > 0);
  const [processando, setProcessando] = useState(false);
  const [gerandoSorteio, setGerandoSorteio] = useState(false);
  const [justificativa, setJustificativa] = useState("");

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTipo, setToastTipo] = useState<"sucesso" | "erro">("sucesso");
  const [avisoErro, setAvisoErro] = useState<string | null>(null);
  const [coletesAberto, setColetesAberto] = useState(false);
  const [sugerirManual, setSugerirManual] = useState(false);
  const [modalBaseManualAberto, setModalBaseManualAberto] = useState(false);
  const [manualGoleirosFixos, setManualGoleirosFixos] = useState(false);
  const [confirmarIncompletoTipo, setConfirmarIncompletoTipo] = useState<
    "automatico" | "manual" | "automatico_fixo" | "manual_fixo" | null
  >(null);
  const [excluidosPorJogo, setExcluidosPorJogo] = useState<
    Record<string, string[]>
  >({});
  const [jogadorParaTrocar, setJogadorParaTrocar] =
    useState<AlocacaoItem | null>(null);
  const [convidadosEditadosIds, setConvidadosEditadosIds] = useState<string[]>(
    [],
  );
  const [salvandoEstrelas, setSalvandoEstrelas] = useState(0);
  const estrelasSeqRef = useRef<Record<string, number>>({});
  const loadSeqRef = useRef(0);
  const acoesRef = useRef<HTMLElement | null>(null);
  const fecharToast = useCallback(() => setToastMsg(null), []);

  function mostrarErro(msg: string) {
    setToastTipo("erro");
    setToastMsg(msg);
    setAvisoErro(msg);
  }

  function mostrarSucesso(msg: string) {
    setAvisoErro(null);
    setToastTipo("sucesso");
    setToastMsg(msg);
  }

  function aplicarTravaSePartidaIniciada(codigo?: string) {
    if (codigo !== "sorteio_bloqueado_partida_iniciada") return;
    setDados((prev) => (prev ? { ...prev, partidaIniciada: true } : prev));
    if (grupoId) {
      void carregar(grupoId, dados?.sorteio?.id);
    }
  }

  const carregar = useCallback(async (idGrupo: string, sorteioId?: string) => {
    const seq = ++loadSeqRef.current;
    try {
      const resJogo = await fetch(`/api/grupos/${idGrupo}/jogo-atual`, {
        cache: "no-store",
      });
      const jsonJogo = await resJogo.json();
      if (seq !== loadSeqRef.current) return;
      if (!resJogo.ok || !jsonJogo.jogo?.id) {
        setDados(null);
        return;
      }

      const querySort = sorteioId
        ? `?sorteioId=${encodeURIComponent(sorteioId)}`
        : "";
      const resSort = await fetch(
        `/api/jogos/${jsonJogo.jogo.id}/sorteio-atual${querySort}`,
        { cache: "no-store" },
      );
      const jsonSort = await resSort.json();
      if (seq !== loadSeqRef.current) return;
      if (!resSort.ok) {
        setToastTipo("erro");
        setToastMsg(jsonSort.erro || "Erro ao carregar sorteio.");
        return;
      }
      setDados(jsonSort as SorteioGestaoResponse);
    } catch {
      if (seq !== loadSeqRef.current) return;
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      if (seq === loadSeqRef.current) {
        setCarregando(false);
      }
    }
  }, []);

  async function selecionarSorteio(sorteioId: string) {
    if (!grupoId || processando || sorteioId === dados?.sorteio?.id) return;
    const detalheEmMemoria = dados?.detalhesPorSorteio?.[sorteioId];
    if (detalheEmMemoria) {
      setAvisoErro(null);
      setDados((prev) =>
        prev
          ? {
              ...prev,
              sorteio: detalheEmMemoria.sorteio,
              alocacoes: detalheEmMemoria.alocacoes,
              validacaoDura: detalheEmMemoria.validacaoDura,
              penalidades: detalheEmMemoria.penalidades,
              repeticao: detalheEmMemoria.repeticao,
            }
          : prev,
      );
      return;
    }
    setProcessando(true);
    try {
      await carregar(grupoId, sorteioId);
    } finally {
      setProcessando(false);
    }
  }

  useEffect(() => {
    if (!grupoId) return;
    let ativo = true;
    (async () => {
      await carregar(grupoId, sorteioIdQuery || undefined);
      if (!ativo) return;
    })();
    return () => {
      ativo = false;
    };
  }, [grupoId, sorteioIdQuery, carregar]);

  async function sortearAutomatico(
    permitirIncompleto = false,
    goleirosFixos = false,
  ) {
    if (!dados?.jogo.id || processando || dados.partidaIniciada) return;
    if ((dados.qtdAutomaticos ?? 0) >= (dados.limiteAutomaticos ?? 2)) {
      setSugerirManual(true);
      return;
    }
    setProcessando(true);
    setGerandoSorteio(true);
    try {
      const res = await fetch(`/api/jogos/${dados.jogo.id}/sorteios/automatico`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          permitirIncompleto,
          goleirosFixos,
          excluirInscricaoIds: excluidosIds,
        }),
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        mostrarErro(json.erro || "Não foi possível sortear automaticamente.");
        aplicarTravaSePartidaIniciada(json.codigo);
        if (
          json.codigo !== "sorteio_antes_horario" &&
          json.codigo !== "pagamento_irregular" &&
          json.codigo !== "estrelas_ausentes" &&
          json.codigo !== "sorteio_bloqueado_partida_iniciada"
        ) {
          setSugerirManual(true);
        }
        setGerandoSorteio(false);
        setProcessando(false);
        await carregar(grupoId);
        return;
      }
      setConfirmarIncompletoTipo(null);
      setSugerirManual(false);
      setAvisoErro(null);
      const params = new URLSearchParams();
      if (grupoId) params.set("grupoId", grupoId);
      params.set("jogoId", dados.jogo.id);
      params.set("rapido", "1");
      router.push(`/times?${params.toString()}`);
    } catch {
      mostrarErro("Erro de conexão ao gerar sorteio.");
      setGerandoSorteio(false);
      setProcessando(false);
    }
  }

  async function liberarMaisDoisSorteios() {
    if (!dados?.jogo.id || dados.partidaIniciada) return;
    setProcessando(true);
    try {
      const res = await fetch(
        `/api/jogos/${dados.jogo.id}/sorteios/liberar-extras`,
        { method: "POST" },
      );
      const json = await res.json();
      if (!res.ok) {
        mostrarErro(json.erro || "Não foi possível liberar mais 2 sorteios.");
        aplicarTravaSePartidaIniciada(json.codigo);
        return;
      }
      setSugerirManual(false);
      mostrarSucesso("Mais 2 sorteios automáticos liberados (limite 4/4)!");
      await carregar(grupoId);
    } catch {
      mostrarErro("Erro de conexão ao liberar mais sorteios.");
    } finally {
      setProcessando(false);
    }
  }

  async function criarRascunhoManual(
    permitirIncompleto = false,
    copiarDeSorteioId?: string,
    goleirosFixos = false,
  ) {
    if (!dados?.jogo.id || dados.partidaIniciada) return;
    setProcessando(true);
    try {
      const res = await fetch(`/api/jogos/${dados.jogo.id}/sorteios/rascunho`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          permitirIncompleto,
          goleirosFixos,
          copiarDeSorteioId,
          excluirInscricaoIds: excluidosIds,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        mostrarErro(json.erro || "Não foi possível abrir montagem manual.");
        aplicarTravaSePartidaIniciada(json.codigo);
        return;
      }
      setModalBaseManualAberto(false);
      setSugerirManual(false);
      setAvisoErro(null);
      await carregar(grupoId, json.sorteio?.id);
    } catch {
      mostrarErro("Erro de conexão ao abrir montagem manual.");
    } finally {
      setProcessando(false);
    }
  }

  function clicarSortearAutomatico() {
    if (dados?.partidaIniciada) return;
    if (participantesSelecionados.length < vagasTitulares) {
      setConfirmarIncompletoTipo("automatico");
      return;
    }
    void sortearAutomatico(excluidosIds.length > 0, false);
  }

  function clicarMontagemManual() {
    if (dados?.partidaIniciada) return;
    setManualGoleirosFixos(false);
    if (participantesSelecionados.length < vagasTitulares) {
      setConfirmarIncompletoTipo("manual");
      return;
    }
    if ((dados?.sorteios?.length ?? 0) > 0) {
      setModalBaseManualAberto(true);
      return;
    }
    void criarRascunhoManual(excluidosIds.length > 0, undefined, false);
  }

  function clicarSortearGoleirosFixos() {
    if (dados?.partidaIniciada || !sugestaoFixosLocal.elegivel) return;
    if (!sugestaoFixosLocal.listaCompletaParaFixos) {
      setConfirmarIncompletoTipo("automatico_fixo");
      return;
    }
    void sortearAutomatico(false, true);
  }

  function clicarManualGoleirosFixos() {
    if (dados?.partidaIniciada || !sugestaoFixosLocal.elegivel) return;
    setManualGoleirosFixos(true);
    if (!sugestaoFixosLocal.listaCompletaParaFixos) {
      setConfirmarIncompletoTipo("manual_fixo");
      return;
    }
    if ((dados?.sorteios?.length ?? 0) > 0) {
      setModalBaseManualAberto(true);
      return;
    }
    void criarRascunhoManual(false, undefined, true);
  }

  async function trocarJogadores(inscricaoIdA: string, inscricaoIdB: string) {
    if (!dados?.sorteio?.id || dados.partidaIniciada) return;
    setProcessando(true);
    try {
      const res = await fetch(`/api/sorteios/${dados.sorteio.id}/alocacao`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: "trocar", inscricaoIdA, inscricaoIdB }),
      });
      const json = await res.json();
      if (!res.ok) {
        mostrarErro(json.erro || "Não foi possível trocar os jogadores.");
        aplicarTravaSePartidaIniciada(json.codigo);
        return;
      }
      setAvisoErro(null);
      setJogadorParaTrocar(null);
      setDados((prev) =>
        prev
          ? {
              ...prev,
              sorteio: json.sorteio,
              alocacoes: json.alocacoes,
              validacaoDura: json.validacaoDura,
              penalidades: json.penalidades,
              repeticao: json.repeticao,
            }
          : prev,
      );
    } catch {
      mostrarErro("Erro de conexão ao trocar jogadores.");
    } finally {
      setProcessando(false);
    }
  }

  async function moverJogador(
    inscricaoId: string,
    time: SlotAlocacaoTime | null,
    papel?: "goleiro" | "linha",
  ) {
    if (!dados?.sorteio?.id || dados.partidaIniciada) return;
    setProcessando(true);
    try {
      const res = await fetch(`/api/sorteios/${dados.sorteio.id}/alocacao`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inscricaoId, time, papel }),
      });
      const json = await res.json();
      if (!res.ok) {
        mostrarErro(json.erro || "Não foi possível mover o jogador.");
        aplicarTravaSePartidaIniciada(json.codigo);
        return;
      }
      setAvisoErro(null);
      setJogadorParaTrocar(null);
      setDados((prev) =>
        prev
          ? {
              ...prev,
              sorteio: json.sorteio,
              alocacoes: json.alocacoes,
              validacaoDura: json.validacaoDura,
              penalidades: json.penalidades,
              repeticao: json.repeticao,
            }
          : prev,
      );
    } catch {
      mostrarErro("Erro de conexão ao mover jogador.");
    } finally {
      setProcessando(false);
    }
  }

  async function confirmarSorteio() {
    if (!dados?.sorteio?.id || processando || dados.partidaIniciada) return;
    setProcessando(true);
    try {
      const res = await fetch(`/api/sorteios/${dados.sorteio.id}/confirmar`, {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          justificativaRepeticao: justificativa || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        mostrarErro(json.erro || "Não foi possível confirmar o sorteio.");
        aplicarTravaSePartidaIniciada(json.codigo);
        setProcessando(false);
        return;
      }
      setAvisoErro(null);
      const params = new URLSearchParams();
      if (grupoId) params.set("grupoId", grupoId);
      params.set("jogoId", dados.jogo.id);
      params.set("sorteioId", dados.sorteio.id);
      params.set("rapido", "1");
      router.push(`/times?${params.toString()}`);
    } catch {
      mostrarErro("Erro de conexão ao confirmar sorteio.");
      setProcessando(false);
    }
  }

  async function atualizarEstrelasConvidado(
    inscricaoId: string,
    estrelas: number | null,
  ) {
    if (dados?.partidaIniciada) return;
    const anteriorEstrelas =
      dados?.titulares.find((t) => t.inscricaoId === inscricaoId)?.estrelas ??
      dados?.suplentesConvidados?.find((s) => s.inscricaoId === inscricaoId)
        ?.estrelas ??
      null;

    const seq = (estrelasSeqRef.current[inscricaoId] ?? 0) + 1;
    estrelasSeqRef.current[inscricaoId] = seq;

    // Mantém o convidado fixo na lista durante a sessão para evitar que a tela pule ao clicar em sequência
    setConvidadosEditadosIds((prev) =>
      prev.includes(inscricaoId) ? prev : [...prev, inscricaoId],
    );

    // Atualização otimista instantânea (sem travar os outros botões nem recarregar a página inteira)
    const aplicarEstrelasLocal = (valor: number | null) => {
      setDados((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          detalhesPorSorteio: undefined,
          titulares: prev.titulares.map((t) =>
            t.inscricaoId === inscricaoId ? { ...t, estrelas: valor } : t,
          ),
          suplentesConvidados: prev.suplentesConvidados?.map((s) =>
            s.inscricaoId === inscricaoId ? { ...s, estrelas: valor } : s,
          ),
          alocacoes: prev.alocacoes.map((a) =>
            a.inscricaoId === inscricaoId ? { ...a, estrelas: valor } : a,
          ),
        };
      });
    };

    aplicarEstrelasLocal(estrelas);
    setSalvandoEstrelas((c) => c + 1);

    try {
      const res = await fetch(`/api/inscricoes/${inscricaoId}/estrelas`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ estrelas }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (estrelasSeqRef.current[inscricaoId] === seq) {
          aplicarEstrelasLocal(anteriorEstrelas);
        }
        mostrarErro(
          json.erro || "Não foi possível salvar as estrelas do convidado.",
        );
        aplicarTravaSePartidaIniciada(json.codigo);
      }
    } catch {
      if (estrelasSeqRef.current[inscricaoId] === seq) {
        aplicarEstrelasLocal(anteriorEstrelas);
      }
      mostrarErro("Erro de conexão ao salvar as estrelas do convidado.");
    } finally {
      setSalvandoEstrelas((c) => Math.max(0, c - 1));
    }
  }

  const titulares = dados?.titulares ?? [];
  const jogoAtualId = dados?.jogo.id ?? "";
  const excluidosIds = jogoAtualId ? (excluidosPorJogo[jogoAtualId] ?? []) : [];
  const excluidosSet = new Set(excluidosIds);
  const participantesSelecionados = titulares.filter(
    (t) => !excluidosSet.has(t.inscricaoId),
  );
  const suplentesConvidados = dados?.suplentesConvidados ?? [];
  const vagasTitulares = dados?.limites?.vagasTitulares ?? 15;
  const jogadoresPorTime = dados?.limites?.jogadoresPorTime ?? 5;
  const jogadoresLinhaPorTime = dados?.limites?.jogadoresLinhaPorTime ?? 4;
  const timesAtivos = obterTimesAtivos(
    dados?.limites?.quantidadeTimes ?? 3,
  );
  const sorteioAutomaticoLiberado = dados?.sorteioAutomaticoLiberado ?? false;
  const sorteioAntecipadoLiberado = Boolean(dados?.sorteioAntecipadoLiberado);
  const horarioPrazoPagamento = dados?.horarioPrazoPagamento ?? "16:00";
  const horarioSorteioAutomatico = dados?.horarioSorteioAutomatico ?? "16:30";
  const qtdAutomaticos = dados?.qtdAutomaticos ?? 0;
  const extrasLiberados = Boolean(dados?.sorteiosAutoExtrasLiberados);
  const limiteAutomaticos = dados?.limiteAutomaticos ?? (extrasLiberados ? 4 : 2);
  const cotaAutomaticoEsgotada = qtdAutomaticos >= limiteAutomaticos;
  const podeOptarMaisDois = qtdAutomaticos >= 2 && !extrasLiberados;
  const qtdGoleiros = participantesSelecionados.filter(
    (t) => t.posicao === "goleiro",
  ).length;
  const sugestaoFixosLocal = avaliarSugestaoGoleirosFixos(
    participantesSelecionados.map((t) => ({
      inscricaoId: t.inscricaoId,
      membroId: t.membroId,
      apelido: t.apelido,
      posicao: t.posicao,
      estrelas: t.estrelas,
      ehConvidado: Boolean(t.ehConvidado),
    })),
    {
      ...CONFIG_SORTEIO_PADRAO,
      quantidadeTimes: timesAtivos.length,
      jogadoresLinhaPorTime,
    },
  );
  const sorteioAtualTemFixos =
    Boolean(dados?.sorteio?.goleiros_fixos) ||
    Boolean(dados?.alocacoes.some((a) => a.time === "FIXO"));
  const capacidadeCardTime = sorteioAtualTemFixos
    ? jogadoresLinhaPorTime
    : jogadoresPorTime;
  const titularesPagamentoPendente = participantesSelecionados.filter(
    (t) => t.status_pagamento !== "pago" && t.status_pagamento !== "local",
  ).length;
  const convidadosLinhaTitularesSemEstrelas = participantesSelecionados.filter(
    (t) =>
      t.ehConvidado &&
      t.posicao === "linha" &&
      (t.estrelas === null || convidadosEditadosIds.includes(t.inscricaoId)),
  );

  function alternarParticipanteSorteio(inscricaoId: string) {
    if (!jogoAtualId || dados?.partidaIniciada) return;
    setExcluidosPorJogo((prev) => {
      const atual = prev[jogoAtualId] ?? [];
      const existe = atual.includes(inscricaoId);
      const proximo = existe
        ? atual.filter((id) => id !== inscricaoId)
        : [...atual, inscricaoId];
      return { ...prev, [jogoAtualId]: proximo };
    });
  }

  function restaurarParticipantesSorteio() {
    if (!jogoAtualId) return;
    setExcluidosPorJogo((prev) => ({ ...prev, [jogoAtualId]: [] }));
  }
  const convidadosLinhaSuplentesSemEstrelas = suplentesConvidados.filter(
    (s) =>
      s.posicao === "linha" &&
      (s.estrelas === null || convidadosEditadosIds.includes(s.inscricaoId)),
  );
  const convidadosTitularesSemEstrelas = convidadosLinhaTitularesSemEstrelas.filter(
    (t) => t.estrelas === null,
  ).length;
  const partidaIniciada = Boolean(dados?.partidaIniciada);
  const permsApi = dados?.permissoes;
  const podeGestaoTela = Boolean(permsApi?.podeGestao);
  const podeGerarSorteio = Boolean(permsApi?.podeGerarSorteio ?? podeGestaoTela);
  const podeConfirmarOuExtras = Boolean(
    permsApi?.podeConfirmarOuExtras ?? podeGestaoTela,
  );
  const podeVerEstrelas = Boolean(
    permsApi?.podeVerEstrelas ?? podeGestaoTela,
  );
  const podeEstrelasConvidado = Boolean(
    permsApi?.podeEstrelasConvidado ?? podeGestaoTela,
  );
  const podeEditarColetes = Boolean(
    permsApi?.podeEditarColetes ?? podeGestaoTela,
  );
  const podeExcluirColetes = Boolean(
    permsApi?.podeExcluirColetes ?? podeEditarColetes,
  );
  const apenasColetes =
    podeEditarColetes && !podeGerarSorteio && !podeEstrelasConvidado;
  const grupoSelecionado = useMemo(
    () => grupos.find((g) => g.id === grupoId) ?? null,
    [grupos, grupoId],
  );
  const visibilidadeSorteio = useMemo(
    () =>
      permsApi?.visibilidadeTela ??
      obterVisibilidadePapeisPermissao(
        resolverPermissoesGrupo(grupoSelecionado?.config?.permissoes),
        "sorteio.gerenciar",
      ),
    [permsApi?.visibilidadeTela, grupoSelecionado],
  );
  const labelVisibilidadeSorteio =
    visibilidadeSorteio.adm && visibilidadeSorteio.fiscal
      ? "ADM · Fiscal"
      : visibilidadeSorteio.adm
        ? "ADM"
        : "Superadmin";
  const textoResponsaveisSorteio = formatarResponsaveisPermissao(
    visibilidadeSorteio,
  );
  const textoResponsaveisSorteioMaiusculo = formatarResponsaveisPermissao(
    visibilidadeSorteio,
    { fiscalMaiusculo: true },
  );
  const verboPodemSortear =
    visibilidadeSorteio.adm && visibilidadeSorteio.fiscal
      ? "já podem"
      : "já pode";
  const alocadosMap = new Map(
    (dados?.alocacoes ?? []).map((a) => [a.inscricaoId, a]),
  );
  const modoEdicaoManual = Boolean(
    !partidaIniciada &&
      podeGerarSorteio &&
      dados?.sorteio &&
      dados.sorteio.tipo === "manual" &&
      dados.sorteio.status !== "confirmado",
  );
  const titularesNaoAlocados = titulares.filter(
    (t) => !alocadosMap.has(t.inscricaoId),
  );

  async function finalizarEdicaoManual() {
    if (!dados?.sorteio?.id || partidaIniciada) return;
    setProcessando(true);
    try {
      const res = await fetch(
        `/api/sorteios/${dados.sorteio.id}/finalizar-manual`,
        { method: "POST" },
      );
      const json = await res.json();
      if (!res.ok) {
        mostrarErro(json.erro || "Não foi possível finalizar a edição manual.");
        aplicarTravaSePartidaIniciada(json.codigo);
        return;
      }
      setAvisoErro(null);
      router.push(
        grupoId ? `/times?grupoId=${encodeURIComponent(grupoId)}` : "/times",
      );
    } catch {
      mostrarErro("Erro de conexão ao finalizar edição manual.");
    } finally {
      setProcessando(false);
    }
  }

  return (
    <div className="space-y-6">
      <Toast
        mensagem={toastMsg}
        tipo={toastTipo}
        duracaoMs={toastTipo === "erro" ? 10000 : 5000}
        onFechar={fecharToast}
      />

      <EscolherSorteioManualModal
        aberto={modalBaseManualAberto}
        sorteios={dados?.sorteios ?? []}
        sorteioAtualId={dados?.sorteio?.id}
        processando={processando}
        onEscolher={(idBase) => {
          const vagasModo = manualGoleirosFixos
            ? 2 + timesAtivos.length * jogadoresLinhaPorTime
            : vagasTitulares;
          void criarRascunhoManual(
            participantesSelecionados.length < vagasModo,
            idBase,
            manualGoleirosFixos,
          );
        }}
        onFechar={() => setModalBaseManualAberto(false)}
      />

      <ConfirmDialog
        aberto={confirmarIncompletoTipo !== null}
        titulo={
          confirmarIncompletoTipo === "automatico" ||
          confirmarIncompletoTipo === "automatico_fixo"
            ? "Sortear automaticamente com lista ajustada?"
            : "Montar times manualmente com lista ajustada?"
        }
        descricao={
          confirmarIncompletoTipo === "automatico_fixo"
            ? `Serão mantidos 2 goleiros fixos e sorteados ${sugestaoFixosLocal.totalLinha}/${timesAtivos.length * jogadoresLinhaPorTime} jogadores de linha em ${timesAtivos.length} times.`
            : confirmarIncompletoTipo === "manual_fixo"
              ? `Serão mantidos 2 goleiros fixos e ${sugestaoFixosLocal.totalLinha}/${timesAtivos.length * jogadoresLinhaPorTime} jogadores de linha na montagem manual.`
              : confirmarIncompletoTipo === "automatico"
                ? `Serão sorteados ${participantesSelecionados.length}/${vagasTitulares} participantes${excluidosIds.length > 0 ? ` (${excluidosIds.length} ausente(s) retirado(s))` : ""} de forma equilibrada entre os ${timesAtivos.length} times.`
                : `Serão incluídos ${participantesSelecionados.length}/${vagasTitulares} participantes${excluidosIds.length > 0 ? ` (${excluidosIds.length} ausente(s) retirado(s))` : ""}. Deseja iniciar a montagem manual?`
        }
        labelConfirmar={
          confirmarIncompletoTipo === "automatico" ||
          confirmarIncompletoTipo === "automatico_fixo"
            ? "Sim, realizar sorteio"
            : "Sim, iniciar montagem manual"
        }
        variante="primario"
        processando={processando}
        onCancelar={() => setConfirmarIncompletoTipo(null)}
        onConfirmar={() => {
          const tipo = confirmarIncompletoTipo;
          setConfirmarIncompletoTipo(null);
          if (tipo === "automatico") {
            void sortearAutomatico(true, false);
          } else if (tipo === "automatico_fixo") {
            void sortearAutomatico(true, true);
          } else if (tipo === "manual") {
            if ((dados?.sorteios?.length ?? 0) > 0) {
              setModalBaseManualAberto(true);
            } else {
              void criarRascunhoManual(true, undefined, false);
            }
          } else if (tipo === "manual_fixo") {
            if ((dados?.sorteios?.length ?? 0) > 0) {
              setModalBaseManualAberto(true);
            } else {
              void criarRascunhoManual(true, undefined, true);
            }
          }
        }}
      />

      {jogadorParaTrocar && dados && !partidaIniciada && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-troca"
        >
          <div className="max-h-[85vh] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2
                  id="titulo-modal-troca"
                  className="text-base font-extrabold text-[#1a1a2e]"
                >
                  Trocar {jogadorParaTrocar.apelido}
                </h2>
                <p className="mt-0.5 text-xs text-[#5a6270]">
                  {jogadorParaTrocar.time === "FIXO"
                    ? "Goleiros Fixos (★ Fixo)"
                    : obterNomeTime(jogadorParaTrocar.time, dados.nomesTimes)}
                  {podeVerEstrelas &&
                  jogadorParaTrocar.papel === "linha" &&
                  jogadorParaTrocar.estrelas
                    ? ` · ${jogadorParaTrocar.estrelas}★`
                    : ` · ${jogadorParaTrocar.papel}`}
                  {" · "}Toque em quem vai entrar no lugar:
                </p>
              </div>
              <button
                type="button"
                disabled={processando}
                onClick={() => setJogadorParaTrocar(null)}
                aria-label="Fechar"
                className="rounded-lg p-1.5 text-[#5a6270] hover:bg-[#f1f5f9]"
              >
                <X size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3">
              {timesAtivos.filter((t) => t !== jogadorParaTrocar.time).map((dest) => {
                const jogadoresDest = dados.alocacoes
                  .filter((a) => a.time === dest)
                  .sort((a, b) =>
                    a.papel === b.papel ? 0 : a.papel === "goleiro" ? -1 : 1,
                  );
                const estiloDest = obterEstiloCorTime(dest, dados.nomesTimes);
                return (
                  <div
                    key={dest}
                    className="overflow-hidden rounded-xl border border-[#e2e8f0]"
                  >
                    <div
                      className="flex items-center justify-between px-3 py-2 text-xs font-extrabold"
                      style={estiloDest}
                    >
                      <span>{obterNomeTime(dest, dados.nomesTimes)}</span>
                      {podeVerEstrelas && (
                        <span>
                          {dados.penalidades?.somaPorTime[dest] ?? 0} ★
                        </span>
                      )}
                    </div>
                    {jogadoresDest.length === 0 ? (
                      <p className="px-3 py-2 text-xs text-[#5a6270]">
                        Time vazio
                      </p>
                    ) : (
                      <ul className="divide-y divide-[#f1f5f9] bg-white">
                        {jogadoresDest.map((alvo) => (
                          <li key={alvo.inscricaoId}>
                            <button
                              type="button"
                              disabled={processando}
                              onClick={() =>
                                void trocarJogadores(
                                  jogadorParaTrocar.inscricaoId,
                                  alvo.inscricaoId,
                                )
                              }
                              className="flex w-full min-h-11 items-center justify-between gap-2 px-3 py-2 text-left text-xs transition hover:bg-[#e8f4ff] disabled:opacity-50"
                            >
                              <span className="font-bold text-[#1a1a2e]">
                                {alvo.apelido}
                                {podeVerEstrelas &&
                                alvo.papel === "linha" &&
                                alvo.estrelas
                                  ? ` (${alvo.estrelas}★)`
                                  : ""}
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-lg bg-[#e8f4ff] px-2 py-1 text-[0.6875rem] font-bold text-[#0066e6]">
                                <ArrowLeftRight size={12} aria-hidden="true" />
                                {alvo.papel === "goleiro" ? "Goleiro" : "Trocar"}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-[#e2e8f0] pt-3">
              {timesAtivos.filter((t) => t !== jogadorParaTrocar.time).map((dest) => (
                <button
                  key={dest}
                  type="button"
                  disabled={processando}
                  onClick={() =>
                    void moverJogador(
                      jogadorParaTrocar.inscricaoId,
                      dest,
                      jogadorParaTrocar.papel,
                    )
                  }
                  className="inline-flex min-h-10 items-center rounded-lg border border-[#cbd5e1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#5a6270] hover:bg-[#f1f5f9]"
                >
                  Mover → {obterNomeCurtoTime(dest, dados.nomesTimes)}
                </button>
              ))}
              {sorteioAtualTemFixos && jogadorParaTrocar.time !== "FIXO" && (
                <button
                  type="button"
                  disabled={processando}
                  onClick={() =>
                    void moverJogador(
                      jogadorParaTrocar.inscricaoId,
                      "FIXO",
                      "goleiro",
                    )
                  }
                  className="inline-flex min-h-10 items-center rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  Mover → ★ Fixo
                </button>
              )}
              <button
                type="button"
                disabled={processando}
                onClick={() =>
                  void moverJogador(jogadorParaTrocar.inscricaoId, null)
                }
                className="ml-auto inline-flex min-h-10 items-center rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
              >
                Tirar
              </button>
            </div>
          </div>
        </div>
      )}

      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
          Sorteio de times
        </h1>
        <p className="text-sm text-[#5a6270]">
          {participantesSelecionados.length}/{vagasTitulares} titulares ·{" "}
          {qtdGoleiros} goleiro(s) · {timesAtivos.length} times (1 gol +{" "}
          {jogadoresLinhaPorTime} linha)
        </p>
      </div>

      {carregando ? (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-sm text-[#5a6270]">
          Carregando...
        </div>
      ) : !dados ? (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-sm text-[#5a6270]">
          Nenhum jogo encontrado.
        </div>
      ) : !podeGestaoTela ? (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-sm text-[#5a6270]">
          Você não tem permissão para acessar a tela de sorteio neste grupo.
        </div>
      ) : (
        <>
          {modoEdicaoManual && dados.sorteio ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  disabled={processando}
                  onClick={() => void finalizarEdicaoManual()}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CheckCircle2
                    size={ICON_SIZE.sm}
                    strokeWidth={ICON_STROKE}
                    aria-hidden="true"
                  />
                  <span>Finalizar Edição Manual</span>
                </button>
              </div>

              {avisoErro && (
                <div
                  role="alert"
                  className="flex items-start justify-between gap-2 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-900"
                >
                  <span className="font-semibold">{avisoErro}</span>
                  <button
                    type="button"
                    onClick={() => setAvisoErro(null)}
                    aria-label="Fechar alerta"
                    className="shrink-0 rounded-lg p-1 text-red-700 hover:bg-red-100"
                  >
                    <X size={14} strokeWidth={ICON_STROKE} aria-hidden="true" />
                  </button>
                </div>
              )}

              {dados.validacaoDura && !dados.validacaoDura.valido && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                  {dados.validacaoDura.violacoes[0]?.mensagem}
                </div>
              )}

              {/* Card Goleiros Fixos (edição manual) */}
              {sorteioAtualTemFixos && (
                <section className="overflow-hidden rounded-2xl border border-amber-300 bg-white shadow-sm">
                  <div className="flex items-center justify-between border-b border-amber-200 bg-amber-50 px-4 py-3 text-amber-950">
                    <h2 className="text-sm font-extrabold tracking-tight">
                      🧤 Goleiros Fixos (★ Fixo) ({dados.alocacoes.filter((a) => a.time === "FIXO").length}/2)
                    </h2>
                    <span className="rounded-full bg-amber-200/80 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                      Nos 2 gols
                    </span>
                  </div>
                  <div className="p-3.5">
                    {dados.alocacoes.filter((a) => a.time === "FIXO").length === 0 ? (
                      <p className="py-2 text-center text-xs text-[#5a6270]">
                        Nenhum goleiro fixo alocado
                      </p>
                    ) : (
                      <ul className="grid gap-2 sm:grid-cols-2">
                        {dados.alocacoes
                          .filter((a) => a.time === "FIXO")
                          .map((j) => (
                            <li
                              key={j.inscricaoId}
                              className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/40 p-2.5 text-xs"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                {!partidaIniciada && podeGerarSorteio && (
                                  <button
                                    type="button"
                                    disabled={processando}
                                    aria-label={`Trocar ${j.apelido}`}
                                    title={`Trocar ${j.apelido}`}
                                    onClick={() => setJogadorParaTrocar(j)}
                                    className="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-lg border border-[#bfdbfe] bg-[#e8f4ff] text-[#0066e6] transition hover:bg-[#dbeafe] disabled:opacity-50"
                                  >
                                    <ArrowLeftRight size={14} strokeWidth={ICON_STROKE} aria-hidden="true" />
                                  </button>
                                )}
                                <span className="truncate font-bold text-[#1a1a2e]">
                                  {j.apelido}
                                </span>
                              </div>
                              <span className="shrink-0 rounded-lg border border-amber-300 bg-amber-100 px-2.5 py-1 text-[0.6875rem] font-bold uppercase text-amber-900">
                                ★ Fixo
                              </span>
                            </li>
                          ))}
                      </ul>
                    )}
                  </div>
                </section>
              )}

              {/* 3 colunas: Time A, Time B, Time C */}
              <div className={`grid gap-4 ${timesAtivos.length === 2 ? "md:grid-cols-2" : timesAtivos.length === 4 ? "md:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-3"}`}>
                {timesAtivos.map((letra) => {
                  const membrosTime = dados.alocacoes
                    .filter((a) => a.time === letra)
                    .sort((a, b) =>
                      a.papel === b.papel ? 0 : a.papel === "goleiro" ? -1 : 1,
                    );
                  const soma = dados.penalidades?.somaPorTime[letra] ?? 0;
                  const estiloCabecalho = obterEstiloCorTime(
                    letra,
                    dados.nomesTimes,
                  );
                  const pillSomaClasse =
                    estiloCabecalho.color === "#1a1a2e"
                      ? "bg-black/10"
                      : "bg-white/15";

                  return (
                    <section
                      key={letra}
                      className="overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white shadow-sm"
                    >
                      <div
                        className="flex items-center justify-between border-b px-4 py-3"
                        style={estiloCabecalho}
                      >
                        <h2 className="text-sm font-extrabold tracking-tight">
                          {obterNomeTime(letra, dados.nomesTimes)} ({membrosTime.length}/{capacidadeCardTime})
                        </h2>
                        {podeVerEstrelas && (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${pillSomaClasse}`}
                          >
                            {soma} ★
                          </span>
                        )}
                      </div>

                      <div className="p-3.5">
                        {membrosTime.length === 0 ? (
                          <p className="py-2 text-center text-xs text-[#5a6270]">
                            Vazio
                          </p>
                        ) : (
                          <ul className="space-y-2">
                            {membrosTime.map((j) => (
                              <li
                                key={j.inscricaoId}
                                className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-2.5 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex min-w-0 items-center gap-2">
                                    {!partidaIniciada && podeGerarSorteio && (
                                      <button
                                        type="button"
                                        disabled={processando}
                                        aria-label={`Trocar ${j.apelido}`}
                                        title={`Trocar ${j.apelido} com outro time`}
                                        onClick={() => setJogadorParaTrocar(j)}
                                        className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-[#bfdbfe] bg-[#e8f4ff] text-[#0066e6] transition hover:bg-[#dbeafe] disabled:opacity-50 lg:min-h-9 lg:min-w-9"
                                      >
                                        <ArrowLeftRight
                                          size={14}
                                          strokeWidth={ICON_STROKE}
                                          aria-hidden="true"
                                        />
                                      </button>
                                    )}
                                    <span className="truncate font-bold text-[#1a1a2e]">
                                      {j.apelido}
                                      {podeVerEstrelas &&
                                      j.papel === "linha" &&
                                      j.estrelas
                                        ? ` (${j.estrelas}★)`
                                        : ""}
                                    </span>
                                  </div>
                                  {partidaIniciada || !podeGerarSorteio ? (
                                    <span
                                      className={`inline-flex min-h-11 shrink-0 items-center rounded-lg px-2.5 py-1 text-xs font-bold uppercase lg:min-h-9 ${
                                        j.papel === "goleiro"
                                          ? "border border-amber-300 bg-amber-100 text-amber-900"
                                          : "bg-[#e2e8f0] text-[#1a1a2e]"
                                      }`}
                                    >
                                      {j.papel}
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={processando}
                                      onClick={() =>
                                        moverJogador(
                                          j.inscricaoId,
                                          letra,
                                          j.papel === "goleiro"
                                            ? "linha"
                                            : "goleiro",
                                        )
                                      }
                                      className={`inline-flex min-h-11 shrink-0 items-center rounded-lg px-2.5 py-1 text-xs font-bold uppercase lg:min-h-9 ${
                                        j.papel === "goleiro"
                                          ? "border border-amber-300 bg-amber-100 text-amber-900"
                                          : "bg-[#e2e8f0] text-[#1a1a2e]"
                                      }`}
                                    >
                                      {j.papel}
                                    </button>
                                  )}
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </section>
                  );
                })}
              </div>

              {titularesNaoAlocados.length > 0 && (
                <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4">
                  <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#5a6270]">
                    Faltam alocar ({titularesNaoAlocados.length})
                  </h2>
                  <ul className="divide-y divide-[#f1f5f9]">
                    {titularesNaoAlocados.map((t) => (
                      <li
                        key={t.inscricaoId}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                      >
                        <div className="text-xs">
                          <span className="font-bold text-[#1a1a2e]">
                            {t.apelido}
                          </span>{" "}
                          <span className="capitalize text-[#5a6270]">
                            · {t.posicao}
                            {podeVerEstrelas &&
                            t.posicao !== "goleiro" &&
                            t.estrelas
                              ? ` · ${t.estrelas}★`
                              : ""}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {sorteioAtualTemFixos && (
                            <button
                              type="button"
                              disabled={processando}
                              onClick={() =>
                                moverJogador(t.inscricaoId, "FIXO", "goleiro")
                              }
                              className="inline-flex min-h-10 items-center justify-center rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-900 transition hover:bg-amber-100"
                            >
                              Fixo
                            </button>
                          )}
                          {timesAtivos.map((letra) => (
                            <button
                              key={letra}
                              type="button"
                              disabled={processando}
                              onClick={() => moverJogador(t.inscricaoId, letra)}
                              className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-[#cbd5e1] bg-white px-3 py-1.5 text-xs font-bold text-[#1a1a2e] transition hover:bg-[#f4f7fc]"
                            >
                              {letra}
                            </button>
                          ))}
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  disabled={processando}
                  onClick={() => void finalizarEdicaoManual()}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-6 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CheckCircle2
                    size={ICON_SIZE.sm}
                    strokeWidth={ICON_STROKE}
                    aria-hidden="true"
                  />
                  <span>Finalizar Edição Manual</span>
                </button>
              </div>
            </>
          ) : (
            <>
              {/* Barra de ações */}
          {partidaIniciada ? (
            <section className="flex items-center gap-2.5 rounded-2xl border border-[#cbd5e1] bg-[#f8fafc] px-4 py-3.5 text-xs font-semibold text-[#475569]">
              <Lock
                size={ICON_SIZE.sm}
                strokeWidth={ICON_STROKE}
                className="shrink-0 text-[#0066e6]"
                aria-hidden="true"
              />
              <span>
                Partida já iniciada — a tela de sorteio está bloqueada apenas
                para visualização.
              </span>
            </section>
          ) : (
          <section
            ref={acoesRef}
            className="space-y-3 rounded-2xl border border-[#e2e8f0] bg-white p-4"
          >
            <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:items-center">
              {podeGerarSorteio &&
                (!cotaAutomaticoEsgotada ? (
                <button
                  type="button"
                  disabled={
                    processando ||
                    salvandoEstrelas > 0 ||
                    participantesSelecionados.length < timesAtivos.length * 2
                  }
                  onClick={clicarSortearAutomatico}
                  className="col-span-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0066e6] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-50 sm:w-auto"
                >
                  {gerandoSorteio ? (
                    <>
                      <Bot
                        size={ICON_SIZE.sm}
                        strokeWidth={ICON_STROKE}
                        className="animate-bounce"
                        aria-hidden="true"
                      />
                      <span>IA sorteando times...</span>
                    </>
                  ) : (
                    <>
                      <Bot
                        size={ICON_SIZE.sm}
                        strokeWidth={ICON_STROKE}
                        aria-hidden="true"
                      />
                      <span>
                        {dados.sorteio
                          ? `Gerar novo sorteio (${qtdAutomaticos}/${limiteAutomaticos})`
                          : participantesSelecionados.length < vagasTitulares
                            ? `Sorteio automático (${participantesSelecionados.length}/${vagasTitulares})`
                            : "Realizar sorteio automático"}
                      </span>
                    </>
                  )}
                </button>
              ) : podeOptarMaisDois && podeConfirmarOuExtras ? (
                <button
                  type="button"
                  disabled={processando}
                  onClick={() => void liberarMaisDoisSorteios()}
                  className="col-span-2 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#0066e6] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-50 sm:w-auto"
                >
                  Liberar +2 sorteios
                </button>
              ) : (
                <span className="col-span-2 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#f1f5f9] px-3.5 py-2 text-xs font-bold text-[#5a6270] sm:w-auto">
                  Automático esgotado ({limiteAutomaticos}/{limiteAutomaticos})
                </span>
              ))}

              {podeGerarSorteio && (
              <button
                type="button"
                disabled={processando || participantesSelecionados.length === 0}
                onClick={clicarMontagemManual}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#cbd5e1] bg-white px-4 py-2.5 text-xs font-bold text-[#1a1a2e] transition hover:bg-[#f4f7fc] disabled:opacity-50 sm:w-auto"
              >
                {participantesSelecionados.length < vagasTitulares
                  ? `Montagem manual (${participantesSelecionados.length}/${vagasTitulares})`
                  : "Montagem manual"}
              </button>
              )}

              {podeEditarColetes && !apenasColetes && (
              <button
                type="button"
                aria-expanded={coletesAberto}
                onClick={() => setColetesAberto((v) => !v)}
                className={`inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition sm:ml-auto sm:w-auto ${
                  coletesAberto
                    ? "border-[#0066e6] bg-[#e8f4ff] text-[#0066e6]"
                    : "border-[#e2e8f0] bg-[#f8fafc] text-[#0066e6] hover:border-[#cbd5e1] hover:bg-[#e8f4ff]"
                }`}
              >
                <Shirt size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
                <span>Cores de coletes</span>
                {coletesAberto ? (
                  <ChevronUp size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
                ) : (
                  <ChevronDown size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
                )}
              </button>
              )}
            </div>

            {podeGerarSorteio && !sorteioAutomaticoLiberado && (
              <p className="text-xs font-medium text-[#5a6270]">
                Sorteio automático sozinho às {horarioSorteioAutomatico} com a lista completa ({vagasTitulares}/{vagasTitulares}); {textoResponsaveisSorteio} {verboPodemSortear} sortear manualmente.
              </p>
            )}

            {podeGerarSorteio && sorteioAntecipadoLiberado && !cotaAutomaticoEsgotada && (
              <p className="text-xs font-medium text-emerald-700">
                Liberado antecipadamente (todos pagos, sem suplentes).
              </p>
            )}

            {podeGerarSorteio && sugestaoFixosLocal.elegivel && (
              <div className="space-y-2.5 rounded-xl border border-amber-300 bg-amber-50/80 p-3.5 dark:border-amber-400/40 dark:bg-amber-500/15">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-amber-950 dark:text-amber-100">
                      ★ Sugestão: 2 Goleiros Fixos ({timesAtivos.length} times de {jogadoresLinhaPorTime} linha)
                    </p>
                    <p className="mt-0.5 text-[11px] text-amber-900/90 dark:text-amber-200/90">
                      2 goleiros ficam fixos nos gols e a IA sorteia apenas os {sugestaoFixosLocal.totalLinha} jogadores de linha.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!cotaAutomaticoEsgotada && (
                    <button
                      type="button"
                      disabled={processando || salvandoEstrelas > 0}
                      onClick={clicarSortearGoleirosFixos}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-amber-700 disabled:opacity-50"
                    >
                      <Bot size={14} strokeWidth={ICON_STROKE} aria-hidden="true" />
                      <span>
                        Sortear só linha ({timesAtivos.length}×{jogadoresLinhaPorTime})
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={processando}
                    onClick={clicarManualGoleirosFixos}
                    className="inline-flex min-h-10 items-center rounded-xl border border-amber-400 bg-white px-3.5 py-2 text-xs font-bold text-amber-950 transition hover:bg-amber-100 disabled:opacity-50 dark:bg-[#08183a] dark:text-amber-100"
                  >
                    Manual c/ fixos
                  </button>
                </div>
              </div>
            )}

            {sugerirManual && !cotaAutomaticoEsgotada && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-950">
                <span className="font-semibold">
                  Use a montagem manual para concluir.
                </span>
                <button
                  type="button"
                  disabled={processando}
                  onClick={() => setSugerirManual(false)}
                  aria-label="Fechar"
                  className="rounded p-1 text-amber-800 hover:bg-amber-100"
                >
                  <X size={14} strokeWidth={ICON_STROKE} aria-hidden="true" />
                </button>
              </div>
            )}

            {titularesPagamentoPendente > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900 dark:border-red-400/40 dark:bg-red-500/20 dark:text-red-100">
                <span className="font-semibold">
                  Há {titularesPagamentoPendente} titular(es) com pagamento pendente ou contestado.
                </span>
                <Link
                  href={`/gestao/financeiro${grupoId ? `?grupoId=${grupoId}` : ""}`}
                  className="font-bold text-red-800 underline hover:text-red-950 dark:text-red-200 dark:hover:text-white"
                >
                  Financeiro →
                </Link>
              </div>
            )}

            {avisoErro && (
              <div
                role="alert"
                className="flex items-start justify-between gap-2 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-900"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle
                    size={ICON_SIZE.sm}
                    strokeWidth={ICON_STROKE}
                    className="mt-0.5 shrink-0 text-red-600"
                    aria-hidden="true"
                  />
                  <span className="font-semibold leading-relaxed">{avisoErro}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setAvisoErro(null)}
                  aria-label="Fechar alerta"
                  className="shrink-0 rounded-lg p-1 text-red-700 transition hover:bg-red-100"
                >
                  <X size={14} strokeWidth={ICON_STROKE} aria-hidden="true" />
                </button>
              </div>
            )}
          </section>
          )}

          {!partidaIniciada && podeEditarColetes && (coletesAberto || apenasColetes) && grupoId && (
            <CoresColetesCard
              grupoId={grupoId}
              podeGerenciar={podeEditarColetes}
              podeExcluir={podeExcluirColetes}
            />
          )}

          {!partidaIniciada && titulares.length > 0 && (
            <section className="space-y-3 rounded-2xl border border-[#e2e8f0] bg-white p-4">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#1a1a2e]">
                    Participantes do sorteio ({participantesSelecionados.length}/{titulares.length})
                  </h2>
                  <span
                    title="Papéis com acesso a esta tela pelas permissões do grupo"
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#e2e8f0] bg-[#f8fafc] px-2.5 py-0.5 text-[11px] font-semibold text-[#5a6270]"
                  >
                    <Eye
                      size={12}
                      strokeWidth={ICON_STROKE}
                      aria-hidden="true"
                    />
                    <span>{labelVisibilidadeSorteio}</span>
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-[#5a6270]">
                    Desmarque quem faltou ou desistiu na hora para sortear apenas os presentes.
                  </p>
                  {podeGerarSorteio && excluidosIds.length > 0 && (
                    <button
                      type="button"
                      onClick={restaurarParticipantesSorteio}
                      className="inline-flex min-h-9 items-center rounded-lg border border-[#cbd5e1] bg-[#f8fafc] px-2.5 py-1 text-xs font-bold text-[#0066e6] transition hover:bg-[#e8f4ff]"
                    >
                      Restaurar todos
                    </button>
                  )}
                </div>
              </div>

              <ul className="divide-y divide-[#f1f5f9]">
                {titulares.map((t) => {
                  const marcado = !excluidosSet.has(t.inscricaoId);
                  const pagamentoIrregular =
                    t.status_pagamento !== "pago" &&
                    t.status_pagamento !== "local";
                  return (
                    <li key={t.inscricaoId}>
                      <button
                        type="button"
                        disabled={processando || !podeGerarSorteio}
                        aria-pressed={marcado}
                        onClick={() =>
                          alternarParticipanteSorteio(t.inscricaoId)
                        }
                        className="flex min-h-11 w-full items-center justify-between gap-2.5 py-2 text-left text-xs transition hover:opacity-90 disabled:opacity-50"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                              marcado
                                ? "border-[#0066e6] bg-[#0066e6] text-white"
                                : "border-[#cbd5e1] bg-white text-transparent dark:bg-[#08183a]"
                            }`}
                          >
                            <Check
                              size={13}
                              strokeWidth={2.5}
                              aria-hidden="true"
                            />
                          </span>
                          <div className="min-w-0">
                            <span
                              className={`block truncate font-bold ${
                                marcado
                                  ? "text-[#1a1a2e]"
                                  : "text-[#5a6270] line-through"
                              }`}
                            >
                              {t.apelido}
                            </span>
                            <span className="text-[11px] text-[#5a6270]">
                              {t.posicao === "goleiro"
                                ? "Goleiro"
                                : podeVerEstrelas
                                  ? t.estrelas
                                    ? `Linha · ${t.estrelas}★`
                                    : "Linha · Sem ★"
                                  : "Linha"}
                              {t.ehConvidado ? " · Convidado" : ""}
                              {pagamentoIrregular ? " · Pgto pendente" : ""}
                            </span>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            marcado
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-[#f1f5f9] text-[#5a6270]"
                          }`}
                        >
                          {marcado ? "Presente" : "Fora"}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Estrelas de convidados pendentes (apenas quando faltar definir) */}
          {!partidaIniciada &&
            podeEstrelasConvidado &&
            (convidadosLinhaTitularesSemEstrelas.length > 0 ||
              convidadosLinhaSuplentesSemEstrelas.length > 0) && (
            <section className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#1a1a2e]">
                    Estrelas de convidados pendentes
                  </h2>
                  <p className="text-xs text-[#5a6270]">
                    Defina a nota (1★ a 5★) de quem está sem estrelas.
                  </p>
                </div>
                {convidadosTitularesSemEstrelas > 0 ? (
                  <span className="rounded-full bg-amber-200 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                    {convidadosTitularesSemEstrelas} titular(es) sem ★
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={salvandoEstrelas > 0}
                    onClick={() => {
                      setConvidadosEditadosIds([]);
                      acoesRef.current?.scrollIntoView({
                        behavior: "smooth",
                        block: "center",
                      });
                    }}
                    className="inline-flex min-h-9 items-center rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {salvandoEstrelas > 0
                      ? "Salvando..."
                      : "Concluir e ocultar ✓"}
                  </button>
                )}
              </div>

              <ul className="divide-y divide-[#e2e8f0]">
                {[
                  ...convidadosLinhaTitularesSemEstrelas.map((c) => ({
                    ...c,
                    etiqueta: "Titular",
                  })),
                  ...convidadosLinhaSuplentesSemEstrelas.map((c) => ({
                    ...c,
                    etiqueta: "Suplente",
                  })),
                ].map((conv) => (
                  <li
                    key={conv.inscricaoId}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-bold text-[#1a1a2e]">
                        {conv.apelido}
                      </span>
                      <span className="rounded-md bg-indigo-100 px-1.5 py-0.5 text-xs font-bold text-indigo-800">
                        Convidado · {conv.etiqueta}
                      </span>
                      {conv.estrelas === null && (
                        <span className="rounded-md bg-red-100 px-1.5 py-0.5 text-xs font-bold text-red-700">
                          Sem ★
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((nota) => (
                        <button
                          key={nota}
                          type="button"
                          onClick={() =>
                            void atualizarEstrelasConvidado(
                              conv.inscricaoId,
                              nota,
                            )
                          }
                          className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
                            conv.estrelas === nota
                              ? "border-[#0066e6] bg-[#0066e6] text-white"
                              : "border-[#cbd5e1] bg-white text-[#1a1a2e] hover:bg-[#f4f7fc]"
                          }`}
                        >
                          {nota}★
                        </button>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>

              {convidadosTitularesSemEstrelas === 0 &&
                convidadosLinhaSuplentesSemEstrelas.every(
                  (s) => s.estrelas !== null,
                ) && (
                  <div className="flex justify-center pt-1">
                    <button
                      type="button"
                      disabled={salvandoEstrelas > 0}
                      onClick={() => {
                        setConvidadosEditadosIds([]);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="inline-flex min-h-11 items-center rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {salvandoEstrelas > 0
                        ? "Salvando..."
                        : "Concluir e ocultar ✓"}
                    </button>
                  </div>
                )}
            </section>
          )}

          {dados.sorteios && dados.sorteios.length > 0 && (() => {
            const sorteiosAuto = dados.sorteios.filter(
              (s) => s.tipo === "automatico",
            );
            const sorteiosManuais = dados.sorteios.filter(
              (s) => s.tipo === "manual",
            );

            function renderCardSorteio(
              item: SorteioResumoItem,
              titulo: string,
              ehManual: boolean,
            ) {
              const selecionado = item.id === dados?.sorteio?.id;
              const aprovado = item.status === "confirmado";
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={processando}
                  onClick={() => void selecionarSorteio(item.id)}
                  aria-pressed={selecionado}
                  className={`group relative flex flex-col justify-between gap-3 rounded-2xl border p-4 text-left transition active:scale-[0.98] disabled:opacity-60 ${
                    selecionado
                      ? "border-[#0066e6] bg-[#e8f4ff]/70 ring-2 ring-[#0066e6]/25 dark:bg-[#0066e6]/15"
                      : "border-[#e2e8f0] bg-white hover:border-[#cbd5e1]"
                  }`}
                >
                  <div className="flex w-full items-start justify-between gap-2">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        selecionado
                          ? "bg-[#0066e6] text-white"
                          : ehManual
                            ? "bg-[#f1f5f9] text-[#021849]"
                            : "bg-[#e8f4ff] text-[#0066e6]"
                      }`}
                    >
                      {ehManual ? (
                        <SlidersHorizontal
                          size={ICON_SIZE.md}
                          strokeWidth={ICON_STROKE}
                          aria-hidden="true"
                        />
                      ) : (
                        <Shuffle
                          size={ICON_SIZE.md}
                          strokeWidth={ICON_STROKE}
                          aria-hidden="true"
                        />
                      )}
                    </span>

                    {aprovado ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[0.6875rem] font-bold text-emerald-800">
                        <CheckCircle2 size={12} aria-hidden="true" />
                        Aprovado
                      </span>
                    ) : selecionado ? (
                      <span className="rounded-full bg-[#0066e6] px-2 py-0.5 text-[0.6875rem] font-bold text-white">
                        Selecionado
                      </span>
                    ) : (
                      <span className="text-xs font-bold text-[#475569] transition group-hover:translate-x-0.5 group-hover:text-[#0066e6]">
                        →
                      </span>
                    )}
                  </div>

                  <div className="min-w-0">
                    <p className="text-sm leading-snug font-extrabold text-[#1a1a2e]">
                      {titulo}
                    </p>
                    <p className="mt-0.5 text-xs leading-snug text-[#5a6270]">
                      Rep. {item.indice_repeticao}% · Pen. {item.penalidade_total}
                    </p>
                  </div>
                </button>
              );
            }

            return (
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#5a6270]">
                    Escolha o sorteio ({dados.sorteios.length})
                  </h2>
                  <span className="text-xs text-[#5a6270]">
                    Toque em um card para abrir os times e aprovar
                  </span>
                </div>

                {sorteiosAuto.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {sorteiosAuto.map((item, idx) =>
                      renderCardSorteio(item, `Sorteio ${idx + 1}`, false),
                    )}
                  </div>
                )}

                {sorteiosManuais.length > 0 && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {sorteiosManuais.map((item, idx) =>
                      renderCardSorteio(
                        item,
                        sorteiosManuais.length > 1
                          ? `Time Montagem Manual #${idx + 1}`
                          : "Time Montagem Manual",
                        true,
                      ),
                    )}
                  </div>
                )}
              </section>
            );
          })()}

          {dados.sorteio && (
            <>
              {/* Painel de validação ao vivo */}
              <section className="space-y-3 rounded-2xl border border-[#e2e8f0] bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-[#1a1a2e]">
                      Versão #{dados.sorteio.versao} ({dados.sorteio.tipo})
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                        dados.sorteio.status === "confirmado"
                          ? "bg-[#e8f4ff] text-[#0066e6]"
                          : dados.sorteio.status === "desatualizado"
                            ? "bg-red-100 text-red-700"
                            : "bg-amber-100 text-amber-900"
                      }`}
                    >
                      {dados.sorteio.status === "rascunho"
                        ? `Aguardando aprovação (${textoResponsaveisSorteioMaiusculo})`
                        : dados.sorteio.status === "confirmado"
                          ? "Aprovado"
                          : dados.sorteio.status === "substituido"
                            ? "Não publicado"
                            : dados.sorteio.status}
                    </span>
                  </div>
                  <p className="text-xs text-[#5a6270]">
                    Repetição:{" "}
                    <strong className="text-[#1a1a2e]">
                      {dados.sorteio.indice_repeticao}%
                    </strong>{" "}
                    · Penalidade:{" "}
                    <strong className="text-[#1a1a2e]">
                      {dados.sorteio.penalidade_total}
                    </strong>
                  </p>
                </div>

                {dados.sorteio.permitir_incompleto && (
                  <p className="rounded-xl bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-800">
                    Aviso: montagem manual com times incompletos liberada pelo ADM.
                  </p>
                )}

                {dados.validacaoDura && !dados.validacaoDura.valido && (
                  <div className="space-y-1 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700">
                    <p className="font-bold">
                      Regras obrigatórias pendentes (bloqueiam confirmação):
                    </p>
                    {dados.validacaoDura.violacoes.map((v, idx) => (
                      <p key={idx}>
                        • [{v.codigo}] {v.mensagem}
                      </p>
                    ))}
                  </div>
                )}

                {podeVerEstrelas &&
                  dados.penalidades &&
                  dados.penalidades.detalhes.length > 0 && (
                  <div className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-800">
                    <p className="font-bold">Alertas de equilíbrio:</p>
                    {dados.penalidades.detalhes.map((d, idx) => (
                      <p key={idx}>
                        • [{d.codigo}] {d.descricao}
                      </p>
                    ))}
                  </div>
                )}

                {dados.repeticao?.alerta.mensagem && (
                  <div
                    className={`rounded-xl border p-3.5 text-xs ${
                      dados.repeticao.alerta.nivel === "vermelho"
                        ? "border-red-300 bg-red-50 text-red-800"
                        : "border-amber-300 bg-amber-50 text-amber-900"
                    }`}
                  >
                    <p className="font-bold">
                      {dados.repeticao.alerta.mensagem}
                    </p>
                    {!partidaIniciada && dados.repeticao.alerta.exigeJustificativa && (
                      <input
                        type="text"
                        placeholder="Informe a justificativa obrigatória para confirmar..."
                        value={justificativa}
                        onChange={(e) => setJustificativa(e.target.value)}
                        className="mt-2 block w-full rounded-xl border border-red-300 bg-white px-3 py-2 text-xs text-[#1a1a2e] outline-none"
                      />
                    )}
                  </div>
                )}

                {!partidaIniciada && (podeConfirmarOuExtras || podeGerarSorteio) && (
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  {podeConfirmarOuExtras && (
                  <button
                    type="button"
                    disabled={
                      processando ||
                      !dados.validacaoDura?.valido ||
                      dados.sorteio.status === "confirmado"
                    }
                    onClick={confirmarSorteio}
                    className="inline-flex min-h-11 items-center rounded-xl bg-[#0066e6] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-50"
                  >
                    {dados.sorteio.status === "confirmado"
                      ? "✓ Sorteio aprovado"
                      : "Aprovar sorteio"}
                  </button>
                  )}

                  {podeGerarSorteio &&
                    dados.sorteio.status !== "confirmado" &&
                    !cotaAutomaticoEsgotada && (
                    <button
                      type="button"
                      disabled={
                        processando ||
                        salvandoEstrelas > 0 ||
                        participantesSelecionados.length < timesAtivos.length * 2
                      }
                      onClick={clicarSortearAutomatico}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#cbd5e1] bg-white px-4 py-2.5 text-xs font-bold text-[#1a1a2e] transition hover:bg-[#f4f7fc] disabled:opacity-50"
                    >
                      <Bot size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
                      <span>Gerar novo sorteio ({qtdAutomaticos}/{limiteAutomaticos})</span>
                    </button>
                  )}
                </div>
                )}
              </section>

              {/* Card Goleiros Fixos (preview / rascunho) */}
              {sorteioAtualTemFixos && (
                <section className="overflow-hidden rounded-2xl border border-amber-300 bg-white shadow-sm">
                  <div className="flex items-center justify-between border-b border-amber-200 bg-amber-50 px-4 py-3 text-amber-950">
                    <h2 className="text-sm font-extrabold tracking-tight">
                      🧤 Goleiros Fixos (★ Fixo) ({dados.alocacoes.filter((a) => a.time === "FIXO").length}/2)
                    </h2>
                    <span className="rounded-full bg-amber-200/80 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                      Nos 2 gols
                    </span>
                  </div>
                  <div className="p-3.5">
                    {dados.alocacoes.filter((a) => a.time === "FIXO").length === 0 ? (
                      <p className="py-2 text-center text-xs text-[#5a6270]">
                        Nenhum goleiro fixo alocado
                      </p>
                    ) : (
                      <ul className="grid gap-2 sm:grid-cols-2">
                        {dados.alocacoes
                          .filter((a) => a.time === "FIXO")
                          .map((j) => (
                            <li
                              key={j.inscricaoId}
                              className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/40 p-2.5 text-xs"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                {!partidaIniciada && podeGerarSorteio && (
                                  <button
                                    type="button"
                                    disabled={processando}
                                    aria-label={`Trocar ${j.apelido}`}
                                    title={`Trocar ${j.apelido}`}
                                    onClick={() => setJogadorParaTrocar(j)}
                                    className="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-lg border border-[#bfdbfe] bg-[#e8f4ff] text-[#0066e6] transition hover:bg-[#dbeafe] disabled:opacity-50"
                                  >
                                    <ArrowLeftRight size={14} strokeWidth={ICON_STROKE} aria-hidden="true" />
                                  </button>
                                )}
                                <span className="truncate font-bold text-[#1a1a2e]">
                                  {j.apelido}
                                </span>
                              </div>
                              <span className="shrink-0 rounded-lg border border-amber-300 bg-amber-100 px-2.5 py-1 text-[0.6875rem] font-bold uppercase text-amber-900">
                                ★ Fixo
                              </span>
                            </li>
                          ))}
                      </ul>
                    )}
                  </div>
                </section>
              )}

              {/* 3 colunas: Time A, Time B, Time C */}
              <div className={`grid gap-4 ${timesAtivos.length === 2 ? "md:grid-cols-2" : timesAtivos.length === 4 ? "md:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-3"}`}>
                {timesAtivos.map((letra) => {
                  const membrosTime = dados.alocacoes
                    .filter((a) => a.time === letra)
                    .sort((a, b) =>
                      a.papel === b.papel ? 0 : a.papel === "goleiro" ? -1 : 1,
                    );
                  const soma = dados.penalidades?.somaPorTime[letra] ?? 0;
                  const estiloCabecalho = obterEstiloCorTime(
                    letra,
                    dados.nomesTimes,
                  );
                  const pillSomaClasse =
                    estiloCabecalho.color === "#1a1a2e"
                      ? "bg-black/10"
                      : "bg-white/15";

                  return (
                    <section
                      key={letra}
                      className="overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white shadow-sm"
                    >
                      <div
                        className="flex items-center justify-between border-b px-4 py-3"
                        style={estiloCabecalho}
                      >
                        <h2 className="text-sm font-extrabold tracking-tight">
                          {obterNomeTime(letra, dados.nomesTimes)} ({membrosTime.length}/{capacidadeCardTime})
                        </h2>
                        {podeVerEstrelas && (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${pillSomaClasse}`}
                          >
                            {soma} ★
                          </span>
                        )}
                      </div>

                      <div className="p-3.5">
                        {membrosTime.length === 0 ? (
                          <p className="py-2 text-center text-xs text-[#5a6270]">
                            Vazio
                          </p>
                        ) : (
                          <ul className="space-y-2">
                            {membrosTime.map((j) => (
                              <li
                                key={j.inscricaoId}
                                className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-2.5 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex min-w-0 items-center gap-2">
                                    {!partidaIniciada && podeGerarSorteio && (
                                      <button
                                        type="button"
                                        disabled={processando}
                                        aria-label={`Trocar ${j.apelido}`}
                                        title={`Trocar ${j.apelido} com outro time`}
                                        onClick={() => setJogadorParaTrocar(j)}
                                        className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-[#bfdbfe] bg-[#e8f4ff] text-[#0066e6] transition hover:bg-[#dbeafe] disabled:opacity-50 lg:min-h-9 lg:min-w-9"
                                      >
                                        <ArrowLeftRight
                                          size={14}
                                          strokeWidth={ICON_STROKE}
                                          aria-hidden="true"
                                        />
                                      </button>
                                    )}
                                    <span className="truncate font-bold text-[#1a1a2e]">
                                      {j.apelido}
                                      {podeVerEstrelas &&
                                      j.papel === "linha" &&
                                      j.estrelas
                                        ? ` (${j.estrelas}★)`
                                        : ""}
                                    </span>
                                  </div>
                                  {partidaIniciada || !podeGerarSorteio ? (
                                    <span
                                      className={`inline-flex min-h-11 shrink-0 items-center rounded-lg px-2.5 py-1 text-xs font-bold uppercase lg:min-h-9 ${
                                        j.papel === "goleiro"
                                          ? "border border-amber-300 bg-amber-100 text-amber-900"
                                          : "bg-[#e2e8f0] text-[#1a1a2e]"
                                      }`}
                                    >
                                      {j.papel}
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={processando}
                                      onClick={() =>
                                        moverJogador(
                                          j.inscricaoId,
                                          letra,
                                          j.papel === "goleiro"
                                            ? "linha"
                                            : "goleiro",
                                        )
                                      }
                                      className={`inline-flex min-h-11 shrink-0 items-center rounded-lg px-2.5 py-1 text-xs font-bold uppercase lg:min-h-9 ${
                                        j.papel === "goleiro"
                                          ? "border border-amber-300 bg-amber-100 text-amber-900"
                                          : "bg-[#e2e8f0] text-[#1a1a2e]"
                                      }`}
                                    >
                                      {j.papel}
                                    </button>
                                  )}
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </section>
                  );
                })}
              </div>

              {/* Lista de titulares (alocados aparecem riscados — PRD 9.7) */}
              {!partidaIniciada && (
              <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
                <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#5a6270]">
                  Titulares ({titulares.length}) — toque em A, B ou C para alocar
                </h2>
                <ul className="divide-y divide-[#f1f5f9]">
                  {titulares.map((t) => {
                    const aloc = alocadosMap.get(t.inscricaoId);
                    return (
                      <li
                        key={t.inscricaoId}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                      >
                        <div className="text-xs">
                          <span
                            className={`font-bold ${
                              aloc
                                ? "text-[#475569] line-through"
                                : "text-[#1a1a2e]"
                            }`}
                          >
                            {t.apelido}
                          </span>{" "}
                          <span className="capitalize text-[#5a6270]">
                            · {t.posicao}
                            {t.ehConvidado ? " · convidado" : ""}
                            {podeVerEstrelas && t.posicao !== "goleiro"
                              ? t.estrelas
                                ? ` · ${t.estrelas}★`
                                : " · sem ★"
                              : ""}
                            {aloc
                              ? aloc.time === "FIXO"
                                ? " · ★ Goleiro Fixo"
                                : ` · Time ${aloc.time}`
                              : ""}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {sorteioAtualTemFixos && (
                            <button
                              type="button"
                              disabled={processando}
                              onClick={() =>
                                moverJogador(t.inscricaoId, "FIXO", "goleiro")
                              }
                              className={`inline-flex min-h-11 items-center justify-center rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
                                aloc?.time === "FIXO"
                                  ? "border-amber-500 bg-amber-500 text-white"
                                  : "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                              }`}
                            >
                              Fixo
                            </button>
                          )}
                          {timesAtivos.map((letra) => (
                            <button
                              key={letra}
                              type="button"
                              disabled={processando}
                              onClick={() => moverJogador(t.inscricaoId, letra)}
                              className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                                aloc?.time === letra
                                  ? "border-[#0066e6] bg-[#0066e6] text-white"
                                  : "border-[#cbd5e1] bg-white text-[#1a1a2e] hover:bg-[#f4f7fc]"
                              }`}
                            >
                              {letra}
                            </button>
                          ))}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
              )}
            </>
          )}
            </>
          )}
        </>
      )}
    </div>
  );
}
