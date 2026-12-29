"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpDown,
  ChevronDown,
  CircleUserRound,
  Flag,
  History,
  Lock,
  Mic,
  Play,
  Shirt,
  Sun,
  Timer,
  Trophy,
  Unlock,
  Users,
  Volume2,
} from "lucide-react";
import { AppLoader } from "@/src/components/AppLoader";
import {
  calcularSegundosCorridos,
  CronometroPartidaCard,
} from "@/src/components/CronometroPartidaCard";
import { WhatsappIcon } from "@/src/components/WhatsappIcon";
import { useGrupos } from "@/src/components/GruposProvider";
import { useSelecaoGrupoSincronizada } from "@/src/components/GrupoSeletorTopo";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import {
  obterEstiloCorTime,
  obterNomeCurtoTime,
  obterNomeTime,
  type CorColete,
  type NomesTimesJogo,
} from "@/src/domain/coletes";
import {
  interpretarComandoVoz,
  partidaEncerrouPorLimiteGols,
  type ConfigPartidas,
  type LinhaClassificacao,
  type LinhaRankingJogador,
  type SlotAlocacaoTime,
  type TimeLetra,
} from "@/src/domain/partidas";
import {
  desbloquearAudio,
  tocarApitoCurto,
  tocarApitoFinal,
} from "@/src/lib/apito";
import { Toast } from "@/src/components/Toast";
import { BrasaoTime } from "@/src/components/BrasaoTime";
import { HistoricoClient } from "@/src/components/HistoricoClient";
import { PageContainer } from "@/src/components/PageContainer";
import { useDialogA11y } from "@/src/components/useDialogA11y";
import {
  resolverPermissoesGrupo,
  temVisibilidadeJogador,
} from "@/src/domain/permissoes";

interface GrupoItem {
  id: string;
  nome: string;
  papel_adm?: boolean;
  papel_fiscal?: boolean;
  config?: { permissoes?: unknown };
}

interface JogadorTime {
  inscricaoId: string;
  apelido: string;
  time: SlotAlocacaoTime;
  papel: "goleiro" | "linha";
}

interface PartidaItem {
  id: string;
  numero: number;
  time_casa: TimeLetra;
  time_visitante: TimeLetra;
  time_defensor: TimeLetra | null;
  goleiro_casa_inscricao_id?: string | null;
  goleiro_visitante_inscricao_id?: string | null;
  gols_casa: number;
  gols_visitante: number;
  status: "em_andamento" | "pausada" | "encerrada";
  duracao_segundos: number;
  limite_gols: number | null;
  segundos_acumulados: number;
  retomada_em: string | null;
  vencedor: TimeLetra | "empate" | null;
  proximo_fora: TimeLetra | null;
}

interface EventoItem {
  id: string;
  partida_id: string;
  tipo: "gol" | "gol_contra";
  time_beneficiado: TimeLetra;
  autor_apelido: string | null;
  assistencia_apelido: string | null;
  segundo_partida: number;
}

interface PartidasResponse {
  grupo: { nome: string; fuso: string };
  configPartidas: ConfigPartidas;
  vagasPorTime?: number;
  quantidadeTimes?: number;
  fimJogoPrevistoIso?: string | null;
  fimProrrogado?: boolean;
  horaFimJogoConfigurada?: string;
  coletesCores: CorColete[];
  nomesTimes: NomesTimesJogo;
  partidasDiaEncerradas?: boolean;
  partidasEncerradasEm?: string | null;
  permissoes: {
    podeControlar: boolean;
    podeReabrirDia?: boolean;
    podeUsarVoz?: boolean;
  };
  temTimesConfirmados: boolean;
  goleirosFixosSorteio?: boolean;
  goleirosFixosDisponiveis?: Array<{ inscricaoId: string; apelido: string }>;
  rankingModo?: "normal" | "anulado" | "apenas_presenca";
  jogadoresTimes: JogadorTime[];
  membrosGrupo?: Array<{
    id: string;
    apelido: string;
    posicao: "linha" | "goleiro";
  }>;
  partidaAtiva: PartidaItem | null;
  partidas: PartidaItem[];
  eventos: EventoItem[];
  sugestaoProxima: {
    time_casa: TimeLetra;
    time_visitante: TimeLetra;
    time_defensor: TimeLetra | null;
    goleiro_casa_inscricao_id?: string | null;
    goleiro_visitante_inscricao_id?: string | null;
  };
  classificacao: LinhaClassificacao[];
  ranking: Array<
    LinhaRankingJogador & {
      ehConvidado?: boolean;
      ehSubstituto?: boolean;
    }
  >;
  encerradaAutomaticamente?: {
    id: string;
    numero: number;
    vencedor: TimeLetra | "empate";
    quemSai: TimeLetra;
    quemFica: TimeLetra;
  } | null;
  whatsappResumoUrl: string;
}

function usePreferenciaBooleanaLocal(
  chave: string,
  padrao = true,
): [boolean, (valor: boolean) => void] {
  const valor = useSyncExternalStore(
    (onStoreChange) => {
      const aoAlterar = (ev: Event) => {
        if (ev instanceof StorageEvent && ev.key && ev.key !== chave) return;
        onStoreChange();
      };
      window.addEventListener("storage", aoAlterar);
      window.addEventListener(`peneira-pref:${chave}`, aoAlterar);
      return () => {
        window.removeEventListener("storage", aoAlterar);
        window.removeEventListener(`peneira-pref:${chave}`, aoAlterar);
      };
    },
    () => {
      try {
        const salvo = window.localStorage.getItem(chave);
        return salvo === null ? padrao : salvo === "1";
      } catch {
        return padrao;
      }
    },
    () => padrao,
  );

  const definir = useCallback(
    (proximo: boolean) => {
      try {
        window.localStorage.setItem(chave, proximo ? "1" : "0");
      } catch {
        // Ignora falha de escrita no storage
      }
      window.dispatchEvent(new Event(`peneira-pref:${chave}`));
    },
    [chave],
  );

  return [valor, definir];
}

function ModalIdentidadeTopo() {
  return (
    <div className="absolute -top-6 left-1/2 flex -translate-x-1/2 items-center gap-2.5 rounded-full border border-[#cbd5e1] bg-white px-4 py-1.5 shadow-lg dark:border-[#1e3a6e] dark:bg-[#071633]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo-peneira.png"
        alt="Peneira FC"
        className="h-9 w-9 shrink-0 object-contain drop-shadow-sm"
      />
      <span className="whitespace-nowrap text-sm font-black tracking-wide text-[#021849] dark:text-white">
        PENEIRA FC
      </span>
    </div>
  );
}

function ModalIdentidadeRodape() {
  return (
    <div className="select-none pt-0.5 text-center">
      <span
        aria-hidden="true"
        className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#0066e6] underline decoration-[#0066e6]/50 underline-offset-2 dark:text-[#38c6ff] dark:decoration-[#38c6ff]/50"
      >
        www.peneira-fc.app.br
      </span>
    </div>
  );
}

function obterLetrasTimes(quantidadeTimes = 3): TimeLetra[] {
  if (quantidadeTimes <= 2) return ["A", "B"];
  if (quantidadeTimes >= 4) return ["A", "B", "C", "D"];
  return ["A", "B", "C"];
}

function BolinhaCor({
  letra,
  nomesTimes,
  tamanho = "h-2.5 w-2.5",
}: {
  letra: TimeLetra;
  nomesTimes?: NomesTimesJogo | null;
  tamanho?: string;
}) {
  if (!nomesTimes?.[letra]?.nome) {
    return (
      <span
        aria-hidden="true"
        className={`inline-block shrink-0 rounded-full border border-dashed border-[#94a3b8] bg-transparent ${tamanho}`}
      />
    );
  }
  const estilo = obterEstiloCorTime(letra, nomesTimes);
  const corBolinha = ["#2563eb", "#1d4ed8", "#0066e6"].includes(
    estilo.backgroundColor.toLowerCase(),
  )
    ? "#3b82f6"
    : estilo.backgroundColor;
  return (
    <span
      aria-hidden="true"
      style={{
        backgroundColor: corBolinha,
        ...(estilo.borderColor !== "transparent"
          ? { borderColor: estilo.borderColor }
          : {}),
      }}
      className={`inline-block shrink-0 rounded-full border border-black/20 ring-1 ring-black/10 dark:border-white/80 dark:ring-white/30 ${tamanho}`}
    />
  );
}

export function PartidasClient() {
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");
  const abaQuery = searchParams.get("aba");

  const [abaAtiva, setAbaAtiva] = useState<"hoje" | "historico">(
    abaQuery === "historico" ? "historico" : "hoje",
  );
  const [qtdHistoricoVisto, setQtdHistoricoVisto] = useState(0);
  const [classificacaoExpandida, setClassificacaoExpandida] = useState(false);
  const { grupos: gruposCtx } = useGrupos();
  const grupos = gruposCtx as GrupoItem[];
  const [grupoId] = useSelecaoGrupoSincronizada(grupos, grupoIdQuery);
  const grupoAtualObj = grupos.find((g) => g.id === grupoId) ?? null;
  const ctxVis = grupoAtualObj
    ? {
        papelAdm: Boolean(grupoAtualObj.papel_adm),
        papelFiscal: Boolean(grupoAtualObj.papel_fiscal),
        permissoes: resolverPermissoesGrupo(grupoAtualObj.config?.permissoes),
      }
    : null;
  const podeVerPartidasHoje =
    !ctxVis || temVisibilidadeJogador(ctxVis, "jog.partidas");
  const podeVerHistorico =
    !ctxVis || temVisibilidadeJogador(ctxVis, "jog.historico");
  const abaEfetiva =
    !podeVerPartidasHoje && podeVerHistorico
      ? "historico"
      : abaAtiva === "historico" && !podeVerHistorico
        ? "hoje"
        : abaAtiva;
  const [jogoId, setJogoId] = useState<string | null>(null);
  const [dados, setDados] = useState<PartidasResponse | null>(null);
  const [carregando, setCarregando] = useState(() => gruposCtx.length > 0);
  const [processando, setProcessando] = useState(false);

  // Confronto ao iniciar nova partida
  const [casaNova, setCasaNova] = useState<TimeLetra>("A");
  const [visitanteNova, setVisitanteNova] = useState<TimeLetra>("B");
  const [goleiroCasaNova, setGoleiroCasaNova] = useState<string>("");
  const [goleiroVisitanteNova, setGoleiroVisitanteNova] = useState<string>("");
  const [modalRankingFixosAberto, setModalRankingFixosAberto] = useState(false);
  const [rankingModoEscolhido, setRankingModoEscolhido] = useState<
    "anulado" | "apenas_presenca" | "normal"
  >("anulado");

  // Painel de seleção de cores de coletes antes da partida
  const [coletesAberto, setColetesAberto] = useState(false);
  const [salvandoColetes, setSalvandoColetes] = useState(false);

  // Modal/painel rápido de gol e empréstimo de jogador na hora
  const [timeGolAberto, setTimeGolAberto] = useState<TimeLetra | null>(null);
  const [autorGolId, setAutorGolId] = useState("");
  const [assistGolId, setAssistGolId] = useState("");
  const [golContra, setGolContra] = useState(false);
  const [emprestadosPartidaId, setEmprestadosPartidaId] = useState<string | null>(
    null,
  );
  const [emprestadosPartida, setEmprestadosPartida] = useState<
    Partial<Record<TimeLetra, string[]>>
  >({});
  const [emprestadosPreview, setEmprestadosPreview] = useState<
    Partial<Record<TimeLetra, string[]>>
  >({});
  const [ultimoEmprestadoPorTime, setUltimoEmprestadoPorTime] = useState<
    Partial<Record<TimeLetra, string[]>>
  >({});
  const [modalEmprestimoAberto, setModalEmprestimoAberto] = useState(false);
  const [trocandoEmprestimoModal, setTrocandoEmprestimoModal] = useState(false);

  // Sinal sonoro, alerta visual e tela sempre acesa (Wake Lock) — persistidos no aparelho
  const [ouvindoVoz, setOuvindoVoz] = useState(false);
  const [somAtivo, setSomAtivo] = usePreferenciaBooleanaLocal(
    "peneira_fc_partidas_som",
    true,
  );
  const [manterTelaAtiva, setManterTelaAtiva] = usePreferenciaBooleanaLocal(
    "peneira_fc_partidas_tela_ativa",
    true,
  );
  const [alertaFimVisual, setAlertaFimVisual] = useState<{
    mensagem: string;
    motivo: "tempo_pergunta" | "tempo_resultado" | "limite_gols" | "ultimo_lance";
    mensagemResultado?: string;
  } | null>(null);
  const [aguardandoLanceFinal, setAguardandoLanceFinal] = useState(false);
  const [ultimoLanceAberto, setUltimoLanceAberto] = useState(false);
  const [ultimoLanceTime, setUltimoLanceTime] = useState<TimeLetra | null>(null);
  const [ultimoLanceAutorId, setUltimoLanceAutorId] = useState("");
  const [ultimoLanceAssistId, setUltimoLanceAssistId] = useState("");
  const [ultimoLanceGolContra, setUltimoLanceGolContra] = useState(false);
  const partidaExpiradaTratadaRef = useRef<string | null>(null);
  const lancePendenteRef = useRef(false);
  const coletesReqSeqRef = useRef(0);
  const recVozRef = useRef<{ abort?: () => void } | null>(null);

  useEffect(() => {
    lancePendenteRef.current = Boolean(timeGolAberto || ouvindoVoz || processando);
  }, [timeGolAberto, ouvindoVoz, processando]);

  // Modal de dupla confirmação para encerrar / reabrir partidas do dia
  const [modalEncerrarDiaAberto, setModalEncerrarDiaAberto] = useState(false);
  const [modalCancelarPartidaAberto, setModalCancelarPartidaAberto] =
    useState(false);
  const [modalSubstituicaoAberto, setModalSubstituicaoAberto] =
    useState(false);
  const [subTime, setSubTime] = useState<TimeLetra>("A");
  const [subSaiInscricaoId, setSubSaiInscricaoId] = useState("");
  const [subModoEntrada, setSubModoEntrada] = useState<"membro" | "convidado">(
    "membro",
  );
  const [subMembroEntrarId, setSubMembroEntrarId] = useState("");
  const [subBuscaMembro, setSubBuscaMembro] = useState("");
  const [subConvidadoNome, setSubConvidadoNome] = useState("");
  const [confirmouEncerrarDia, setConfirmouEncerrarDia] = useState(false);
  const [modalReabrirDiaAberto, setModalReabrirDiaAberto] = useState(false);
  const modalEncerrarRef = useRef<HTMLDivElement>(null);
  const cancelarEncerrarRef = useRef<HTMLButtonElement>(null);
  const modalReabrirRef = useRef<HTMLDivElement>(null);
  const cancelarReabrirRef = useRef<HTMLButtonElement>(null);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTipo, setToastTipo] = useState<"sucesso" | "erro">("sucesso");
  const fecharToast = useCallback(() => setToastMsg(null), []);
  const [prorrogandoDia, setProrrogandoDia] = useState(false);
  const [mostrarHorarioPersonalizado, setMostrarHorarioPersonalizado] =
    useState(false);
  const [horarioPersonalizado, setHorarioPersonalizado] = useState("");

  async function prorrogarTerminoDia(
    payload: { minutos: number } | { horario: string },
  ) {
    if (!jogoId || prorrogandoDia) return;
    setProrrogandoDia(true);
    try {
      const res = await fetch(`/api/jogos/${jogoId}/partidas/prorrogar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível prorrogar o término do dia.");
        return;
      }
      setDados((prev) =>
        prev
          ? {
              ...prev,
              fimJogoPrevistoIso: json.fimJogoPrevistoIso,
              fimProrrogado: true,
            }
          : prev,
      );
      setMostrarHorarioPersonalizado(false);
      setHorarioPersonalizado("");
      const fusoGrupo = dados?.grupo.fuso || "America/Sao_Paulo";
      const horaFmt = new Intl.DateTimeFormat("pt-BR", {
        timeZone: fusoGrupo,
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(json.fimJogoPrevistoIso));
      setToastTipo("sucesso");
      setToastMsg(`Término do dia prorrogado para ${horaFmt}!`);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão ao prorrogar término.");
    } finally {
      setProrrogandoDia(false);
    }
  }

  useDialogA11y({
    aberto: modalEncerrarDiaAberto,
    onFechar: () => {
      setModalEncerrarDiaAberto(false);
      setConfirmouEncerrarDia(false);
    },
    containerRef: modalEncerrarRef,
    initialFocusRef: cancelarEncerrarRef,
  });

  useDialogA11y({
    aberto: modalReabrirDiaAberto,
    onFechar: () => setModalReabrirDiaAberto(false),
    containerRef: modalReabrirRef,
    initialFocusRef: cancelarReabrirRef,
  });

  const recarregarPartidas = useCallback(
    async (idJogo: string, idGrupo?: string) => {
      try {
        const qs =
          idJogo === "atual" && idGrupo
            ? `?grupoId=${encodeURIComponent(idGrupo)}`
            : "";
        const resPart = await fetch(`/api/jogos/${idJogo}/partidas${qs}`);
        const jsonPart = (await resPart.json()) as PartidasResponse & {
          jogoId?: string;
          erro?: string;
        };
        if (!resPart.ok) {
          if (resPart.status === 404 && idJogo === "atual") {
            setJogoId(null);
            setDados(null);
            return;
          }
          setToastTipo("erro");
          setToastMsg(jsonPart.erro || "Erro ao carregar partidas.");
          return;
        }
        if (jsonPart.jogoId) {
          setJogoId(jsonPart.jogoId);
        }
        setDados(jsonPart);
        setCasaNova(jsonPart.sugestaoProxima.time_casa);
        setVisitanteNova(jsonPart.sugestaoProxima.time_visitante);
        setGoleiroCasaNova(
          jsonPart.sugestaoProxima.goleiro_casa_inscricao_id ??
            jsonPart.goleirosFixosDisponiveis?.[0]?.inscricaoId ??
            "",
        );
        setGoleiroVisitanteNova(
          jsonPart.sugestaoProxima.goleiro_visitante_inscricao_id ??
            jsonPart.goleirosFixosDisponiveis?.[1]?.inscricaoId ??
            "",
        );
      } catch {
        setToastTipo("erro");
        setToastMsg("Erro de conexão.");
      }
    },
    [],
  );

  const carregar = useCallback(
    async (idGrupo: string) => {
      try {
        await recarregarPartidas("atual", idGrupo);
      } finally {
        setCarregando(false);
      }
    },
    [recarregarPartidas],
  );

  useEffect(() => {
    if (!grupoId || !podeVerPartidasHoje) return;
    let ativo = true;
    (async () => {
      await carregar(grupoId);
      if (!ativo) return;
    })();
    return () => {
      ativo = false;
    };
  }, [grupoId, podeVerPartidasHoje, carregar]);

  // Mantém a tela acesa automaticamente (Android e iOS 16.4+) enquanto a partida estiver em andamento
  const emAndamento = dados?.partidaAtiva?.status === "em_andamento";
  useEffect(() => {
    if (!emAndamento || !manterTelaAtiva) return;
    if (typeof navigator === "undefined" || !("wakeLock" in navigator)) return;

    let cancelado = false;
    let sentinel: WakeLockSentinel | null = null;

    const solicitarWakeLock = async () => {
      try {
        if (document.visibilityState !== "visible") return;
        const wl = await navigator.wakeLock.request("screen");
        if (cancelado) {
          await wl.release().catch(() => {});
          return;
        }
        sentinel = wl;
      } catch {
        // Ignora silenciosamente se o navegador/dispositivo recusar wakeLock
      }
    };

    void solicitarWakeLock();

    const aoVoltarVisivel = () => {
      if (document.visibilityState === "visible") {
        void solicitarWakeLock();
      }
    };
    document.addEventListener("visibilitychange", aoVoltarVisivel);

    return () => {
      cancelado = true;
      document.removeEventListener("visibilitychange", aoVoltarVisivel);
      if (sentinel) {
        void sentinel.release().catch(() => {});
        sentinel = null;
      }
    };
  }, [emAndamento, manterTelaAtiva]);

  useEffect(() => {
    return () => {
      try {
        recVozRef.current?.abort?.();
      } catch {
        // ignora erro no cleanup
      }
      recVozRef.current = null;
    };
  }, []);

  // Apita e encerra automaticamente quando o tempo determinado chega ao fim
  // Usa setTimeout exato + visibilitychange para zero re-renders durante o jogo
  const partidaAtivaId = dados?.partidaAtiva?.id ?? null;
  const partidaAtivaStatus = dados?.partidaAtiva?.status ?? null;
  const partidaAtivaDuracao = dados?.partidaAtiva?.duracao_segundos ?? 0;
  const partidaAtivaAcumulados = dados?.partidaAtiva?.segundos_acumulados ?? 0;
  const partidaAtivaRetomadaEm = dados?.partidaAtiva?.retomada_em ?? null;

  useEffect(() => {
    if (
      !partidaAtivaId ||
      partidaAtivaStatus !== "em_andamento" ||
      partidaAtivaDuracao <= 0 ||
      !partidaAtivaRetomadaEm ||
      partidaExpiradaTratadaRef.current === partidaAtivaId
    ) {
      return;
    }

    const partidaAtual = dados?.partidaAtiva;
    const empatado =
      partidaAtual !== null &&
      partidaAtual !== undefined &&
      partidaAtual.gols_casa === partidaAtual.gols_visitante;
    const regraManual = dados?.configPartidas.regra_empate === "manual";
    const nomesAtuais = dados?.nomesTimes ?? {};

    let cancelado = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const tratarExpiracao = async () => {
      if (cancelado || partidaExpiradaTratadaRef.current === partidaAtivaId) {
        return;
      }
      partidaExpiradaTratadaRef.current = partidaAtivaId;
      if (somAtivo) {
        tocarApitoFinal();
      }
      // Opção 1: se o usuário já está lançando um gol (painel aberto, microfone ativo ou enviando),
      // segura o encerramento automático no banco para permitir computar o gol no estouro do tempo.
      if (lancePendenteRef.current) {
        setAguardandoLanceFinal(true);
        setToastTipo("sucesso");
        setToastMsg(
          "Tempo esgotado! Finalize o gol aberto ou clique em Encerrar agora.",
        );
        return;
      }
      if (!grupoId) return;
      try {
        const resPart = jogoId
          ? await fetch(`/api/jogos/${jogoId}/partidas`)
          : null;
        if (cancelado) return;
        if (resPart && resPart.ok) {
          const jsonPart = (await resPart.json()) as PartidasResponse;
          if (cancelado) return;
          setDados(jsonPart);
          setCasaNova(jsonPart.sugestaoProxima.time_casa);
          setVisitanteNova(jsonPart.sugestaoProxima.time_visitante);
          setGoleiroCasaNova(
            jsonPart.sugestaoProxima.goleiro_casa_inscricao_id ??
              jsonPart.goleirosFixosDisponiveis?.[0]?.inscricaoId ??
              "",
          );
          setGoleiroVisitanteNova(
            jsonPart.sugestaoProxima.goleiro_visitante_inscricao_id ??
              jsonPart.goleirosFixosDisponiveis?.[1]?.inscricaoId ??
              "",
          );

          let msgResultado = "Tempo esgotado! Partida finalizada.";
          if (empatado && regraManual) {
            msgResultado = "Tempo esgotado! Empate — escolha qual time sai.";
          } else if (jsonPart.encerradaAutomaticamente) {
            const enc = jsonPart.encerradaAutomaticamente;
            const semDefensor = enc.numero === 1 || !partidaAtual?.time_defensor;
            msgResultado =
              enc.vencedor === "empate"
                ? semDefensor
                  ? "Empate na 1ª partida! Decidam no Par ou Ímpar e escolham os times abaixo."
                  : `Empate! ${obterNomeTime(enc.quemSai, nomesAtuais)} sai, ${obterNomeTime(enc.quemFica, nomesAtuais)} fica.`
                : `Vitória do ${obterNomeTime(enc.vencedor, nomesAtuais)}!`;
          }

          if (jsonPart.permissoes.podeControlar) {
            setAlertaFimVisual({
              motivo: "tempo_pergunta",
              mensagem: "Teve gol no último lance?",
              mensagemResultado: msgResultado,
            });
            setToastTipo("sucesso");
            setToastMsg("Tempo encerrado! Confirme se houve gol no último lance.");
          } else {
            setAlertaFimVisual({
              motivo: "tempo_resultado",
              mensagem: msgResultado,
            });
            setToastTipo("sucesso");
            setToastMsg(`Fim de jogo! ${msgResultado}`);
          }
          return;
        }
      } catch {
        // Fallback: recarrega pelo método padrão
      }
      if (!cancelado) {
        await carregar(grupoId);
      }
    };

    const agendarOuDisparar = () => {
      if (cancelado) return;
      const retomadaMs = new Date(partidaAtivaRetomadaEm).getTime();
      const restanteMs = Math.max(
        0,
        (partidaAtivaDuracao - Number(partidaAtivaAcumulados)) * 1000 -
          (Date.now() - retomadaMs),
      );
      if (restanteMs <= 0) {
        void tratarExpiracao();
        return;
      }
      if (timerId) clearTimeout(timerId);
      timerId = setTimeout(() => {
        void tratarExpiracao();
      }, restanteMs + 50);
    };

    agendarOuDisparar();
    const aoVoltarTela = () => {
      if (document.visibilityState === "visible") {
        agendarOuDisparar();
      }
    };
    document.addEventListener("visibilitychange", aoVoltarTela);

    return () => {
      cancelado = true;
      if (timerId) clearTimeout(timerId);
      document.removeEventListener("visibilitychange", aoVoltarTela);
    };
  }, [
    partidaAtivaId,
    partidaAtivaStatus,
    partidaAtivaDuracao,
    partidaAtivaAcumulados,
    partidaAtivaRetomadaEm,
    somAtivo,
    dados?.partidaAtiva,
    dados?.configPartidas.regra_empate,
    dados?.nomesTimes,
    grupoId,
    jogoId,
    carregar,
  ]);

  async function atualizarCorTime(letra: TimeLetra, coleteId: string) {
    if (!jogoId || !dados) return;

    const coresAtivas = (dados.coletesCores ?? []).filter((c) => c.ativo);
    const selecionado = coresAtivas.find((c) => c.id === coleteId) ?? null;

    const mapaAnterior: NomesTimesJogo = { ...dados.nomesTimes };
    const proximoMapa: NomesTimesJogo = { ...dados.nomesTimes };
    if (selecionado) {
      proximoMapa[letra] = {
        nome: selecionado.nome,
        cor_hex: selecionado.cor_hex,
      };
    } else {
      delete proximoMapa[letra];
    }

    // Atualização otimista imediata (permite definir A, B e C em sequência sem travar a tela)
    const reqSeq = ++coletesReqSeqRef.current;
    setDados((atual) => (atual ? { ...atual, nomesTimes: proximoMapa } : atual));
    setSalvandoColetes(true);

    try {
      const res = await fetch(`/api/jogos/${jogoId}/times-cores`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          A: proximoMapa.A ?? null,
          B: proximoMapa.B ?? null,
          C: proximoMapa.C ?? null,
        }),
      });
      const json = await res.json();
      if (reqSeq !== coletesReqSeqRef.current) return;

      if (!res.ok) {
        setDados((atual) =>
          atual ? { ...atual, nomesTimes: mapaAnterior } : atual,
        );
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível alterar a cor do time.");
        return;
      }

      if (json.nomesTimes) {
        setDados((atual) =>
          atual ? { ...atual, nomesTimes: json.nomesTimes } : atual,
        );
      }
      setToastTipo("sucesso");
      setToastMsg(
        selecionado
          ? `Time ${letra} definido como Time ${selecionado.nome}.`
          : `Time ${letra} voltou ao padrão.`,
      );
    } catch {
      if (reqSeq !== coletesReqSeqRef.current) return;
      setDados((atual) =>
        atual ? { ...atual, nomesTimes: mapaAnterior } : atual,
      );
      setToastTipo("erro");
      setToastMsg("Erro de conexão ao salvar cor.");
    } finally {
      if (reqSeq === coletesReqSeqRef.current) {
        setSalvandoColetes(false);
      }
    }
  }

  function nomeGoleiroPorId(id?: string | null): string | null {
    if (!id) return null;
    const fixo = dados?.goleirosFixosDisponiveis?.find(
      (g) => g.inscricaoId === id,
    );
    if (fixo) return fixo.apelido;
    const jog = dados?.jogadoresTimes?.find((j) => j.inscricaoId === id);
    return jog?.apelido ?? null;
  }

  function inverterGoleirosPreview() {
    setGoleiroCasaNova(goleiroVisitanteNova);
    setGoleiroVisitanteNova(goleiroCasaNova);
  }

  async function inverterGoleirosPartidaAtiva() {
    if (processando || !dados?.partidaAtiva) return;
    setProcessando(true);
    try {
      const res = await fetch(`/api/partidas/${dados.partidaAtiva.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: "inverter_goleiros" }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível trocar os goleiros de lado.");
        return;
      }
      const novoCasa = json.goleiro_casa_inscricao_id as string | null;
      const novoVis = json.goleiro_visitante_inscricao_id as string | null;
      const partidaIdAtual = dados.partidaAtiva.id;
      setDados((atual) => {
        if (!atual?.partidaAtiva || atual.partidaAtiva.id !== partidaIdAtual) {
          return atual;
        }
        const atualizada: PartidaItem = {
          ...atual.partidaAtiva,
          goleiro_casa_inscricao_id: novoCasa,
          goleiro_visitante_inscricao_id: novoVis,
        };
        return {
          ...atual,
          partidaAtiva: atualizada,
          partidas: atual.partidas.map((p) =>
            p.id === partidaIdAtual ? atualizada : p,
          ),
        };
      });
      if (novoCasa) setGoleiroCasaNova(novoCasa);
      if (novoVis) setGoleiroVisitanteNova(novoVis);
      setToastTipo("sucesso");
      setToastMsg("Goleiros fixos trocados de lado!");
    } finally {
      setProcessando(false);
    }
  }

  async function executarInicioPartida(
    rankingModoOverride?: "normal" | "anulado" | "apenas_presenca",
    emprestadosOverride?: Partial<Record<TimeLetra, string[]>>,
  ) {
    if (processando || !jogoId || !dados) return;
    desbloquearAudio();
    setProcessando(true);
    try {
      const res = await fetch(`/api/jogos/${jogoId}/partidas`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          time_casa: casaNova,
          time_visitante: visitanteNova,
          time_defensor: dados.sugestaoProxima.time_defensor,
          goleiro_casa_inscricao_id:
            dados.goleirosFixosSorteio && goleiroCasaNova
              ? goleiroCasaNova
              : null,
          goleiro_visitante_inscricao_id:
            dados.goleirosFixosSorteio && goleiroVisitanteNova
              ? goleiroVisitanteNova
              : null,
          ...(rankingModoOverride ? { ranking_modo: rankingModoOverride } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível iniciar a partida.");
        return;
      }
      const novaPartida = json.partida as PartidaItem;
      const origemEmprestados = emprestadosOverride ?? emprestadosPreview;
      const emprestadosIniciais: Partial<Record<TimeLetra, string[]>> = {};
      if ((origemEmprestados[casaNova]?.length ?? 0) > 0) {
        emprestadosIniciais[casaNova] = origemEmprestados[casaNova];
      }
      if ((origemEmprestados[visitanteNova]?.length ?? 0) > 0) {
        emprestadosIniciais[visitanteNova] = origemEmprestados[visitanteNova];
      }
      setEmprestadosPartidaId(novaPartida.id);
      setEmprestadosPartida(emprestadosIniciais);
      setUltimoEmprestadoPorTime((prev) => ({
        ...prev,
        ...(emprestadosIniciais[casaNova]?.length
          ? { [casaNova]: emprestadosIniciais[casaNova] }
          : {}),
        ...(emprestadosIniciais[visitanteNova]?.length
          ? { [visitanteNova]: emprestadosIniciais[visitanteNova] }
          : {}),
      }));
      setEmprestadosPreview({});
      setModalEmprestimoAberto(false);
      setTrocandoEmprestimoModal(false);
      partidaExpiradaTratadaRef.current = null;
      setAguardandoLanceFinal(false);
      setUltimoLanceAberto(false);
      setUltimoLanceTime(null);
      setAlertaFimVisual(null);
      setColetesAberto(false);
      setModalRankingFixosAberto(false);
      setDados((atual) =>
        atual
          ? {
              ...atual,
              rankingModo: rankingModoOverride ?? atual.rankingModo,
              partidaAtiva: novaPartida,
              partidas: atual.partidas.some((p) => p.id === novaPartida.id)
                ? atual.partidas
                : [...atual.partidas, novaPartida],
            }
          : atual,
      );
      setToastTipo("sucesso");
      setToastMsg(`Partida #${novaPartida.numero} iniciada!`);
    } finally {
      setProcessando(false);
    }
  }

  async function iniciarPartida() {
    if (processando || !jogoId || !dados) return;
    if (!dados.temTimesConfirmados) {
      setToastTipo("erro");
      setToastMsg(
        "Confirme o sorteio dos times em Gestão → Sorteio antes de iniciar as partidas.",
      );
      return;
    }
    const faltamCores =
      coresAtivas.length >= 3 &&
      obterLetrasTimes(dados.quantidadeTimes).some((l) => !dados.nomesTimes?.[l]?.nome);
    if (faltamCores) {
      setColetesAberto(true);
      setToastTipo("erro");
      setToastMsg(
        "Escolha a cor dos coletes dos times antes de iniciar a partida.",
      );
      return;
    }
    if (casaNova === visitanteNova) {
      setToastTipo("erro");
      setToastMsg("Escolha dois times diferentes.");
      return;
    }
    const temIncompletoSemDefinicao =
      jogadoresForaPreview.length > 0 &&
      ((faltamCasaNova > 0 &&
        (emprestadosPreview[casaNova]?.length ?? 0) === 0) ||
        (faltamVisitanteNova > 0 &&
          (emprestadosPreview[visitanteNova]?.length ?? 0) === 0));
    if (temIncompletoSemDefinicao) {
      setTrocandoEmprestimoModal(false);
      setModalEmprestimoAberto(true);
      return;
    }
    if (dados.goleirosFixosSorteio && dados.partidas.length === 0) {
      setModalRankingFixosAberto(true);
      return;
    }
    await executarInicioPartida();
  }

  async function acaoPartida(
    acao: "pausar" | "retomar" | "encerrar" | "cancelar",
    quemSaiManual?: TimeLetra | null,
  ) {
    if (processando || !dados?.partidaAtiva) return;
    desbloquearAudio();
    setProcessando(true);
    try {
      const res = await fetch(`/api/partidas/${dados.partidaAtiva.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao, quemSaiManual }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Erro ao atualizar partida.");
        return;
      }
      setToastTipo("sucesso");
      if (acao === "cancelar") {
        setModalCancelarPartidaAberto(false);
        setAguardandoLanceFinal(false);
        setUltimoLanceAberto(false);
        setAlertaFimVisual(null);
        setTimeGolAberto(null);
        setToastMsg(
          "Partida cancelada. Escolha os times para iniciar novamente.",
        );
        if (jogoId) {
          await recarregarPartidas(jogoId);
        } else {
          await carregar(grupoId);
        }
        return;
      }
      if (acao === "encerrar") {
        const quemSai = json.decisao?.quemSai as TimeLetra | undefined;
        const quemFica = json.decisao?.quemFica as TimeLetra | undefined;
        const vencedor = json.decisao?.vencedor as
          | TimeLetra
          | "empate"
          | undefined;
        const semDefensor =
          dados.partidaAtiva.numero === 1 || !dados.partidaAtiva.time_defensor;
        setToastMsg(
          vencedor === "empate" &&
            dados.configPartidas.regra_empate === "saem_os_dois" &&
            (dados.quantidadeTimes ?? 3) >= 4
            ? "Empate! Saem os 2 times e entram os 2 times de fora."
            : vencedor === "empate" && semDefensor && !quemSaiManual
              ? "Empate na 1ª partida! Decidam no Par ou Ímpar e escolham os times abaixo."
              : vencedor === "empate" && quemSai && quemFica
                ? `Empate! ${obterNomeTime(quemSai, dados.nomesTimes)} sai, ${obterNomeTime(quemFica, dados.nomesTimes)} fica.`
                : vencedor && vencedor !== "empate"
                  ? `Vitória do ${obterNomeTime(vencedor, dados.nomesTimes)}!`
                  : "Partida encerrada!",
        );
      } else {
        const partidaIdAtual = dados.partidaAtiva.id;
        setDados((atual) => {
          if (!atual?.partidaAtiva || atual.partidaAtiva.id !== partidaIdAtual) {
            return atual;
          }
          const atualizada: PartidaItem =
            acao === "pausar"
              ? {
                  ...atual.partidaAtiva,
                  status: "pausada",
                  segundos_acumulados:
                    typeof json.segundos_acumulados === "number"
                      ? json.segundos_acumulados
                      : atual.partidaAtiva.segundos_acumulados,
                  retomada_em: null,
                }
              : {
                  ...atual.partidaAtiva,
                  status: "em_andamento",
                  retomada_em:
                    (json.retomada_em as string | undefined) ??
                    new Date().toISOString(),
                };
          return {
            ...atual,
            partidaAtiva: atualizada,
            partidas: atual.partidas.map((p) =>
              p.id === partidaIdAtual ? atualizada : p,
            ),
          };
        });
        setToastMsg(acao === "pausar" ? "Partida pausada." : "Partida retomada!");
        setTimeGolAberto(null);
        return;
      }
      setTimeGolAberto(null);
      if (jogoId) {
        await recarregarPartidas(jogoId);
      } else {
        await carregar(grupoId);
      }
    } finally {
      setProcessando(false);
    }
  }

  async function encerrarPartidasDoDia() {
    if (processando || !jogoId || !confirmouEncerrarDia) return;
    setProcessando(true);
    try {
      const res = await fetch(`/api/jogos/${jogoId}/partidas/encerrar-dia`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível encerrar as partidas do dia.");
        return;
      }
      setModalEncerrarDiaAberto(false);
      setConfirmouEncerrarDia(false);
      setAguardandoLanceFinal(false);
      setUltimoLanceAberto(false);
      setAlertaFimVisual(null);
      setDados((atual) =>
        atual
          ? {
              ...atual,
              partidasDiaEncerradas: true,
              partidasEncerradasEm:
                (json.partidas_encerradas_em as string | null) ??
                new Date().toISOString(),
              partidaAtiva: null,
            }
          : atual,
      );
      setToastTipo("sucesso");
      setToastMsg("Partidas do dia encerradas!");
      if ((json.partidasEncerradasAgora ?? 0) > 0) {
        await recarregarPartidas(jogoId);
      }
    } finally {
      setProcessando(false);
    }
  }

  async function reabrirPartidasDoDia() {
    if (processando || !jogoId) return;
    setProcessando(true);
    try {
      const res = await fetch(`/api/jogos/${jogoId}/partidas/encerrar-dia`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível reabrir as partidas do dia.");
        return;
      }
      setModalReabrirDiaAberto(false);
      setDados((atual) =>
        atual
          ? {
              ...atual,
              partidasDiaEncerradas: false,
              partidasEncerradasEm: null,
            }
          : atual,
      );
      setToastTipo("sucesso");
      setToastMsg("Partidas do dia reabertas! Já é possível iniciar novas partidas.");
    } finally {
      setProcessando(false);
    }
  }

  function abrirModalSubstituicao() {
    if (!dados) return;
    const letrasDisponiveis = obterLetrasTimes(dados.quantidadeTimes);
    const timeInicial = letrasDisponiveis.includes(casaNova)
      ? casaNova
      : (letrasDisponiveis[0] ?? "A");
    const jogsTime = (dados.jogadoresTimes ?? []).filter(
      (j) => j.time === timeInicial,
    );
    setSubTime(timeInicial);
    setSubSaiInscricaoId(jogsTime[0]?.inscricaoId ?? "");
    setSubModoEntrada("membro");
    setSubMembroEntrarId("");
    setSubBuscaMembro("");
    setSubConvidadoNome("");
    setModalSubstituicaoAberto(true);
  }

  async function confirmarSubstituicao() {
    if (processando || !jogoId || !subSaiInscricaoId) return;
    if (subModoEntrada === "membro" && !subMembroEntrarId) {
      setToastTipo("erro");
      setToastMsg("Selecione um membro cadastrado para entrar no time.");
      return;
    }
    if (subModoEntrada === "convidado" && subConvidadoNome.trim().length < 2) {
      setToastTipo("erro");
      setToastMsg("Digite o nome do convidado (mínimo 2 caracteres).");
      return;
    }
    setProcessando(true);
    try {
      const res = await fetch(
        `/api/jogos/${jogoId}/partidas/substituicao`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            time: subTime,
            inscricao_sair_id: subSaiInscricaoId,
            modo_entrada: subModoEntrada,
            membro_entrar_id:
              subModoEntrada === "membro" ? subMembroEntrarId : undefined,
            convidado_nome:
              subModoEntrada === "convidado"
                ? subConvidadoNome.trim()
                : undefined,
          }),
        },
      );
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível realizar a substituição.");
        return;
      }
      setModalSubstituicaoAberto(false);
      setToastTipo("sucesso");
      setToastMsg(
        `Substituição confirmada: ${json.apelido_entrou ?? "Jogador"} entrou no ${obterNomeTime(subTime, nomesTimes)}!`,
      );
      await recarregarPartidas(jogoId);
    } finally {
      setProcessando(false);
    }
  }

  async function registrarGol(params: {
    timeBeneficiado: TimeLetra;
    tipo: "gol" | "gol_contra";
    autorId: string | null;
    assistId: string | null;
  }) {
    if (processando || !dados?.partidaAtiva) return;
    desbloquearAudio();
    setProcessando(true);
    try {
      const segs = calcularSegundosCorridos(dados.partidaAtiva, Date.now());
      const res = await fetch(
        `/api/partidas/${dados.partidaAtiva.id}/eventos`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tipo: params.tipo,
            time_beneficiado: params.timeBeneficiado,
            autor_inscricao_id: params.autorId,
            assistencia_inscricao_id: params.assistId,
            segundo_partida: segs,
          }),
        },
      );
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível registrar o gol.");
        return;
      }
      setTimeGolAberto(null);
      setAutorGolId("");
      setAssistGolId("");
      setGolContra(false);
      const estavaAguardandoFim = aguardandoLanceFinal;
      if (estavaAguardandoFim) {
        setAguardandoLanceFinal(false);
      }
      if (json.encerradaPorLimiteGols) {
        if (somAtivo) {
          tocarApitoFinal();
        }
        const vencedor = json.decisao?.vencedor as
          | TimeLetra
          | "empate"
          | undefined;
        const msg =
          vencedor && vencedor !== "empate"
            ? `Vitória do ${obterNomeTime(vencedor, dados.nomesTimes)}!`
            : "Partida encerrada!";
        setAlertaFimVisual({ mensagem: msg, motivo: "limite_gols" });
      } else {
        setToastTipo("sucesso");
        setDados((prev) =>
          prev?.partidaAtiva
            ? {
                ...prev,
                partidaAtiva: {
                  ...prev.partidaAtiva,
                  gols_casa: json.gols_casa ?? prev.partidaAtiva.gols_casa,
                  gols_visitante:
                    json.gols_visitante ?? prev.partidaAtiva.gols_visitante,
                },
              }
            : prev,
        );
        setToastMsg(
          estavaAguardandoFim
            ? "Gol no último lance registrado! Encerrando partida..."
            : "Gol registrado!",
        );
      }
      if (jogoId) {
        await recarregarPartidas(jogoId);
      } else {
        await carregar(grupoId);
      }
    } finally {
      setProcessando(false);
    }
  }

  async function finalizarAguardandoLance() {
    if (processando || !jogoId) return;
    setProcessando(true);
    try {
      setAguardandoLanceFinal(false);
      setTimeGolAberto(null);
      await recarregarPartidas(jogoId);
      setToastTipo("sucesso");
      setToastMsg("Partida finalizada!");
    } finally {
      setProcessando(false);
    }
  }

  function abrirUltimoLance(partidaRef: PartidaItem) {
    setUltimoLanceTime(partidaRef.time_casa);
    setUltimoLanceAutorId("");
    setUltimoLanceAssistId("");
    setUltimoLanceGolContra(false);
    setUltimoLanceAberto(true);
  }

  async function registrarGolUltimoLance(partidaRef: PartidaItem) {
    if (processando || !jogoId || !dados || !ultimoLanceTime) return;
    setProcessando(true);
    try {
      const res = await fetch(`/api/partidas/${partidaRef.id}/ultimo-lance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tipo: ultimoLanceGolContra ? "gol_contra" : "gol",
          time_beneficiado: ultimoLanceTime,
          autor_inscricao_id: ultimoLanceAutorId || null,
          assistencia_inscricao_id: ultimoLanceAssistId || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível registrar o gol.");
        return;
      }
      setUltimoLanceAberto(false);
      setUltimoLanceTime(null);
      setUltimoLanceAutorId("");
      setUltimoLanceAssistId("");
      setUltimoLanceGolContra(false);

      const vencedor = json.decisao?.vencedor as TimeLetra | "empate" | undefined;
      const quemSai = json.decisao?.quemSai as TimeLetra | undefined;
      const quemFica = json.decisao?.quemFica as TimeLetra | undefined;
      const semDefensor = partidaRef.numero === 1 || !partidaRef.time_defensor;
      const msgResultado =
        vencedor === "empate"
          ? semDefensor
            ? "Empate na 1ª partida! Decidam no Par ou Ímpar e escolham os times abaixo."
            : quemSai && quemFica
              ? `Empate! ${obterNomeTime(quemSai, dados.nomesTimes)} sai, ${obterNomeTime(quemFica, dados.nomesTimes)} fica.`
              : "Empate!"
          : vencedor
            ? `Vitória do ${obterNomeTime(vencedor, dados.nomesTimes)}!`
            : "Placar atualizado!";

      setAlertaFimVisual({
        mensagem: `Gol computado na Partida #${partidaRef.numero}! ${msgResultado}`,
        motivo: "ultimo_lance",
      });
      setToastTipo("sucesso");
      setToastMsg(
        `⚽ Gol no último lance registrado (${json.gols_casa}×${json.gols_visitante})!`,
      );
      await recarregarPartidas(jogoId);
    } finally {
      setProcessando(false);
    }
  }

  function ativarVoz() {
    if (!dados?.partidaAtiva) return;
    if (!dados.permissoes.podeUsarVoz) {
      setToastTipo("erro");
      setToastMsg("Gol por voz disponível a partir do plano Pro.");
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown })
        .webkitSpeechRecognition;

    if (!SpeechRec) {
      setToastTipo("erro");
      setToastMsg("Seu navegador não suporta comando de voz.");
      return;
    }

    const rec = new SpeechRec() as {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: ((ev: { error?: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      abort?: () => void;
    };
    recVozRef.current = rec;

    rec.lang = "pt-BR";
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    setOuvindoVoz(true);
    rec.onresult = (ev) => {
      const frase = ev.results?.[0]?.[0]?.transcript ?? "";
      if (!dados.partidaAtiva) return;
      const emprestadosCasa = new Set(
        emprestadosPartidaId === dados.partidaAtiva.id
          ? (emprestadosPartida[dados.partidaAtiva.time_casa] ?? [])
          : [],
      );
      const emprestadosVis = new Set(
        emprestadosPartidaId === dados.partidaAtiva.id
          ? (emprestadosPartida[dados.partidaAtiva.time_visitante] ?? [])
          : [],
      );
      const emQuadra = dados.jogadoresTimes
        .filter(
          (j) =>
            j.time === dados.partidaAtiva!.time_casa ||
            j.time === dados.partidaAtiva!.time_visitante ||
            j.inscricaoId === dados.partidaAtiva!.goleiro_casa_inscricao_id ||
            j.inscricaoId ===
              dados.partidaAtiva!.goleiro_visitante_inscricao_id ||
            emprestadosCasa.has(j.inscricaoId) ||
            emprestadosVis.has(j.inscricaoId),
        )
        .map((j) => ({
          ...j,
          time:
            j.inscricaoId === dados.partidaAtiva!.goleiro_casa_inscricao_id ||
            emprestadosCasa.has(j.inscricaoId)
              ? dados.partidaAtiva!.time_casa
              : j.inscricaoId ===
                    dados.partidaAtiva!.goleiro_visitante_inscricao_id ||
                  emprestadosVis.has(j.inscricaoId)
                ? dados.partidaAtiva!.time_visitante
                : (j.time as TimeLetra),
        }));
      const cmd = interpretarComandoVoz(
        frase,
        emQuadra,
        dados.partidaAtiva.time_casa,
        dados.partidaAtiva.time_visitante,
        dados.nomesTimes,
      );

      if (!cmd || !cmd.timeBeneficiado) {
        setToastTipo("erro");
        setToastMsg(`Não entendi "${frase}". Tente: "gol do Magoo".`);
        return;
      }

      registrarGol({
        timeBeneficiado: cmd.timeBeneficiado,
        tipo: cmd.tipo,
        autorId: cmd.autorInscricaoId,
        assistId: cmd.assistenciaInscricaoId,
      });
    };
    rec.onerror = (ev) => {
      setOuvindoVoz(false);
      setToastTipo("erro");
      if (ev?.error === "not-allowed" || ev?.error === "service-not-allowed") {
        setToastMsg(
          "Permissão do microfone ou reconhecimento de voz negada. Libere nas configurações do navegador.",
        );
        return;
      }
      setToastMsg("Não foi possível captar o áudio.");
    };
    rec.onend = () => {
      recVozRef.current = null;
      setOuvindoVoz(false);
    };
    try {
      rec.start();
    } catch {
      recVozRef.current = null;
      setOuvindoVoz(false);
      setToastTipo("erro");
      setToastMsg("Não foi possível iniciar o microfone.");
    }
  }

  const nomesTimes = dados?.nomesTimes ?? {};
  const coresAtivas = (dados?.coletesCores ?? []).filter((c) => c.ativo);
  const partidaAtiva = dados?.partidaAtiva ?? null;
  const encerradas = (dados?.partidas ?? []).filter(
    (p) => p.status === "encerrada",
  );
  const ultimaPartidaEncerrada =
    encerradas.length > 0 ? encerradas[encerradas.length - 1] : null;
  const ultimaEncerrouPorLimiteGols = Boolean(
    ultimaPartidaEncerrada &&
      partidaEncerrouPorLimiteGols(ultimaPartidaEncerrada),
  );

  const empatadoAgora =
    partidaAtiva !== null &&
    partidaAtiva.gols_casa === partidaAtiva.gols_visitante;

  const vagasEsperadasPorTime = dados?.vagasPorTime ?? 5;

  function contagemJogadoresTime(time: TimeLetra): number {
    return (dados?.jogadoresTimes ?? []).filter((j) => j.time === time).length;
  }

  function timeEstaIncompleto(time: TimeLetra): boolean {
    return contagemJogadoresTime(time) < vagasEsperadasPorTime;
  }

  const faltamCasaNova = Math.max(
    0,
    vagasEsperadasPorTime - contagemJogadoresTime(casaNova),
  );
  const faltamVisitanteNova = Math.max(
    0,
    vagasEsperadasPorTime - contagemJogadoresTime(visitanteNova),
  );
  const jogadoresForaPreview = (dados?.jogadoresTimes ?? [])
    .filter(
      (j) =>
        j.time !== "FIXO" && j.time !== casaNova && j.time !== visitanteNova,
    )
    .sort((a, b) => a.apelido.localeCompare(b.apelido, "pt-BR"));

  function alternarEmprestadoPreview(
    time: TimeLetra,
    inscricaoId: string,
    limiteVagas: number,
  ) {
    const outroTime = time === casaNova ? visitanteNova : casaNova;
    setEmprestadosPreview((prev) => {
      const atual = prev[time] ?? [];
      if (atual.includes(inscricaoId)) {
        return {
          ...prev,
          [time]: atual.filter((id) => id !== inscricaoId),
        };
      }
      const outroLimpo = (prev[outroTime] ?? []).filter(
        (id) => id !== inscricaoId,
      );
      const proximo =
        limiteVagas === 1
          ? [inscricaoId]
          : atual.length >= limiteVagas
            ? [...atual.slice(1), inscricaoId]
            : [...atual, inscricaoId];
      return {
        ...prev,
        [outroTime]: outroLimpo,
        [time]: proximo,
      };
    });
  }

  const emprestadosAtivos: Partial<Record<TimeLetra, string[]>> =
    partidaAtiva && emprestadosPartidaId === partidaAtiva.id
      ? emprestadosPartida
      : {};

  function obterSugestaoManterTime(time: TimeLetra): JogadorTime[] {
    const idsFora = new Set(jogadoresForaPreview.map((j) => j.inscricaoId));
    const anteriores = ultimoEmprestadoPorTime[time] ?? [];
    return anteriores
      .filter((id) => idsFora.has(id))
      .map((id) => jogadoresForaPreview.find((j) => j.inscricaoId === id)!)
      .filter(Boolean);
  }

  const timeAlvoGol: TimeLetra | null = timeGolAberto
    ? !partidaAtiva
      ? timeGolAberto
      : golContra
        ? timeGolAberto === partidaAtiva.time_casa
          ? partidaAtiva.time_visitante
          : partidaAtiva.time_casa
        : timeGolAberto
    : null;

  const jogadoresDoTimeGol = timeAlvoGol
    ? (dados?.jogadoresTimes ?? []).filter((j) => {
        if (j.time === timeAlvoGol) return true;
        if (
          timeEstaIncompleto(timeAlvoGol) &&
          (emprestadosAtivos[timeAlvoGol] ?? []).includes(j.inscricaoId)
        ) {
          return true;
        }
        if (
          partidaAtiva &&
          timeAlvoGol === partidaAtiva.time_casa &&
          j.inscricaoId === partidaAtiva.goleiro_casa_inscricao_id
        ) {
          return true;
        }
        if (
          partidaAtiva &&
          timeAlvoGol === partidaAtiva.time_visitante &&
          j.inscricaoId === partidaAtiva.goleiro_visitante_inscricao_id
        ) {
          return true;
        }
        return false;
      })
    : [];

  const timeAlvoUltimoLance: TimeLetra | null =
    ultimoLanceAberto && ultimaPartidaEncerrada && ultimoLanceTime
      ? ultimoLanceGolContra
        ? ultimoLanceTime === ultimaPartidaEncerrada.time_casa
          ? ultimaPartidaEncerrada.time_visitante
          : ultimaPartidaEncerrada.time_casa
        : ultimoLanceTime
      : null;

  const jogadoresUltimoLance = timeAlvoUltimoLance
    ? (dados?.jogadoresTimes ?? []).filter((j) => {
        if (j.time === timeAlvoUltimoLance) return true;
        if (
          ultimaPartidaEncerrada &&
          timeAlvoUltimoLance === ultimaPartidaEncerrada.time_casa &&
          j.inscricaoId === ultimaPartidaEncerrada.goleiro_casa_inscricao_id
        ) {
          return true;
        }
        if (
          ultimaPartidaEncerrada &&
          timeAlvoUltimoLance === ultimaPartidaEncerrada.time_visitante &&
          j.inscricaoId === ultimaPartidaEncerrada.goleiro_visitante_inscricao_id
        ) {
          return true;
        }
        return false;
      })
    : [];

  function encontrarIdColeteDoTime(letra: TimeLetra): string {
    const atual = nomesTimes[letra];
    if (!atual) return "";
    const match = coresAtivas.find(
      (c) => c.nome.toLowerCase() === atual.nome.toLowerCase(),
    );
    return match?.id ?? "";
  }

  return (
    <PageContainer variante="padrao" className="space-y-4 sm:space-y-5">
      <Toast mensagem={toastMsg} tipo={toastTipo} onFechar={fecharToast} />

      {/* Cabeçalho padronizado */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-1 items-start justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
              {abaEfetiva === "hoje" ? "Partidas do dia" : "Histórico de partidas"}
            </h1>
            {dados && abaEfetiva === "hoje" ? (
              <p className="mt-0.5 text-xs font-medium text-[#5a6270] sm:text-sm">
                Tempo de partida:{" "}
                {partidaAtiva
                  ? Math.max(1, Math.round(partidaAtiva.duracao_segundos / 60))
                  : dados.configPartidas.tempo_partida_minutos}{" "}
                min
                {dados.configPartidas.limite_gols
                  ? ` ou ${dados.configPartidas.limite_gols} gols`
                  : ""}
              </p>
            ) : abaEfetiva === "historico" ? (
              <p className="mt-0.5 text-xs font-medium text-[#5a6270] sm:text-sm">
                Jogos em andamento e rodadas encerradas dos últimos 90 dias
              </p>
            ) : null}
          </div>

          {abaEfetiva === "hoje" && dados && (
            <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  desbloquearAudio();
                  const proximo = !somAtivo;
                  setSomAtivo(proximo);
                  if (proximo) tocarApitoCurto();
                }}
                title={
                  somAtivo
                    ? "Som ativo (clique para silenciar)"
                    : "Som desativado (clique para ativar)"
                }
                aria-label={
                  somAtivo
                    ? "Som ativo — tocar para silenciar"
                    : "Som desativado — tocar para ativar"
                }
                aria-pressed={somAtivo}
                className={`relative inline-flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                  somAtivo
                    ? "border-[#e2e8f0] bg-white text-[#475569] hover:bg-[#f1f5f9] hover:text-[#1a1a2e]"
                    : "border-red-300 bg-red-50 text-red-600 hover:bg-red-100 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-400"
                }`}
              >
                <Volume2
                  size={17}
                  strokeWidth={ICON_STROKE}
                  aria-hidden="true"
                />
                {!somAtivo && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute h-[2px] w-6 -rotate-45 rounded-full bg-current"
                  />
                )}
              </button>

              <button
                type="button"
                onClick={() => setManterTelaAtiva(!manterTelaAtiva)}
                title={
                  manterTelaAtiva
                    ? "Tela ativa (clique para desativar)"
                    : "Tela ativa desativada (clique para ativar)"
                }
                aria-label={
                  manterTelaAtiva
                    ? "Tela ativa — tocar para desativar"
                    : "Tela ativa desativada — tocar para ativar"
                }
                aria-pressed={manterTelaAtiva}
                className={`relative inline-flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                  manterTelaAtiva
                    ? "border-[#e2e8f0] bg-white text-amber-500 hover:bg-[#f1f5f9]"
                    : "border-red-300 bg-red-50 text-red-600 hover:bg-red-100 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-400"
                }`}
              >
                <Sun
                  size={17}
                  strokeWidth={ICON_STROKE}
                  aria-hidden="true"
                />
                {!manterTelaAtiva && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute h-[2px] w-6 -rotate-45 rounded-full bg-current"
                  />
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Abas Hoje / Histórico */}
      {(podeVerPartidasHoje || podeVerHistorico) && (() => {
        const temNovidadeHistorico =
          abaEfetiva === "hoje" && encerradas.length > qtdHistoricoVisto;
        const abrirAbaHistorico = () => {
          setQtdHistoricoVisto(encerradas.length);
          setAbaAtiva("historico");
        };
        return (
          <div
            className={`grid gap-1.5 rounded-2xl border border-[#e2e8f0] bg-white p-1.5 shadow-sm sm:inline-grid sm:w-auto ${
              podeVerPartidasHoje && podeVerHistorico
                ? "grid-cols-2 sm:min-w-[19rem]"
                : "grid-cols-1 sm:min-w-[10rem]"
            }`}
          >
            {podeVerPartidasHoje && (
              <button
                type="button"
                onClick={() => setAbaAtiva("hoje")}
                className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold transition ${
                  abaEfetiva === "hoje"
                    ? "bg-[#0066e6] text-white shadow-sm"
                    : "text-[#5a6270] hover:bg-[#f8fafc] hover:text-[#1a1a2e]"
                }`}
              >
                <Timer size={15} strokeWidth={ICON_STROKE} aria-hidden="true" />
                <span>Hoje</span>
              </button>
            )}
            {podeVerHistorico && (
              <button
                type="button"
                onClick={abrirAbaHistorico}
                className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold transition ${
                  abaEfetiva === "historico"
                    ? "bg-[#0066e6] text-white shadow-sm"
                    : temNovidadeHistorico
                      ? "bg-[#e8f4ff]/70 text-[#021849] ring-1 ring-[#0066e6]/30 hover:bg-[#e8f4ff] dark:bg-[#0066e6]/15 dark:text-[#7cc4ff] dark:ring-[#38bdf8]/35"
                      : "text-[#5a6270] hover:bg-[#f8fafc] hover:text-[#1a1a2e]"
                }`}
              >
                <History size={15} strokeWidth={ICON_STROKE} aria-hidden="true" />
                <span>Histórico</span>
                {encerradas.length > 0 && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold leading-none tabular-nums ${
                      abaEfetiva === "historico"
                        ? "bg-white/20 text-white"
                        : temNovidadeHistorico
                          ? "bg-[#0066e6] text-white"
                          : "bg-[#e2e8f0] text-[#475569] dark:bg-white/10 dark:text-slate-300"
                    }`}
                  >
                    {temNovidadeHistorico && (
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 animate-pulse rounded-full bg-white motion-reduce:animate-none"
                      />
                    )}
                    {encerradas.length}
                  </span>
                )}
              </button>
            )}
          </div>
        );
      })()}

      {!podeVerPartidasHoje && !podeVerHistorico ? (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-center shadow-sm">
          <p className="text-sm font-semibold text-[#1a1a2e]">
            Partidas e histórico desabilitados neste grupo
          </p>
          <p className="mt-1 text-xs text-[#5a6270]">
            A administração ocultou a visualização de partidas e histórico para os jogadores deste grupo.
          </p>
        </div>
      ) : abaEfetiva === "historico" ? (
        <div className="space-y-4 sm:space-y-5">
          {dados &&
            (encerradas.length > 0 || dados.partidasDiaEncerradas) && (
              <div className="space-y-3">
                <div className="flex justify-center">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider ${
                      dados.partidasDiaEncerradas
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                        : "bg-[#0066e6] text-white"
                    }`}
                  >
                    {!dados.partidasDiaEncerradas && (
                      <span className="switch-thumb h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                    )}
                    {dados.partidasDiaEncerradas
                      ? "Rodada de hoje · Encerrada"
                      : "Jogos em Andamento"}
                  </span>
                </div>

                {/* Histórico de partidas do dia */}
                {encerradas.length > 0 && (
                  <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 shadow-sm sm:p-5">
                    <h2 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-[#1a1a2e] sm:text-sm">
                      Histórico do dia
                    </h2>
                    <ul className="divide-y divide-[#f1f5f9] text-xs">
                      {encerradas.map((p) => (
                        <li
                          key={p.id}
                          className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                        >
                          <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap font-semibold text-[#1a1a2e]">
                            <span className="text-[#475569]">#{p.numero}</span>
                            <BolinhaCor
                              letra={p.time_casa}
                              nomesTimes={nomesTimes}
                              tamanho="h-2.5 w-2.5"
                            />
                            <span className="truncate">
                              {obterNomeCurtoTime(p.time_casa, nomesTimes)}
                            </span>
                            <strong className="rounded-md bg-[#f1f5f9] px-1.5 py-0.5 font-extrabold tabular-nums text-[#1a1a2e]">
                              {p.gols_casa}×{p.gols_visitante}
                            </strong>
                            <BolinhaCor
                              letra={p.time_visitante}
                              nomesTimes={nomesTimes}
                              tamanho="h-2.5 w-2.5"
                            />
                            <span className="truncate">
                              {obterNomeCurtoTime(p.time_visitante, nomesTimes)}
                            </span>
                          </span>
                          {p.vencedor === "empate" ? (
                            <span
                              title={`Empate · saiu ${
                                p.proximo_fora
                                  ? obterNomeCurtoTime(p.proximo_fora, nomesTimes)
                                  : "-"
                              }`}
                              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#e2e8f0] bg-[#f8fafc] px-2.5 py-1 text-[11px] font-bold text-[#5a6270] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#cbd5e1]"
                            >
                              <span>Sai</span>
                              {p.proximo_fora ? (
                                <BolinhaCor
                                  letra={p.proximo_fora}
                                  nomesTimes={nomesTimes}
                                  tamanho="h-2.5 w-2.5"
                                />
                              ) : (
                                <span>-</span>
                              )}
                            </span>
                          ) : p.vencedor ? (
                            <span
                              title={`Vitória ${obterNomeCurtoTime(p.vencedor, nomesTimes)}`}
                              aria-label={`Vitória ${obterNomeCurtoTime(p.vencedor, nomesTimes)}`}
                              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#e2e8f0] bg-[#f8fafc] px-2.5 py-1 text-[11px] font-bold text-[#1a1a2e] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#f0f4f9]"
                            >
                              <Trophy
                                size={13}
                                strokeWidth={ICON_STROKE}
                                className="text-amber-400"
                                aria-hidden="true"
                              />
                              <BolinhaCor
                                letra={p.vencedor}
                                nomesTimes={nomesTimes}
                                tamanho="h-2.5 w-2.5"
                              />
                            </span>
                          ) : (
                            <span className="shrink-0 whitespace-nowrap rounded-full bg-[#f8fafc] px-2.5 py-1 text-[11px] font-semibold text-[#5a6270]">
                              Encerrada
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            )}

          <HistoricoClient embutido grupoIdExterno={grupoId || undefined} />
        </div>
      ) : carregando ? (
        <AppLoader mensagem="Carregando partidas..." />
      ) : !dados ? (
        <div className="space-y-3 rounded-2xl border border-[#e2e8f0] bg-white p-5 text-center shadow-sm">
          <p className="text-sm font-medium text-[#5a6270]">
            Nenhum jogo encontrado para hoje.
          </p>
          {podeVerHistorico && (
            <button
              type="button"
              onClick={() => {
                setQtdHistoricoVisto(encerradas.length);
                setAbaAtiva("historico");
              }}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-4 text-xs font-bold text-[#0066e6] transition hover:bg-[#d6ebff]"
            >
              <History size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
              <span>Ver histórico de partidas</span>
              <ArrowRight size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Alerta visual chamativo quando a partida encerra (ajuda mesmo no silencioso) */}
          {alertaFimVisual && (
            <div
              role="alert"
              className="flex flex-col items-center gap-2.5 rounded-2xl border-2 border-red-500 bg-red-600 p-4 text-center text-white shadow-lg"
            >
              <span className="inline-flex animate-pulse items-center gap-1.5 rounded-full bg-white/20 px-3 py-0.5 text-xs font-extrabold uppercase tracking-wider">
                {alertaFimVisual.motivo === "tempo_pergunta" ||
                alertaFimVisual.motivo === "tempo_resultado" ? (
                  <Timer size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
                ) : (
                  <Trophy size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
                )}
                <span>
                  {alertaFimVisual.motivo === "tempo_pergunta" ||
                  alertaFimVisual.motivo === "tempo_resultado"
                    ? "Tempo encerrado"
                    : alertaFimVisual.motivo === "limite_gols"
                      ? "Limite de gols atingido"
                      : "Placar atualizado"}
                </span>
              </span>
              <p className="text-base font-extrabold leading-snug">
                {alertaFimVisual.mensagem}
              </p>
              <div
                className={`mt-0.5 w-full ${
                  alertaFimVisual.motivo === "tempo_pergunta" &&
                  !partidaAtiva &&
                  !dados.partidasDiaEncerradas &&
                  dados.permissoes.podeControlar &&
                  ultimaPartidaEncerrada
                    ? "grid grid-cols-2 gap-2 sm:w-auto sm:min-w-[20rem]"
                    : "flex flex-wrap items-center justify-center gap-2"
                }`}
              >
                {alertaFimVisual.motivo === "tempo_pergunta" &&
                !partidaAtiva &&
                !dados.partidasDiaEncerradas &&
                dados.permissoes.podeControlar &&
                ultimaPartidaEncerrada ? (
                  <>
                    <button
                      type="button"
                      disabled={processando}
                      onClick={() =>
                        setAlertaFimVisual({
                          motivo: "tempo_resultado",
                          mensagem:
                            alertaFimVisual.mensagemResultado ||
                            "Partida finalizada!",
                        })
                      }
                      className="h-9 truncate rounded-xl bg-white px-2.5 text-xs font-extrabold text-red-700 shadow-sm transition hover:bg-red-50 disabled:opacity-60"
                    >
                      Não, confirmar
                    </button>
                    <button
                      type="button"
                      disabled={processando}
                      onClick={() => {
                        abrirUltimoLance(ultimaPartidaEncerrada);
                        setAlertaFimVisual(null);
                      }}
                      className="h-9 truncate rounded-xl border border-white/50 bg-white/15 px-2.5 text-xs font-extrabold text-white transition hover:bg-white/25 disabled:opacity-60"
                    >
                      Sim, + Gol
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setAlertaFimVisual(null)}
                    className="h-9 rounded-xl bg-white px-5 text-xs font-extrabold text-red-700 shadow-sm transition hover:bg-red-50"
                  >
                    OK, entendi
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Card da Partida Ao Vivo */}
          {partidaAtiva ? (
            <section
              className={`space-y-4 rounded-2xl border bg-white p-4 shadow-sm transition sm:p-5 ${
                aguardandoLanceFinal
                  ? "border-red-400 ring-1 ring-red-400/50 dark:border-red-400/60 dark:ring-red-400/30"
                  : partidaAtiva.status === "pausada"
                    ? "border-amber-300 ring-1 ring-amber-300/60 dark:border-amber-400/50 dark:ring-amber-400/30"
                    : "border-[#e2e8f0]"
              }`}
            >
              {aguardandoLanceFinal && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs dark:border-red-500/40 dark:bg-red-500/15"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-extrabold text-red-700 dark:text-red-300">
                      ⏱️ Tempo esgotado — lance pendente
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-red-700/90 dark:text-red-200/90">
                      Finalize o gol abaixo para computar no placar ou encerre a partida.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={processando}
                    onClick={() => void finalizarAguardandoLance()}
                    className="h-8 shrink-0 rounded-lg bg-red-600 px-3 text-[11px] font-extrabold text-white transition hover:bg-red-700 disabled:opacity-60"
                  >
                    Encerrar agora
                  </button>
                </div>
              )}
              {/* Placar simétrico com brasões e espaço amplo para os nomes sem cortar palavras */}
              <div className="space-y-2 pt-1">
                <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-2">
                  <div className="flex min-w-0 flex-col items-center gap-1.5">
                    {nomeGoleiroPorId(partidaAtiva.goleiro_casa_inscricao_id) && (
                      <span className="inline-flex max-w-full items-center gap-1 truncate rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                        ★ Fixo · {nomeGoleiroPorId(partidaAtiva.goleiro_casa_inscricao_id)}
                      </span>
                    )}
                    <BrasaoTime
                      letra={partidaAtiva.time_casa}
                      nomesTimes={nomesTimes}
                      tamanho={62}
                    />
                    <span className="w-full break-normal text-center text-xs font-extrabold leading-tight text-[#1a1a2e] sm:text-sm">
                      {obterNomeTime(partidaAtiva.time_casa, nomesTimes)}
                    </span>
                  </div>

                  <div className="flex flex-col items-center justify-center self-center px-1">
                    <div className="flex items-center gap-2 rounded-2xl border border-[#cbd5e1] bg-[#eef2f8] px-3.5 py-2 text-4xl font-black tracking-tight text-[#021849] tabular-nums shadow-inner dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#f0f4f9] sm:gap-3 sm:px-4 sm:text-5xl">
                      <span>{partidaAtiva.gols_casa}</span>
                      <span className="text-xs font-extrabold uppercase text-[#475569] dark:text-[#9fb3d1]">
                        vs
                      </span>
                      <span>{partidaAtiva.gols_visitante}</span>
                    </div>
                  </div>

                  <div className="flex min-w-0 flex-col items-center gap-1.5">
                    {nomeGoleiroPorId(
                      partidaAtiva.goleiro_visitante_inscricao_id,
                    ) && (
                      <span className="inline-flex max-w-full items-center gap-1 truncate rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                        ★ Fixo · {nomeGoleiroPorId(partidaAtiva.goleiro_visitante_inscricao_id)}
                      </span>
                    )}
                    <BrasaoTime
                      letra={partidaAtiva.time_visitante}
                      nomesTimes={nomesTimes}
                      tamanho={62}
                    />
                    <span className="w-full break-normal text-center text-xs font-extrabold leading-tight text-[#1a1a2e] sm:text-sm">
                      {obterNomeTime(partidaAtiva.time_visitante, nomesTimes)}
                    </span>
                  </div>
                </div>

                {dados.permissoes.podeControlar &&
                  partidaAtiva.goleiro_casa_inscricao_id &&
                  partidaAtiva.goleiro_visitante_inscricao_id && (
                    <div className="flex justify-center">
                      <button
                        type="button"
                        disabled={processando}
                        onClick={() => void inverterGoleirosPartidaAtiva()}
                        className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-900 transition hover:bg-amber-100 disabled:opacity-50"
                      >
                        <ArrowLeftRight size={12} strokeWidth={ICON_STROKE} aria-hidden="true" />
                        <span>Trocar goleiros de lado</span>
                      </button>
                    </div>
                  )}
              </div>

              {/* Cronômetro isolado em componente próprio */}
              <CronometroPartidaCard
                partidaAtiva={partidaAtiva}
                regraEmpate={dados.configPartidas.regra_empate}
                nomesTimes={nomesTimes}
                podeControlar={dados.permissoes.podeControlar}
                processando={processando}
                onAlternarStatus={(acao) => void acaoPartida(acao)}
              />

              {/* Modal único centralizado para registrar gol (autor + assistência + confirmar em uma única tela) */}
              {dados.permissoes.podeControlar &&
                timeGolAberto &&
                timeAlvoGol &&
                (() => {
                  const listaAssist = golContra
                    ? (dados?.jogadoresTimes ?? []).filter(
                        (j) =>
                          j.time === timeGolAberto ||
                          (partidaAtiva &&
                            ((timeGolAberto === partidaAtiva.time_casa &&
                              j.inscricaoId ===
                                partidaAtiva.goleiro_casa_inscricao_id) ||
                              (timeGolAberto === partidaAtiva.time_visitante &&
                                j.inscricaoId ===
                                  partidaAtiva.goleiro_visitante_inscricao_id))),
                      )
                    : jogadoresDoTimeGol.filter(
                        (j) => j.inscricaoId !== autorGolId,
                      );
                  return (
                    <div
                      role="dialog"
                      aria-modal="true"
                      className="fixed inset-0 z-50 flex items-center justify-center bg-[#021849]/75 p-4 backdrop-blur-xs"
                      onClick={() => setTimeGolAberto(null)}
                    >
                      <div
                        className="relative mt-6 w-full max-w-md space-y-3 rounded-2xl border border-[#cbd5e1] bg-white px-4 pb-3.5 pt-9 shadow-2xl dark:border-[#1e3a6e] dark:bg-[#0c1d3a]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <ModalIdentidadeTopo />
                        <div className="flex items-center justify-between gap-2 border-b border-[#e2e8f0] pb-2.5 dark:border-[#1e3a6e]">
                          <div className="flex min-w-0 items-center gap-2">
                            <BolinhaCor
                              letra={timeGolAberto}
                              nomesTimes={nomesTimes}
                              tamanho="h-3 w-3"
                            />
                            <p className="truncate text-base font-extrabold text-[#021849] dark:text-[#f0f4f9]">
                              Gol para {obterNomeTime(timeGolAberto, nomesTimes)}
                            </p>
                          </div>
                          <label className="flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#cbd5e1] bg-[#eef2f8] px-2.5 py-1 text-xs font-bold text-[#1a1a2e] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#f0f4f9]">
                            <input
                              type="checkbox"
                              checked={golContra}
                              onChange={(e) => {
                                setGolContra(e.target.checked);
                                setAutorGolId("");
                                setAssistGolId("");
                              }}
                            />
                            Gol contra
                          </label>
                        </div>

                        <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-0.5">
                          {/* Autor do gol */}
                          <div className="space-y-2">
                            <div className="flex items-center gap-1.5">
                              <BolinhaCor
                                letra={timeAlvoGol}
                                nomesTimes={nomesTimes}
                                tamanho="h-2.5 w-2.5"
                              />
                              <p className="text-xs font-extrabold uppercase tracking-wide text-[#3f4a5c] dark:text-[#9fb3d1]">
                                {golContra
                                  ? "Quem fez gol contra? (opcional)"
                                  : "Quem marcou o gol? (opcional)"}
                              </p>
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => setAutorGolId("")}
                                className={`col-span-2 flex min-h-10 items-center justify-between rounded-xl border px-3 text-left text-xs font-bold transition ${
                                  autorGolId === ""
                                    ? "border-[#0066e6] bg-[#0066e6] text-white"
                                    : "border-[#cbd5e1] bg-[#eef2f8] text-[#3f4a5c] hover:border-[#94a3b8] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#9fb3d1]"
                                }`}
                              >
                                <span>Sem autor (apenas gol do time)</span>
                                {autorGolId === "" && <span>✓</span>}
                              </button>
                              {jogadoresDoTimeGol.map((j) => {
                                const selecionado = autorGolId === j.inscricaoId;
                                const emprestado = j.time !== timeAlvoGol;
                                return (
                                  <button
                                    key={j.inscricaoId}
                                    type="button"
                                    onClick={() => {
                                      setAutorGolId(j.inscricaoId);
                                      if (!golContra && assistGolId === j.inscricaoId) {
                                        setAssistGolId("");
                                      }
                                    }}
                                    className={`flex min-h-10 items-center justify-between gap-1.5 rounded-xl border px-3 text-left text-xs font-bold transition ${
                                      selecionado
                                        ? "border-[#0066e6] bg-[#0066e6] text-white"
                                        : "border-[#cbd5e1] bg-white text-[#021849] hover:bg-[#eef2f8] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#f0f4f9] dark:hover:bg-[#132c5c]"
                                    }`}
                                  >
                                    <span className="truncate">
                                      {j.apelido}
                                      {emprestado ? " (emp.)" : ""}
                                    </span>
                                    {selecionado && (
                                      <span className="shrink-0">✓</span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Assistência */}
                          <div className="space-y-2">
                            <div className="flex items-center gap-1.5">
                              <BolinhaCor
                                letra={golContra ? timeGolAberto : timeAlvoGol}
                                nomesTimes={nomesTimes}
                                tamanho="h-2.5 w-2.5"
                              />
                              <p className="text-xs font-extrabold uppercase tracking-wide text-[#3f4a5c] dark:text-[#9fb3d1]">
                                Assistência (opcional)
                              </p>
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => setAssistGolId("")}
                                className={`col-span-2 flex min-h-10 items-center justify-between rounded-xl border px-3 text-left text-xs font-bold transition ${
                                  assistGolId === ""
                                    ? "border-[#0066e6] bg-[#0066e6] text-white"
                                    : "border-[#cbd5e1] bg-[#eef2f8] text-[#3f4a5c] hover:border-[#94a3b8] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#9fb3d1]"
                                }`}
                              >
                                <span>Sem assistência</span>
                                {assistGolId === "" && <span>✓</span>}
                              </button>
                              {listaAssist.map((j) => {
                                const selecionado =
                                  assistGolId === j.inscricaoId;
                                const emprestado =
                                  !golContra && j.time !== timeAlvoGol;
                                return (
                                  <button
                                    key={j.inscricaoId}
                                    type="button"
                                    onClick={() => setAssistGolId(j.inscricaoId)}
                                    className={`flex min-h-10 items-center justify-between gap-1.5 rounded-xl border px-3 text-left text-xs font-bold transition ${
                                      selecionado
                                        ? "border-[#0066e6] bg-[#0066e6] text-white"
                                        : "border-[#cbd5e1] bg-white text-[#021849] hover:bg-[#eef2f8] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#f0f4f9] dark:hover:bg-[#132c5c]"
                                    }`}
                                  >
                                    <span className="truncate">
                                      {j.apelido}
                                      {emprestado ? " (emp.)" : ""}
                                    </span>
                                    {selecionado && (
                                      <span className="shrink-0">✓</span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 border-t border-[#e2e8f0] pt-3 dark:border-[#1e3a6e]">
                          <button
                            type="button"
                            onClick={() => setTimeGolAberto(null)}
                            className="min-h-11 rounded-xl border border-[#cbd5e1] bg-white px-4 text-xs font-semibold text-[#5a6270] hover:bg-[#f8fafc] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#9fb3d1]"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            disabled={processando}
                            onClick={() =>
                              void registrarGol({
                                timeBeneficiado: timeGolAberto,
                                tipo: golContra ? "gol_contra" : "gol",
                                autorId: autorGolId || null,
                                assistId: assistGolId || null,
                              })
                            }
                            className="min-h-11 rounded-xl bg-[#0066e6] px-4 text-xs font-bold text-white shadow-sm hover:bg-[#0052bd] disabled:opacity-60"
                          >
                            Confirmar gol
                          </button>
                        </div>

                        <ModalIdentidadeRodape />
                      </div>
                    </div>
                  );
                })()}

              {/* Controles de Fiscal / ADM */}
              {dados.permissoes.podeControlar && (
                <div className="space-y-2.5 border-t border-[#f1f5f9] pt-3.5">

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={processando}
                      onClick={() => {
                        setTimeGolAberto(partidaAtiva.time_casa);
                        setGolContra(false);
                        setAutorGolId("");
                        setAssistGolId("");
                      }}
                      className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#0066e6] px-3 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] active:scale-[0.99] disabled:opacity-60"
                    >
                      <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-white p-[2px] shadow-xs">
                        <BolinhaCor
                          letra={partidaAtiva.time_casa}
                          nomesTimes={nomesTimes}
                          tamanho="h-2.5 w-2.5"
                        />
                      </span>
                      <span className="truncate">
                        + Gol{" "}
                        {obterNomeCurtoTime(partidaAtiva.time_casa, nomesTimes)}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={processando}
                      onClick={() => {
                        setTimeGolAberto(partidaAtiva.time_visitante);
                        setGolContra(false);
                        setAutorGolId("");
                        setAssistGolId("");
                      }}
                      className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#0066e6] px-3 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] active:scale-[0.99] disabled:opacity-60"
                    >
                      <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-white p-[2px] shadow-xs">
                        <BolinhaCor
                          letra={partidaAtiva.time_visitante}
                          nomesTimes={nomesTimes}
                          tamanho="h-2.5 w-2.5"
                        />
                      </span>
                      <span className="truncate">
                        + Gol{" "}
                        {obterNomeCurtoTime(
                          partidaAtiva.time_visitante,
                          nomesTimes,
                        )}
                      </span>
                    </button>
                  </div>

                  {/* Gol por voz de largura total abaixo dos dois seletores de cores */}
                  <button
                    type="button"
                    disabled={processando || ouvindoVoz}
                    onClick={ativarVoz}
                    className={`flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border px-4 text-xs font-semibold transition ${
                      ouvindoVoz
                        ? "border-red-400 bg-red-50 text-red-700"
                        : dados.permissoes.podeUsarVoz
                          ? "border-[#cbd5e1] bg-white text-[#1a1a2e] hover:bg-[#f8fafc] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#f0f4f9] dark:hover:bg-[#132c5c]"
                          : "border-[#cbd5e1] bg-[#f8fafc] text-[#5a6270] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#9fb3d1]"
                    }`}
                  >
                    <Mic size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
                    <span>{ouvindoVoz ? "Ouvindo..." : "Gol por voz"}</span>
                    {!dados.permissoes.podeUsarVoz && (
                      <span className="rounded-md bg-[#0066e6] px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-white">
                        Pro
                      </span>
                    )}
                  </button>

                  {/* Cancelamento e Encerramento da partida */}
                  <div className="grid grid-cols-2 gap-2">
                    {empatadoAgora &&
                    dados.configPartidas.regra_empate === "manual" ? (
                      <>
                        <button
                          type="button"
                          disabled={processando}
                          onClick={() =>
                            acaoPartida("encerrar", partidaAtiva.time_casa)
                          }
                          className="min-h-11 truncate rounded-xl bg-[#0066e6] px-3 text-xs font-bold text-white hover:bg-[#0052bd]"
                        >
                          Sai{" "}
                          {obterNomeCurtoTime(
                            partidaAtiva.time_casa,
                            nomesTimes,
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={processando}
                          onClick={() =>
                            acaoPartida("encerrar", partidaAtiva.time_visitante)
                          }
                          className="min-h-11 truncate rounded-xl bg-[#0066e6] px-3 text-xs font-bold text-white hover:bg-[#0052bd]"
                        >
                          Sai{" "}
                          {obterNomeCurtoTime(
                            partidaAtiva.time_visitante,
                            nomesTimes,
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={processando}
                          onClick={() => setModalCancelarPartidaAberto(true)}
                          className="col-span-2 min-h-10 rounded-xl border border-red-300 bg-red-50 px-3 text-xs font-bold text-red-700 transition hover:bg-red-100 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300 dark:hover:bg-red-500/20"
                        >
                          Cancelar partida
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={processando}
                          onClick={() => setModalCancelarPartidaAberto(true)}
                          className="min-h-11 rounded-xl border border-red-300 bg-red-50 px-3 text-xs font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-60 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300 dark:hover:bg-red-500/20"
                        >
                          Cancelar partida
                        </button>
                        <button
                          type="button"
                          disabled={processando}
                          onClick={() => acaoPartida("encerrar")}
                          className="min-h-11 rounded-xl bg-[#0066e6] px-3 text-xs font-bold text-white transition hover:bg-[#0052bd] disabled:opacity-60 dark:border dark:border-[#38c6ff]/35 dark:bg-[#143066] dark:hover:bg-[#1c4085]"
                        >
                          Encerrar partida
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Linha do tempo oculta durante a partida rolando para manter foco nos controles */}
            </section>
          ) : dados.partidasDiaEncerradas ? (
            /* Card de Partidas do dia encerradas + opção de Reabrir apenas para ADM */
            <section className="space-y-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 text-center shadow-sm sm:p-5">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e8f4ff] text-[#0066e6]">
                <Flag size={ICON_SIZE.lg} strokeWidth={ICON_STROKE} aria-hidden="true" />
              </div>
              <div>
                <p className="text-base font-extrabold text-[#1a1a2e]">
                  Partidas do dia encerradas
                </p>
                <p className="mt-1 text-xs text-[#5a6270]">
                  {encerradas.length}{" "}
                  {encerradas.length === 1
                    ? "partida realizada"
                    : "partidas realizadas"}{" "}
                  hoje. Confira a classificação abaixo ou acesse o histórico.
                </p>
              </div>

              <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:flex-wrap sm:justify-center">
                {encerradas.length > 0 && (
                  <a
                    href={dados.whatsappResumoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#0066e6] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd]"
                  >
                    <WhatsappIcon className="h-5 w-5 shrink-0" />
                    <span>Enviar resultado no WhatsApp</span>
                  </a>
                )}

                {podeVerHistorico && (
                  <button
                    type="button"
                    onClick={() => {
                      setQtdHistoricoVisto(encerradas.length);
                      setAbaAtiva("historico");
                    }}
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-4 text-xs font-bold text-[#0066e6] transition hover:bg-[#d6ebff]"
                  >
                    <History size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
                    <span>Ver histórico de partidas</span>
                    <ArrowRight size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
                  </button>
                )}

                {dados.permissoes.podeReabrirDia && (
                  <button
                    type="button"
                    disabled={processando}
                    onClick={() => setModalReabrirDiaAberto(true)}
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#cbd5e1] bg-white px-4 text-xs font-bold text-[#021849] transition hover:bg-[#f8fafc] disabled:opacity-60"
                  >
                    <Unlock size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
                    <span>Reabrir partidas do dia</span>
                  </button>
                )}
              </div>
            </section>
          ) : !dados.temTimesConfirmados && encerradas.length === 0 ? (
            /* Bloqueado até a confirmação do sorteio dos times */
            <section className="space-y-3 rounded-2xl border border-[#e2e8f0] bg-white p-5 text-center shadow-sm">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
                <Lock size={ICON_SIZE.lg} strokeWidth={ICON_STROKE} aria-hidden="true" />
              </div>
              <div>
                <p className="text-base font-extrabold text-[#1a1a2e]">
                  Aguardando confirmação do sorteio
                </p>
                <p className="mt-1 text-xs text-[#5a6270]">
                  As partidas só podem ser iniciadas depois que o sorteio dos
                  times for confirmado.
                </p>
              </div>
              <div className="flex flex-col items-center gap-2 pt-1 sm:flex-row sm:justify-center">
                {dados.permissoes.podeControlar && (
                  <Link
                    href={
                      grupoId
                        ? `/gestao/sorteio?grupoId=${grupoId}`
                        : "/gestao/sorteio"
                    }
                    className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#0066e6] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] sm:w-auto"
                  >
                    Ir para Gestão → Sorteio
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setQtdHistoricoVisto(encerradas.length);
                    setAbaAtiva("historico");
                  }}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-4 text-xs font-bold text-[#021849] transition hover:bg-[#f1f5f9] sm:w-auto"
                >
                  <History size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
                  <span>Ver rodadas anteriores</span>
                  <ArrowRight size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
                </button>
              </div>
            </section>
          ) : (
            /* Iniciar próxima partida (fluxo contínuo após encerramento) */
            dados.permissoes.podeControlar && (
              <section className="space-y-4 rounded-2xl border border-[#e2e8f0] bg-white p-4 shadow-sm sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-extrabold text-[#1a1a2e]">
                    {encerradas.length > 0
                      ? `Próxima Partida #${dados.partidas.length + 1}`
                      : `Iniciar Partida #${dados.partidas.length + 1}`}
                  </p>
                  {dados.partidas.length === 0 && (
                    <button
                      type="button"
                      onClick={() => setColetesAberto((v) => !v)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 py-2 text-xs font-bold text-[#021849] transition hover:bg-[#f1f5f9]"
                    >
                      <Shirt size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
                      <span>
                        {coletesAberto ? "Ocultar cores" : "Cores dos times"}
                      </span>
                    </button>
                  )}
                </div>

                {/* Mini-painel para computar gol no último lance na partida recém-encerrada */}
                {ultimoLanceAberto &&
                  ultimaPartidaEncerrada &&
                  !ultimaEncerrouPorLimiteGols && (
                  <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50/70 p-3.5 dark:border-amber-400/40 dark:bg-amber-500/10">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-[#1a1a2e]">
                          Gol no último lance · Partida #{ultimaPartidaEncerrada.numero}
                        </p>
                        <p className="text-[11px] font-medium text-[#5a6270]">
                          Placar atual: {obterNomeTime(ultimaPartidaEncerrada.time_casa, nomesTimes)}{" "}
                          {ultimaPartidaEncerrada.gols_casa} × {ultimaPartidaEncerrada.gols_visitante}{" "}
                          {obterNomeTime(ultimaPartidaEncerrada.time_visitante, nomesTimes)}
                        </p>
                      </div>
                      <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#5a6270]">
                        <input
                          type="checkbox"
                          checked={ultimoLanceGolContra}
                          onChange={(e) => {
                            setUltimoLanceGolContra(e.target.checked);
                            setUltimoLanceAutorId("");
                            setUltimoLanceAssistId("");
                          }}
                          className="h-4 w-4 rounded border-[#cbd5e1]"
                        />
                        Gol contra
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          ultimaPartidaEncerrada.time_casa,
                          ultimaPartidaEncerrada.time_visitante,
                        ] as TimeLetra[]
                      ).map((letraOpcao) => {
                        const selecionado = ultimoLanceTime === letraOpcao;
                        return (
                          <button
                            key={letraOpcao}
                            type="button"
                            onClick={() => {
                              setUltimoLanceTime(letraOpcao);
                              setUltimoLanceAutorId("");
                              setUltimoLanceAssistId("");
                            }}
                            className={`flex min-h-10 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold transition ${
                              selecionado
                                ? "border-[#0066e6] bg-[#0066e6] text-white shadow-sm"
                                : "border-[#cbd5e1] bg-white text-[#1a1a2e] hover:bg-[#f8fafc]"
                            }`}
                          >
                            <BolinhaCor letra={letraOpcao} nomesTimes={nomesTimes} tamanho="h-2.5 w-2.5" />
                            <span className="truncate">
                              {obterNomeTime(letraOpcao, nomesTimes)}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      <select
                        value={ultimoLanceAutorId}
                        onChange={(e) => setUltimoLanceAutorId(e.target.value)}
                        className="h-11 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 text-sm font-medium text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                      >
                        <option value="">
                          {ultimoLanceGolContra
                            ? "Quem fez contra (opcional)"
                            : "Autor do gol (opcional)"}
                        </option>
                        {jogadoresUltimoLance.map((j) => (
                          <option key={j.inscricaoId} value={j.inscricaoId}>
                            {j.apelido}
                          </option>
                        ))}
                      </select>

                      <select
                        value={ultimoLanceAssistId}
                        onChange={(e) => setUltimoLanceAssistId(e.target.value)}
                        className="h-11 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 text-sm font-medium text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                      >
                        <option value="">Assistência (opcional)</option>
                        {(ultimoLanceGolContra && ultimoLanceTime
                          ? (dados?.jogadoresTimes ?? []).filter(
                              (j) =>
                                j.time === ultimoLanceTime ||
                                (ultimaPartidaEncerrada &&
                                  ((ultimoLanceTime ===
                                    ultimaPartidaEncerrada.time_casa &&
                                    j.inscricaoId ===
                                      ultimaPartidaEncerrada.goleiro_casa_inscricao_id) ||
                                    (ultimoLanceTime ===
                                      ultimaPartidaEncerrada.time_visitante &&
                                      j.inscricaoId ===
                                        ultimaPartidaEncerrada.goleiro_visitante_inscricao_id))),
                            )
                          : jogadoresUltimoLance.filter(
                              (j) => j.inscricaoId !== ultimoLanceAutorId,
                            )
                        ).map((j) => (
                          <option key={j.inscricaoId} value={j.inscricaoId}>
                            {j.apelido}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={processando || !ultimoLanceTime}
                        onClick={() => void registrarGolUltimoLance(ultimaPartidaEncerrada)}
                        className="min-h-11 flex-1 rounded-xl bg-[#0066e6] px-4 text-xs font-extrabold text-white transition hover:bg-[#0052bd] disabled:opacity-60"
                      >
                        {processando
                          ? "Computando..."
                          : `Computar gol na Partida #${ultimaPartidaEncerrada.numero}`}
                      </button>
                      <button
                        type="button"
                        onClick={() => setUltimoLanceAberto(false)}
                        className="min-h-11 rounded-xl border border-[#cbd5e1] bg-white px-4 text-xs font-bold text-[#5a6270] hover:bg-[#f8fafc]"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}

                {/* Banner pequeno orientando escolher as cores antes de iniciar */}
                {dados.partidas.length === 0 &&
                  coresAtivas.length >= 3 &&
                  obterLetrasTimes(dados?.quantidadeTimes).some((l) => !nomesTimes?.[l]?.nome) &&
                  !coletesAberto && (
                    <button
                      type="button"
                      onClick={() => setColetesAberto(true)}
                      className="flex w-full items-center justify-between gap-2 rounded-xl border border-amber-300/80 bg-amber-50 px-3 py-2 text-left text-xs font-semibold text-amber-900 transition hover:bg-amber-100/80 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
                    >
                      <span className="flex items-center gap-2">
                        <Shirt
                          size={ICON_SIZE.sm}
                          strokeWidth={ICON_STROKE}
                          className="shrink-0"
                          aria-hidden="true"
                        />
                        <span>Escolha a cor dos times antes de iniciar.</span>
                      </span>
                      <span className="shrink-0 text-[11px] font-extrabold underline">
                        Definir
                      </span>
                    </button>
                  )}

                {/* Preview visual do confronto com brasões */}
                <div className="space-y-2 rounded-xl border border-[#f1f5f9] bg-[#f8fafc] px-3 py-3">
                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                    <div className="flex min-w-0 flex-col items-center gap-1">
                      {dados.goleirosFixosSorteio &&
                        nomeGoleiroPorId(goleiroCasaNova) && (
                          <span className="inline-flex max-w-full items-center gap-1 truncate rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            ★ Fixo · {nomeGoleiroPorId(goleiroCasaNova)}
                          </span>
                        )}
                      <BrasaoTime
                        letra={casaNova}
                        nomesTimes={nomesTimes}
                        tamanho={48}
                      />
                      <span className="w-full break-normal text-center text-xs font-extrabold leading-tight text-[#1a1a2e]">
                        {obterNomeTime(casaNova, nomesTimes)}
                      </span>
                    </div>
                    <span className="text-xs font-black uppercase text-[#475569]">
                      vs
                    </span>
                    <div className="flex min-w-0 flex-col items-center gap-1">
                      {dados.goleirosFixosSorteio &&
                        nomeGoleiroPorId(goleiroVisitanteNova) && (
                          <span className="inline-flex max-w-full items-center gap-1 truncate rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            ★ Fixo · {nomeGoleiroPorId(goleiroVisitanteNova)}
                          </span>
                        )}
                      <BrasaoTime
                        letra={visitanteNova}
                        nomesTimes={nomesTimes}
                        tamanho={48}
                      />
                      <span className="w-full break-normal text-center text-xs font-extrabold leading-tight text-[#1a1a2e]">
                        {obterNomeTime(visitanteNova, nomesTimes)}
                      </span>
                    </div>
                  </div>
                  {dados.goleirosFixosSorteio &&
                    goleiroCasaNova &&
                    goleiroVisitanteNova && (
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={processando}
                          onClick={inverterGoleirosPreview}
                          className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-900 transition hover:bg-amber-100 disabled:opacity-50"
                        >
                          <ArrowLeftRight size={12} strokeWidth={ICON_STROKE} aria-hidden="true" />
                          <span>Trocar lados dos goleiros</span>
                        </button>
                        {dados.partidas.length > 0 && dados.rankingModo && (
                          <span className="rounded-full border border-[#cbd5e1] bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#475569]">
                            {dados.rankingModo === "anulado"
                              ? "Ranking: Anulado nesta rodada"
                              : dados.rankingModo === "apenas_presenca"
                                ? "Ranking: Apenas presença"
                                : "Ranking: Normal"}
                          </span>
                        )}
                      </div>
                    )}
                </div>

                {/* Seletor de coletes coloridos antes de iniciar a partida */}
                {dados.partidas.length === 0 && coletesAberto && (
                  <div className="space-y-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#1a1a2e]">
                        Definir cor dos coletes dos times
                      </p>
                      <Link
                        href={
                          grupoId
                            ? `/gestao/configuracoes?grupoId=${grupoId}`
                            : "/gestao/configuracoes"
                        }
                        className="text-xs font-bold text-[#0066e6] hover:underline"
                      >
                        Cadastrar cores ↗
                      </Link>
                    </div>

                    <div className={`grid grid-cols-1 gap-2.5 ${obterLetrasTimes(dados?.quantidadeTimes).length === 2 ? "sm:grid-cols-2" : obterLetrasTimes(dados?.quantidadeTimes).length === 4 ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-3"}`}>
                      {obterLetrasTimes(dados?.quantidadeTimes).map((letra) => {
                        const valorAtual = encontrarIdColeteDoTime(letra);
                        const idsOutros = obterLetrasTimes(dados?.quantidadeTimes).filter(
                          (l) => l !== letra,
                        )
                          .map((l) => encontrarIdColeteDoTime(l))
                          .filter(Boolean);

                        return (
                          <div key={letra} className="space-y-1">
                            <label
                              htmlFor={`colete-time-${letra}`}
                              className="flex items-center gap-1.5 text-xs font-bold text-[#5a6270]"
                            >
                              <BolinhaCor
                                letra={letra}
                                nomesTimes={nomesTimes}
                              />
                              <span>Time {letra}</span>
                            </label>
                            <select
                              id={`colete-time-${letra}`}
                              value={valorAtual}
                              onChange={(e) =>
                                atualizarCorTime(letra, e.target.value)
                              }
                              className="h-10 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 text-xs font-semibold text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                            >
                              <option value="">Padrão (Time {letra})</option>
                              {coresAtivas.map((c) => {
                                const usadaPorOutro = idsOutros.includes(c.id);
                                return (
                                  <option
                                    key={c.id}
                                    value={c.id}
                                    disabled={usadaPorOutro}
                                  >
                                    Time {c.nome}
                                    {usadaPorOutro ? " (em uso)" : ""}
                                  </option>
                                );
                              })}
                            </select>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Confronto alinhado em largura total no celular e inline no desktop */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="grid flex-1 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
                    <select
                      aria-label="Time da casa"
                      value={casaNova}
                      onChange={(e) =>
                        setCasaNova(e.target.value as TimeLetra)
                      }
                      className="h-11 min-w-0 w-full rounded-xl border border-[#cbd5e1] bg-white px-2 text-xs font-bold text-[#1a1a2e] outline-none focus:border-[#0066e6] sm:px-3 sm:text-sm"
                    >
                      {obterLetrasTimes(dados?.quantidadeTimes).map((letra) => (
                        <option key={letra} value={letra}>
                          Time {letra}
                        </option>
                      ))}
                    </select>

                    <span className="px-1 text-center text-xs font-extrabold uppercase text-[#475569]">
                      vs
                    </span>

                    <select
                      aria-label="Time visitante"
                      value={visitanteNova}
                      onChange={(e) =>
                        setVisitanteNova(e.target.value as TimeLetra)
                      }
                      className="h-11 min-w-0 w-full rounded-xl border border-[#cbd5e1] bg-white px-2 text-xs font-bold text-[#1a1a2e] outline-none focus:border-[#0066e6] sm:px-3 sm:text-sm"
                    >
                      {obterLetrasTimes(dados?.quantidadeTimes).map((letra) => (
                        <option key={letra} value={letra}>
                          Time {letra}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    disabled={
                      processando ||
                      salvandoColetes ||
                      !dados.temTimesConfirmados
                    }
                    onClick={iniciarPartida}
                    className="h-11 w-full shrink-0 rounded-xl bg-[#0066e6] px-5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd] active:scale-[0.99] disabled:opacity-60 sm:w-auto sm:text-xs"
                  >
                    {processando ? (
                      "Iniciando..."
                    ) : salvandoColetes ? (
                      "Salvando cores..."
                    ) : (
                      <span className="inline-flex items-center gap-1.5">
                        <Play size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
                        <span>Iniciar partida</span>
                      </span>
                    )}
                  </button>
                </div>

                {dados.permissoes.podeControlar && dados.temTimesConfirmados && (
                  <button
                    type="button"
                    disabled={processando || salvandoColetes}
                    onClick={abrirModalSubstituicao}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-4 text-xs font-bold text-[#0066e6] transition hover:bg-[#eef2f8] disabled:opacity-60 dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#38c6ff] dark:hover:bg-[#132c5c]"
                  >
                    <ArrowLeftRight
                      size={ICON_SIZE.sm}
                      strokeWidth={ICON_STROKE}
                      aria-hidden="true"
                    />
                    <span>Substituição de jogador</span>
                  </button>
                )}

                {/* Empréstimo antes de iniciar a partida — exibido apenas quando algum time do confronto está incompleto */}
                {dados.temTimesConfirmados &&
                  (faltamCasaNova > 0 || faltamVisitanteNova > 0) &&
                  jogadoresForaPreview.length > 0 && (
                    <div className="space-y-2 rounded-xl border border-[#bfdbfe] bg-[#e8f4ff]/50 p-3 text-xs">
                      <p className="font-bold text-[#021849] dark:text-[#7cc4ff]">
                        Emprestar jogador antes de iniciar (time incompleto)
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {(
                          [
                            { time: casaNova, faltam: faltamCasaNova },
                            { time: visitanteNova, faltam: faltamVisitanteNova },
                          ] as const
                        )
                          .filter((item) => item.faltam > 0)
                          .map(({ time: timeLado, faltam }) => {
                            const selecionados = new Set(
                              emprestadosPreview[timeLado] ?? [],
                            );
                            const qtdAtual = contagemJogadoresTime(timeLado);
                            return (
                              <div
                                key={timeLado}
                                className="rounded-lg border border-[#cbd5e1] bg-white p-2.5"
                              >
                                <p className="mb-1.5 flex items-center justify-between gap-1.5 font-bold text-[#1a1a2e]">
                                  <span className="flex items-center gap-1.5">
                                    <BolinhaCor
                                      letra={timeLado}
                                      nomesTimes={nomesTimes}
                                      tamanho="h-2 w-2"
                                    />
                                    <span>
                                      Completar{" "}
                                      {obterNomeCurtoTime(timeLado, nomesTimes)}
                                    </span>
                                  </span>
                                  <span className="text-[11px] font-semibold text-[#5a6270]">
                                    {qtdAtual}/{vagasEsperadasPorTime} · falta{" "}
                                    {faltam}
                                  </span>
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {jogadoresForaPreview.map((j) => {
                                    const ativo = selecionados.has(
                                      j.inscricaoId,
                                    );
                                    return (
                                      <button
                                        key={`prev-${timeLado}-${j.inscricaoId}`}
                                        type="button"
                                        onClick={() =>
                                          alternarEmprestadoPreview(
                                            timeLado,
                                            j.inscricaoId,
                                            faltam,
                                          )
                                        }
                                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                                          ativo
                                            ? "bg-[#0066e6] text-white"
                                            : "border border-[#cbd5e1] bg-[#f8fafc] text-[#334155] hover:bg-[#e2e8f0]"
                                        }`}
                                      >
                                        {j.apelido} (
                                        {obterNomeCurtoTime(
                                          j.time as TimeLetra,
                                          nomesTimes,
                                        )}
                                        )
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  )}

                {!dados.temTimesConfirmados && (
                  <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                    Dica: confirme o sorteio em Gestão → Sorteio para selecionar
                    os nomes dos jogadores nos gols e usar o comando de voz.
                  </p>
                )}

                {modalEmprestimoAberto &&
                  (faltamCasaNova > 0 || faltamVisitanteNova > 0) &&
                  jogadoresForaPreview.length > 0 &&
                  (() => {
                    const timesIncompletos = (
                      [
                        { time: casaNova, faltam: faltamCasaNova },
                        { time: visitanteNova, faltam: faltamVisitanteNova },
                      ] as const
                    ).filter((item) => item.faltam > 0);
                    const sugestoesManter = timesIncompletos
                      .map((item) => ({
                        ...item,
                        sugeridos: obterSugestaoManterTime(item.time),
                      }))
                      .filter(
                        (item) =>
                          item.sugeridos.length > 0 &&
                          (emprestadosPreview[item.time]?.length ?? 0) === 0,
                      );
                    const mostrarModoManter =
                      !trocandoEmprestimoModal && sugestoesManter.length > 0;

                    return (
                      <div
                        className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="titulo-modal-emprestimo"
                      >
                        <div className="w-full max-w-md space-y-4 rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-xl">
                          <div>
                            <h3
                              id="titulo-modal-emprestimo"
                              className="text-base font-extrabold text-[#1a1a2e]"
                            >
                              {mostrarModoManter
                                ? "Manter empréstimo anterior?"
                                : "Emprestar qual jogador?"}
                            </h3>
                            {mostrarModoManter ? (
                              <div className="mt-2 space-y-1.5 text-xs text-[#5a6270]">
                                {sugestoesManter.map((s) => (
                                  <p key={s.time}>
                                    Manter o empréstimo de{" "}
                                    <strong className="text-[#1a1a2e]">
                                      {s.sugeridos
                                        .map((j) => j.apelido)
                                        .join(", ")}
                                    </strong>{" "}
                                    no{" "}
                                    <strong className="text-[#1a1a2e]">
                                      {obterNomeTime(s.time, nomesTimes)}
                                    </strong>{" "}
                                    ({contagemJogadoresTime(s.time)}/
                                    {vagasEsperadasPorTime})?
                                  </p>
                                ))}
                              </div>
                            ) : (
                              <p className="mt-1 text-xs text-[#5a6270]">
                                Selecione quem de fora vai completar o time
                                incompleto antes de iniciar a partida:
                              </p>
                            )}
                          </div>

                          {!mostrarModoManter && (
                            <div className="space-y-2.5">
                              {timesIncompletos.map(({ time: timeLado, faltam }) => {
                                const selecionados = new Set(
                                  emprestadosPreview[timeLado] ?? [],
                                );
                                return (
                                  <div
                                    key={`modal-emp-${timeLado}`}
                                    className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3"
                                  >
                                    <p className="mb-2 flex items-center justify-between text-xs font-bold text-[#1a1a2e]">
                                      <span className="flex items-center gap-1.5">
                                        <BolinhaCor
                                          letra={timeLado}
                                          nomesTimes={nomesTimes}
                                          tamanho="h-2 w-2"
                                        />
                                        <span>
                                          Completar{" "}
                                          {obterNomeCurtoTime(
                                            timeLado,
                                            nomesTimes,
                                          )}
                                        </span>
                                      </span>
                                      <span className="text-[11px] font-semibold text-[#5a6270]">
                                        {contagemJogadoresTime(timeLado)}/
                                        {vagasEsperadasPorTime} · falta {faltam}
                                      </span>
                                    </p>
                                    <div className="flex flex-wrap gap-1.5">
                                      {jogadoresForaPreview.map((j) => {
                                        const ativo = selecionados.has(
                                          j.inscricaoId,
                                        );
                                        return (
                                          <button
                                            key={`modal-btn-${timeLado}-${j.inscricaoId}`}
                                            type="button"
                                            onClick={() =>
                                              alternarEmprestadoPreview(
                                                timeLado,
                                                j.inscricaoId,
                                                faltam,
                                              )
                                            }
                                            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                                              ativo
                                                ? "bg-[#0066e6] text-white"
                                                : "border border-[#cbd5e1] bg-white text-[#334155] hover:bg-[#e2e8f0]"
                                            }`}
                                          >
                                            {j.apelido} (
                                            {obterNomeCurtoTime(
                                              j.time as TimeLetra,
                                              nomesTimes,
                                            )}
                                            )
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          <div className="flex flex-wrap justify-end gap-2 pt-1">
                            <button
                              type="button"
                              disabled={processando}
                              onClick={() => {
                                setModalEmprestimoAberto(false);
                                setTrocandoEmprestimoModal(false);
                              }}
                              className="inline-flex min-h-10 items-center rounded-xl border border-[#cbd5e1] bg-white px-3 py-2 text-xs font-bold text-[#475569] hover:bg-[#f8fafc]"
                            >
                              Cancelar
                            </button>
                            {mostrarModoManter ? (
                              <>
                                <button
                                  type="button"
                                  disabled={processando}
                                  onClick={() =>
                                    setTrocandoEmprestimoModal(true)
                                  }
                                  className="inline-flex min-h-10 items-center rounded-xl border border-[#cbd5e1] bg-white px-3 py-2 text-xs font-bold text-[#1a1a2e] hover:bg-[#f8fafc]"
                                >
                                  Trocar jogador
                                </button>
                                <button
                                  type="button"
                                  disabled={processando}
                                  onClick={() => {
                                    const proximoPreview: Partial<
                                      Record<TimeLetra, string[]>
                                    > = { ...emprestadosPreview };
                                    for (const s of sugestoesManter) {
                                      proximoPreview[s.time] = s.sugeridos.map(
                                        (j) => j.inscricaoId,
                                      );
                                    }
                                    setEmprestadosPreview(proximoPreview);
                                    setModalEmprestimoAberto(false);
                                    if (
                                      dados.goleirosFixosSorteio &&
                                      dados.partidas.length === 0
                                    ) {
                                      setModalRankingFixosAberto(true);
                                      return;
                                    }
                                    void executarInicioPartida(
                                      undefined,
                                      proximoPreview,
                                    );
                                  }}
                                  className="inline-flex min-h-10 items-center rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#0052bd]"
                                >
                                  Sim, manter e iniciar
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={processando}
                                  onClick={() => {
                                    setModalEmprestimoAberto(false);
                                    setTrocandoEmprestimoModal(false);
                                    if (
                                      dados.goleirosFixosSorteio &&
                                      dados.partidas.length === 0
                                    ) {
                                      setModalRankingFixosAberto(true);
                                      return;
                                    }
                                    void executarInicioPartida();
                                  }}
                                  className="inline-flex min-h-10 items-center rounded-xl border border-[#cbd5e1] bg-white px-3 py-2 text-xs font-bold text-[#475569] hover:bg-[#f8fafc]"
                                >
                                  Sem empréstimo
                                </button>
                                <button
                                  type="button"
                                  disabled={processando}
                                  onClick={() => {
                                    setModalEmprestimoAberto(false);
                                    setTrocandoEmprestimoModal(false);
                                    if (
                                      dados.goleirosFixosSorteio &&
                                      dados.partidas.length === 0
                                    ) {
                                      setModalRankingFixosAberto(true);
                                      return;
                                    }
                                    void executarInicioPartida();
                                  }}
                                  className="inline-flex min-h-10 items-center rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#0052bd]"
                                >
                                  Confirmar e iniciar
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                {modalRankingFixosAberto && (
                  <div
                    className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="titulo-modal-ranking-fixos"
                  >
                    <div className="w-full max-w-md space-y-4 rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-xl">
                      <div>
                        <h3
                          id="titulo-modal-ranking-fixos"
                          className="text-base font-extrabold text-[#1a1a2e]"
                        >
                          Como esta rodada conta no Ranking?
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-[#5a6270]">
                          O sorteio está no modo <strong>2 Goleiros Fixos</strong>. Defina antes da 1ª partida como os pontos entram no Ranking geral (os placares, artilharia do dia e histórico continuam normais):
                        </p>
                      </div>

                      <div className="space-y-2">
                        {(
                          [
                            {
                              id: "anulado",
                              titulo: "Anular Ranking desta rodada (Recomendado)",
                              desc: "Não altera vitórias, gols nem média dos goleiros no Ranking geral.",
                            },
                            {
                              id: "apenas_presenca",
                              titulo: "Contar apenas Presença",
                              desc: "Computa presença dos participantes na rodada, sem contar gols ou vitórias.",
                            },
                            {
                              id: "normal",
                              titulo: "Contar Ranking normalmente",
                              desc: "Computa partidas, vitórias, gols e estatísticas dos goleiros fixos.",
                            },
                          ] as const
                        ).map((op) => {
                          const marcado = rankingModoEscolhido === op.id;
                          return (
                            <button
                              key={op.id}
                              type="button"
                              onClick={() => setRankingModoEscolhido(op.id)}
                              className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
                                marcado
                                  ? "border-[#0066e6] bg-[#e8f4ff]/70 ring-2 ring-[#0066e6]/20"
                                  : "border-[#e2e8f0] bg-white hover:border-[#cbd5e1]"
                              }`}
                            >
                              <span
                                className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                                  marcado
                                    ? "border-[#0066e6] bg-[#0066e6]"
                                    : "border-[#cbd5e1]"
                                }`}
                              >
                                {marcado && (
                                  <span className="h-1.5 w-1.5 rounded-full bg-white" />
                                )}
                              </span>
                              <div>
                                <p className="text-xs font-extrabold text-[#1a1a2e]">
                                  {op.titulo}
                                </p>
                                <p className="mt-0.5 text-[11px] text-[#5a6270]">
                                  {op.desc}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap justify-end gap-2 pt-1">
                        <button
                          type="button"
                          disabled={processando}
                          onClick={() => setModalRankingFixosAberto(false)}
                          className="inline-flex min-h-10 items-center rounded-xl border border-[#cbd5e1] bg-white px-4 py-2 text-xs font-bold text-[#475569] hover:bg-[#f8fafc] disabled:opacity-50"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={processando}
                          onClick={() =>
                            void executarInicioPartida(rankingModoEscolhido)
                          }
                          className="inline-flex min-h-10 items-center rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#0052bd] disabled:opacity-50"
                        >
                          {processando
                            ? "Iniciando..."
                            : "Confirmar e iniciar 1ª partida"}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </section>
            )
          )}

          {/* Classificação do dia (oculta com partida rolando e recolhida por padrão até clicar) */}
          {!partidaAtiva && (
          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 shadow-sm sm:p-5">
            <div
              className={`flex items-center justify-between gap-2 ${
                classificacaoExpandida ? "mb-3" : ""
              }`}
            >
              <button
                type="button"
                aria-expanded={classificacaoExpandida}
                onClick={() => setClassificacaoExpandida((prev) => !prev)}
                className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
              >
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#1a1a2e] sm:text-sm">
                  {encerradas.length === 0
                    ? "Classificação do dia"
                    : dados.partidasDiaEncerradas
                      ? `Classificação do dia (${encerradas.length} ${
                          encerradas.length === 1 ? "encerrada" : "encerradas"
                        })`
                      : `Classificação do dia rolando (${encerradas.length} ${
                          encerradas.length === 1 ? "encerrada" : "encerradas"
                        })`}
                </h2>
                <ChevronDown
                  size={16}
                  strokeWidth={2.2}
                  aria-hidden="true"
                  className={`shrink-0 text-[#5a6270] transition-transform ${
                    classificacaoExpandida ? "rotate-180" : ""
                  }`}
                />
              </button>
              {encerradas.length > 0 && (
                <a
                  href={dados.whatsappResumoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    try {
                      const texto = new URL(
                        dados.whatsappResumoUrl,
                      ).searchParams.get("text");
                      if (texto && navigator.clipboard?.writeText) {
                        void navigator.clipboard.writeText(texto).then(
                          () => {
                            setToastTipo("sucesso");
                            setToastMsg("Resumo copiado! Abrindo WhatsApp...");
                          },
                          () => {},
                        );
                      }
                    } catch {
                      // Segue abrindo o link do WhatsApp normalmente
                    }
                  }}
                  title="Copiar resultado e abrir no WhatsApp"
                  aria-label="Copiar resultado e abrir no WhatsApp"
                  className="inline-flex shrink-0 items-center justify-center rounded-full p-1 transition hover:scale-105 hover:opacity-90"
                >
                  <WhatsappIcon className="h-7 w-7" />
                </a>
              )}
            </div>

            {classificacaoExpandida && (
              <>
                {encerradas.length > 0 &&
                  (() => {
                    const ultima = encerradas[encerradas.length - 1];
                    const vencedorLetra: TimeLetra | null =
                      ultima.vencedor === "A" ||
                      ultima.vencedor === "B" ||
                      ultima.vencedor === "C" ||
                      ultima.vencedor === "D"
                        ? ultima.vencedor
                        : null;
                    return (
                      <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-[#bfdbfe] bg-[#e8f4ff]/60 px-3 py-2 text-[0.7rem] sm:text-xs">
                        <span className="flex min-w-0 flex-wrap items-center gap-1.5 font-extrabold text-[#1a1a2e]">
                          <span className="uppercase tracking-wider text-[#0066e6]">
                            Última #{ultima.numero}:
                          </span>
                          <span>
                            {obterNomeCurtoTime(ultima.time_casa, nomesTimes)}
                          </span>
                          <span className="rounded bg-white px-1.5 py-0.5 font-black tabular-nums">
                            {ultima.gols_casa} × {ultima.gols_visitante}
                          </span>
                          <span>
                            {obterNomeCurtoTime(
                              ultima.time_visitante,
                              nomesTimes,
                            )}
                          </span>
                        </span>
                        {vencedorLetra ? (
                          <span
                            title={`Vitória ${obterNomeTime(vencedorLetra, nomesTimes)}`}
                            aria-label={`Vitória ${obterNomeTime(vencedorLetra, nomesTimes)}`}
                            className="inline-flex shrink-0 items-center gap-1.5"
                          >
                            <Trophy
                              size={14}
                              strokeWidth={ICON_STROKE}
                              className="text-amber-400"
                              aria-hidden="true"
                            />
                            <BolinhaCor
                              letra={vencedorLetra}
                              nomesTimes={nomesTimes}
                              tamanho="h-3 w-3"
                            />
                          </span>
                        ) : ultima.vencedor === "empate" ? (
                          <span
                            title="Empate"
                            className="shrink-0 text-[0.7rem] font-semibold text-[#5a6270]"
                          >
                            Empate
                          </span>
                        ) : null}
                      </div>
                    );
                  })()}

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#e2e8f0] text-xs uppercase text-[#5a6270]">
                      <tr>
                        <th className="py-2 pr-2">Time</th>
                        <th className="w-10 py-2 text-center">J</th>
                        <th className="w-10 py-2 text-center">V</th>
                        <th className="w-10 py-2 text-center">E</th>
                        <th className="w-10 py-2 text-center">D</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f1f5f9]">
                      {dados.classificacao.map((c) => (
                        <tr key={c.time}>
                          <td className="py-2.5 pr-2 font-bold text-[#1a1a2e]">
                            <span className="inline-flex items-center gap-2">
                              <BolinhaCor
                                letra={c.time}
                                nomesTimes={nomesTimes}
                              />
                              <span>{obterNomeTime(c.time, nomesTimes)}</span>
                            </span>
                          </td>
                          <td className="py-2.5 text-center font-medium text-[#5a6270]">
                            {c.jogos}
                          </td>
                          <td className="py-2.5 text-center font-extrabold text-[#0066e6]">
                            {c.vitorias}
                          </td>
                          <td className="py-2.5 text-center text-[#5a6270]">
                            {c.empates}
                          </td>
                          <td className="py-2.5 text-center text-[#5a6270]">
                            {c.derrotas}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-2.5 text-xs text-[#475569]">
                  Empate não contabiliza vitória —{" "}
                  {dados.configPartidas.regra_empate === "manual"
                    ? "ADM/Fiscal define quem sai."
                    : dados.configPartidas.regra_empate === "saem_os_dois"
                      ? "saem os 2 times e entram os 2 de fora."
                      : dados.configPartidas.regra_empate ===
                          "sai_quem_entrou_por_ultimo"
                        ? "sai quem entrou por último."
                        : "sai o vencedor anterior."}
                </p>
              </>
            )}
          </section>
          )}

          {/* Artilharia e assistências (oculta com partida rolando) */}
          {!partidaAtiva && dados.ranking.length > 0 && (
            <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 shadow-sm sm:p-5">
              <h2 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-[#1a1a2e] sm:text-sm">
                Artilharia e assistências
              </h2>
              <ul className="divide-y divide-[#f1f5f9] text-xs">
                {dados.ranking.map((j, idx) => (
                  <li
                    key={j.inscricaoId}
                    className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                  >
                    <span className="flex min-w-0 items-center gap-1.5 font-semibold text-[#1a1a2e]">
                      <span className="truncate">
                        {idx + 1}. {j.apelido}
                      </span>
                      {j.ehSubstituto && (
                        <>
                          {j.ehConvidado ? (
                            <span
                              title="Convidado (substituição)"
                              aria-label="Convidado (substituição)"
                              className="inline-flex shrink-0 items-center text-amber-600 dark:text-amber-400"
                            >
                              <CircleUserRound
                                size={14}
                                strokeWidth={2.2}
                                aria-hidden="true"
                              />
                            </span>
                          ) : (
                            <span
                              title="Membro (substituição)"
                              aria-label="Membro (substituição)"
                              className="inline-flex shrink-0 items-center text-[#0066e6] dark:text-[#38c6ff]"
                            >
                              <Users
                                size={14}
                                strokeWidth={2.2}
                                aria-hidden="true"
                              />
                            </span>
                          )}
                          <span
                            title="Entrou por substituição"
                            aria-label="Entrou por substituição"
                            className="inline-flex shrink-0 items-center text-[#0066e6] dark:text-[#38c6ff]"
                          >
                            <ArrowUpDown
                              size={14}
                              strokeWidth={2.3}
                              aria-hidden="true"
                            />
                          </span>
                        </>
                      )}
                      {j.time ? (
                        <span className="shrink-0 font-normal text-[#5a6270]">
                          (
                          {j.time === "FIXO"
                            ? "★ Fixo"
                            : obterNomeTime(j.time, nomesTimes)}
                          )
                        </span>
                      ) : null}
                    </span>
                    <span className="shrink-0 font-bold text-[#1a1a2e]">
                      {j.gols} gol{j.gols === 1 ? "" : "s"}
                      {j.assistencias > 0
                        ? ` · ${j.assistencias} assist.`
                        : ""}
                    </span>
                  </li>
                ))}
              </ul>
              {dados.ranking.some((j) => j.ehSubstituto) && (
                <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[#f1f5f9] pt-2.5 text-[11px] text-[#5a6270] dark:border-[#1e3a6e]/70 dark:text-[#9fb3d1]">
                  <span className="inline-flex items-center gap-1">
                    <Users
                      size={12}
                      strokeWidth={2.2}
                      className="text-[#0066e6] dark:text-[#38c6ff]"
                      aria-hidden="true"
                    />
                    Membro
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CircleUserRound
                      size={12}
                      strokeWidth={2.2}
                      className="text-amber-600 dark:text-amber-400"
                      aria-hidden="true"
                    />
                    Convidado
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <ArrowUpDown
                      size={12}
                      strokeWidth={2.3}
                      className="text-[#0066e6] dark:text-[#38c6ff]"
                      aria-hidden="true"
                    />
                    Substituto
                  </span>
                </div>
              )}
            </section>
          )}

          {/* Prorrogação do horário de término do dia (evita encerramento automático; oculta com partida rolando) */}
          {!partidaAtiva &&
            !dados.partidasDiaEncerradas &&
            dados.permissoes.podeControlar &&
            dados.fimJogoPrevistoIso && (
              <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 shadow-sm sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[#1a1a2e]">
                      Término previsto do dia
                    </p>
                    <p className="mt-0.5 text-xs text-[#5a6270]">
                      Horário limite:{" "}
                      <strong className="text-[#1a1a2e]">
                        {new Intl.DateTimeFormat("pt-BR", {
                          timeZone: dados.grupo.fuso || "America/Sao_Paulo",
                          hour: "2-digit",
                          minute: "2-digit",
                        }).format(new Date(dados.fimJogoPrevistoIso))}
                      </strong>
                      {dados.fimProrrogado ? " (prorrogado)" : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={prorrogandoDia}
                      onClick={() => void prorrogarTerminoDia({ minutos: 15 })}
                      className="rounded-lg border border-[#bfdbfe] bg-[#e8f4ff] px-2.5 py-1.5 text-xs font-bold text-[#0066e6] transition hover:bg-[#d6ebff] disabled:opacity-50"
                    >
                      +15 min
                    </button>
                    <button
                      type="button"
                      disabled={prorrogandoDia}
                      onClick={() => void prorrogarTerminoDia({ minutos: 30 })}
                      className="rounded-lg border border-[#bfdbfe] bg-[#e8f4ff] px-2.5 py-1.5 text-xs font-bold text-[#0066e6] transition hover:bg-[#d6ebff] disabled:opacity-50"
                    >
                      +30 min
                    </button>
                    <button
                      type="button"
                      disabled={prorrogandoDia}
                      onClick={() =>
                        setMostrarHorarioPersonalizado((v) => !v)
                      }
                      className="rounded-lg border border-[#cbd5e1] bg-[#f8fafc] px-2.5 py-1.5 text-xs font-semibold text-[#1a1a2e] transition hover:bg-[#f1f5f9] disabled:opacity-50"
                    >
                      Horário
                    </button>
                  </div>
                </div>

                {mostrarHorarioPersonalizado && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#e2e8f0] pt-3">
                    <input
                      type="time"
                      aria-label="Novo horário de término do dia"
                      value={horarioPersonalizado}
                      onChange={(e) => setHorarioPersonalizado(e.target.value)}
                      className="h-9 rounded-lg border border-[#cbd5e1] bg-[#f8fafc] px-2.5 text-xs text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                    />
                    <button
                      type="button"
                      disabled={prorrogandoDia || !horarioPersonalizado}
                      onClick={() =>
                        void prorrogarTerminoDia({
                          horario: horarioPersonalizado,
                        })
                      }
                      className="h-9 rounded-lg bg-[#0066e6] px-3 text-xs font-bold text-white transition hover:bg-[#0052bd] disabled:opacity-50"
                    >
                      {prorrogandoDia ? "Aplicando..." : "Aplicar"}
                    </button>
                  </div>
                )}
              </section>
            )}

          {/* Encerrar partidas do dia posicionado no final da tela para evitar toque acidental */}
          {!partidaAtiva &&
            !dados.partidasDiaEncerradas &&
            dados.permissoes.podeControlar &&
            encerradas.length > 0 && (
              <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 shadow-sm sm:p-5">
                <button
                  type="button"
                  disabled={processando}
                  onClick={() => {
                    setConfirmouEncerrarDia(false);
                    setModalEncerrarDiaAberto(true);
                  }}
                  className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-red-300 bg-red-50/70 px-4 text-xs font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-60 dark:border-red-400/50 dark:bg-red-500/20 dark:text-red-200 dark:hover:bg-red-500/30"
                >
                  <Flag size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
                  <span>Encerrar partidas do dia</span>
                </button>
              </section>
            )}
        </>
      )}

      {/* Modal de confirmação para cancelar partida iniciada por engano */}
      {modalSubstituicaoAberto && dados && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-substituicao"
          onClick={() => !processando && setModalSubstituicaoAberto(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#021849]/75 p-4 backdrop-blur-xs"
        >
          {(() => {
            const letrasTimesSub = obterLetrasTimes(dados.quantidadeTimes);
            const jogadoresDoTimeSub = (dados.jogadoresTimes ?? []).filter(
              (j) => j.time === subTime,
            );
            const apelidosEmTimes = new Set(
              (dados.jogadoresTimes ?? []).map((j) =>
                j.apelido.trim().toLowerCase(),
              ),
            );
            const termoBusca = subBuscaMembro.trim().toLowerCase();
            const membrosFiltrados = (dados.membrosGrupo ?? []).filter((m) => {
              const jaEscalado = apelidosEmTimes.has(
                m.apelido.trim().toLowerCase(),
              );
              if (jaEscalado) return false;
              if (!termoBusca) return true;
              return m.apelido.toLowerCase().includes(termoBusca);
            });

            return (
              <div
                onClick={(e) => e.stopPropagation()}
                className="relative mt-6 w-full max-w-md space-y-4 rounded-2xl border border-[#cbd5e1] bg-white px-4 pb-4 pt-9 shadow-2xl dark:border-[#1e3a6e] dark:bg-[#0c1d3a]"
              >
                <ModalIdentidadeTopo />

                <div className="flex items-start justify-between gap-2 border-b border-[#e2e8f0] pb-2.5 dark:border-[#1e3a6e]">
                  <div>
                    <h3
                      id="titulo-modal-substituicao"
                      className="text-base font-extrabold text-[#0f172a] dark:text-[#f0f4f9]"
                    >
                      Substituição de jogador
                    </h3>
                    <p className="text-xs text-[#475569] dark:text-[#9fb3d1]">
                      Troque quem faltou ou saiu antes de iniciar a partida
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={processando}
                    onClick={() => setModalSubstituicaoAberto(false)}
                    className="shrink-0 text-xs font-bold text-[#475569] hover:underline dark:text-[#9fb3d1]"
                  >
                    Fechar
                  </button>
                </div>

                <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-0.5">
                  {/* 1. Em qual time será a substituição? */}
                  <div className="space-y-2.5">
                    <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#475569] dark:text-[#9fb3d1]">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0066e6] text-[11px] font-black text-white">
                        1
                      </span>
                      <span>Em qual time será a substituição?</span>
                    </p>
                    <div
                      className={`grid gap-1.5 ${
                        letrasTimesSub.length <= 2
                          ? "grid-cols-2"
                          : letrasTimesSub.length === 4
                            ? "grid-cols-2 sm:grid-cols-4"
                            : "grid-cols-3"
                      }`}
                    >
                      {letrasTimesSub.map((letra) => {
                        const ativo = subTime === letra;
                        return (
                          <button
                            key={letra}
                            type="button"
                            onClick={() => {
                              setSubTime(letra);
                              const lista = (dados.jogadoresTimes ?? []).filter(
                                (j) => j.time === letra,
                              );
                              setSubSaiInscricaoId(lista[0]?.inscricaoId ?? "");
                            }}
                            className={`flex min-h-10 items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-bold transition ${
                              ativo
                                ? "border-[#0066e6] bg-[#0066e6] text-white"
                                : "border-[#cbd5e1] bg-[#f8fafc] text-[#0f172a] hover:bg-[#eef2f8] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#f0f4f9] dark:hover:bg-[#132c5c]"
                            }`}
                          >
                            <BolinhaCor
                              letra={letra}
                              nomesTimes={nomesTimes}
                              tamanho="h-2.5 w-2.5"
                            />
                            <span className="truncate">
                              {obterNomeCurtoTime(letra, nomesTimes)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. Quem sai do time? */}
                  <div className="space-y-2.5 border-t-2 border-[#cbd5e1] pt-4 dark:border-[#1e3a6e]">
                    <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#475569] dark:text-[#9fb3d1]">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0066e6] text-[11px] font-black text-white">
                        2
                      </span>
                      <span>Quem sai do time?</span>
                    </p>
                    {jogadoresDoTimeSub.length === 0 ? (
                      <p className="rounded-xl border border-[#cbd5e1] bg-[#f8fafc] p-3 text-center text-xs text-[#475569] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#9fb3d1]">
                        Nenhum jogador alocado neste time.
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 gap-1.5">
                        {jogadoresDoTimeSub.map((j) => {
                          const selecionado =
                            subSaiInscricaoId === j.inscricaoId;
                          return (
                            <button
                              key={j.inscricaoId}
                              type="button"
                              onClick={() => setSubSaiInscricaoId(j.inscricaoId)}
                              className={`flex min-h-10 items-center justify-between gap-1.5 rounded-xl border px-3 text-left text-xs font-bold transition ${
                                selecionado
                                  ? "border-[#0066e6] bg-[#0066e6] text-white"
                                  : "border-[#cbd5e1] bg-[#f8fafc] text-[#0f172a] hover:bg-[#eef2f8] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#f0f4f9] dark:hover:bg-[#132c5c]"
                              }`}
                            >
                              <span className="truncate">{j.apelido}</span>
                              {selecionado && (
                                <span className="shrink-0">✓</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* 3. Quem entra no lugar? */}
                  <div className="space-y-2.5 border-t-2 border-[#cbd5e1] pt-4 dark:border-[#1e3a6e]">
                    <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#475569] dark:text-[#9fb3d1]">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0066e6] text-[11px] font-black text-white">
                        3
                      </span>
                      <span>Quem entra no lugar?</span>
                    </p>

                    <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#cbd5e1] bg-[#f8fafc] p-1 dark:border-[#1e3a6e] dark:bg-[#071633]">
                      <button
                        type="button"
                        onClick={() => setSubModoEntrada("membro")}
                        className={`min-h-9 rounded-lg text-xs font-bold transition ${
                          subModoEntrada === "membro"
                            ? "bg-[#0066e6] text-white shadow-xs"
                            : "text-[#475569] dark:text-[#9fb3d1]"
                        }`}
                      >
                        Membro cadastrado
                      </button>
                      <button
                        type="button"
                        onClick={() => setSubModoEntrada("convidado")}
                        className={`min-h-9 rounded-lg text-xs font-bold transition ${
                          subModoEntrada === "convidado"
                            ? "bg-[#0066e6] text-white shadow-xs"
                            : "text-[#475569] dark:text-[#9fb3d1]"
                        }`}
                      >
                        Convidado
                      </button>
                    </div>

                    {subModoEntrada === "membro" ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={subBuscaMembro}
                          onChange={(e) => setSubBuscaMembro(e.target.value)}
                          placeholder="Pesquisar membro por nome ou apelido..."
                          className="h-10 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 text-xs font-medium text-[#0f172a] outline-none focus:border-[#0066e6] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#f0f4f9]"
                        />
                        <div className="grid max-h-40 grid-cols-2 gap-1.5 overflow-y-auto pr-0.5">
                          {membrosFiltrados.length === 0 ? (
                            <p className="col-span-2 py-2 text-center text-xs text-[#475569] dark:text-[#9fb3d1]">
                              Nenhum membro disponível encontrado. Use a aba{" "}
                              <strong>Convidado</strong>.
                            </p>
                          ) : (
                            membrosFiltrados.map((m) => {
                              const selecionado = subMembroEntrarId === m.id;
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() => setSubMembroEntrarId(m.id)}
                                  className={`flex min-h-10 items-center justify-between gap-1.5 rounded-xl border px-3 text-left text-xs font-bold transition ${
                                    selecionado
                                      ? "border-[#0066e6] bg-[#0066e6] text-white"
                                      : "border-[#cbd5e1] bg-[#f8fafc] text-[#0f172a] hover:bg-[#eef2f8] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#f0f4f9] dark:hover:bg-[#132c5c]"
                                  }`}
                                >
                                  <span className="truncate">{m.apelido}</span>
                                  {selecionado && (
                                    <span className="shrink-0">✓</span>
                                  )}
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={subConvidadoNome}
                          onChange={(e) => setSubConvidadoNome(e.target.value)}
                          maxLength={40}
                          placeholder="Digite o nome do convidado (ex.: João)"
                          className="h-10 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 text-xs font-medium text-[#0f172a] outline-none focus:border-[#0066e6] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#f0f4f9]"
                        />
                        <p className="text-[11px] text-[#475569] dark:text-[#9fb3d1]">
                          O convidado entra imediatamente no time escolhido para esta rodada (inclusive para gols e assistências).
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 border-t border-[#e2e8f0] pt-3 dark:border-[#1e3a6e]">
                  <button
                    type="button"
                    disabled={processando}
                    onClick={() => setModalSubstituicaoAberto(false)}
                    className="min-h-11 rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-4 text-xs font-bold text-[#475569] hover:bg-[#eef2f8] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#9fb3d1]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={
                      processando ||
                      !subSaiInscricaoId ||
                      (subModoEntrada === "membro"
                        ? !subMembroEntrarId
                        : subConvidadoNome.trim().length < 2)
                    }
                    onClick={() => void confirmarSubstituicao()}
                    className="min-h-11 rounded-xl bg-[#0066e6] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-50"
                  >
                    {processando ? "Salvando..." : "Confirmar substituição"}
                  </button>
                </div>

                <ModalIdentidadeRodape />
              </div>
            );
          })()}
        </div>
      )}

      {modalCancelarPartidaAberto && partidaAtiva && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-cancelar-partida"
          onClick={() => !processando && setModalCancelarPartidaAberto(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#021849]/75 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative mt-6 w-full max-w-md space-y-5 rounded-2xl border border-[#cbd5e1] bg-white px-6 pb-6 pt-11 shadow-2xl dark:border-[#1e3a6e] dark:bg-[#0c1d3a]"
          >
            <ModalIdentidadeTopo />
            <div className="space-y-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-red-700 dark:bg-red-500/15 dark:text-red-300">
                <AlertTriangle size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
                <span>Atenção</span>
              </span>
              <h3
                id="titulo-modal-cancelar-partida"
                className="text-xl font-black leading-snug text-[#0f172a] dark:text-[#f0f4f9]"
              >
                Cancelar esta partida?
              </h3>
              <p className="text-sm leading-relaxed text-[#475569] dark:text-[#9fb3d1]">
                A partida atual será descartada e não contará no placar, na classificação nem nas estatísticas do dia.
              </p>
            </div>

            <div className="space-y-1 rounded-xl border border-red-200 bg-red-50/70 px-4 py-3.5 text-sm dark:border-red-500/30 dark:bg-red-500/10">
              <p className="text-xs font-extrabold uppercase tracking-wider text-red-700 dark:text-red-300">
                Partida em aberto
              </p>
              <p className="font-bold text-[#0f172a] dark:text-[#f0f4f9]">
                {obterNomeTime(partidaAtiva.time_casa, nomesTimes)} ({partidaAtiva.gols_casa}) × ({partidaAtiva.gols_visitante}) {obterNomeTime(partidaAtiva.time_visitante, nomesTimes)}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={processando}
                onClick={() => setModalCancelarPartidaAberto(false)}
                className="min-h-12 rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-4 text-sm font-bold text-[#475569] hover:bg-[#eef2f8] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#9fb3d1]"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={processando}
                onClick={() => void acaoPartida("cancelar")}
                className="min-h-12 rounded-xl bg-red-600 px-4 text-sm font-extrabold text-white shadow-sm transition hover:bg-red-700 disabled:opacity-60"
              >
                {processando ? "Cancelando..." : "Sim, cancelar"}
              </button>
            </div>
            <ModalIdentidadeRodape />
          </div>
        </div>
      )}

      {modalEncerrarDiaAberto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-encerrar-dia"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#021849]/70 p-4 backdrop-blur-[2px]"
        >
          <div
            ref={modalEncerrarRef}
            tabIndex={-1}
            className="relative mt-6 w-full max-w-md space-y-5 rounded-2xl border border-[#e2e8f0] bg-white px-6 pb-5 pt-9 shadow-2xl dark:border-[#1e3a6e] dark:bg-[#0c1d3a]"
          >
            <ModalIdentidadeTopo />

            <div className="space-y-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-red-700">
                <AlertTriangle size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
                <span>Atenção</span>
              </span>
              <h3
                id="titulo-modal-encerrar-dia"
                className="text-xl font-black leading-snug text-[#1a1a2e]"
              >
                Encerrar todas as partidas do dia?
              </h3>
              <p className="text-sm leading-relaxed text-[#5a6270]">
                Esta ação{" "}
                <strong className="text-red-700">
                  encerrará todas as partidas do dia
                </strong>{" "}
                e fechará a rodada de hoje. Não será possível iniciar novas
                partidas até que um <strong>ADM</strong> reabra o dia.
              </p>
            </div>

            <div className="space-y-1 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-4 py-3 text-xs">
              <p className="font-extrabold text-[#0066e6]">Resumo de hoje</p>
              <p className="text-[#5a6270]">
                •{" "}
                <strong className="text-[#1a1a2e]">
                  {encerradas.length}{" "}
                  {encerradas.length === 1
                    ? "partida encerrada"
                    : "partidas encerradas"}
                </strong>{" "}
                serão consolidadas no ranking e histórico.
              </p>
            </div>

            <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-red-200 bg-red-50/60 p-4 text-sm font-semibold text-[#1a1a2e]">
              <input
                type="checkbox"
                checked={confirmouEncerrarDia}
                onChange={(e) => setConfirmouEncerrarDia(e.target.checked)}
                className="h-5 w-5 shrink-0 accent-red-600"
              />
              <span>
                Confirmo que desejo encerrar todas as partidas de hoje.
              </span>
            </label>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                ref={cancelarEncerrarRef}
                type="button"
                disabled={processando}
                onClick={() => {
                  setModalEncerrarDiaAberto(false);
                  setConfirmouEncerrarDia(false);
                }}
                className="min-h-12 rounded-xl border border-[#cbd5e1] bg-white px-4 text-sm font-bold text-[#5a6270] hover:bg-[#f8fafc]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={processando || !confirmouEncerrarDia}
                onClick={encerrarPartidasDoDia}
                className="min-h-12 rounded-xl bg-red-600 px-4 text-sm font-extrabold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {processando ? "Encerrando..." : "Sim, encerrar dia"}
              </button>
            </div>

            <ModalIdentidadeRodape />
          </div>
        </div>
      )}

      {/* Modal de confirmação para ADM reabrir partidas do dia */}
      {modalReabrirDiaAberto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-reabrir-dia"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#021849]/60 p-4 backdrop-blur-[2px]"
        >
          <div
            ref={modalReabrirRef}
            tabIndex={-1}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-2xl"
          >
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e8f4ff] px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wider text-[#0066e6]">
                <Unlock size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
                <span>Ação de ADM</span>
              </span>
              <h3
                id="titulo-modal-reabrir-dia"
                className="text-lg font-extrabold text-[#1a1a2e]"
              >
                Reabrir partidas do dia?
              </h3>
              <p className="text-xs leading-relaxed text-[#5a6270]">
                As partidas já registradas hoje serão mantidas no placar e na
                classificação, e você e os fiscais poderão iniciar novas
                partidas normalmente.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                ref={cancelarReabrirRef}
                type="button"
                disabled={processando}
                onClick={() => setModalReabrirDiaAberto(false)}
                className="min-h-11 rounded-xl border border-[#cbd5e1] bg-white px-4 text-xs font-bold text-[#5a6270] hover:bg-[#f8fafc]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={processando}
                onClick={reabrirPartidasDoDia}
                className="min-h-11 rounded-xl bg-[#0066e6] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
              >
                {processando ? "Reabrindo..." : "Confirmar reabertura"}
              </button>
            </div>
          </div>
        </div>
      )}
    </PageContainer>
  );
}
