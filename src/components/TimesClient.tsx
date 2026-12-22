"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Lock,
  RefreshCw,
  Shuffle,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { AppLoader } from "@/src/components/AppLoader";
import { EscolherSorteioManualModal } from "@/src/components/EscolherSorteioManualModal";
import { useGrupos } from "@/src/components/GruposProvider";
import { useSelecaoGrupoSincronizada } from "@/src/components/GrupoSeletorTopo";
import { PageContainer } from "@/src/components/PageContainer";
import { Toast } from "@/src/components/Toast";
import { WhatsappIcon } from "@/src/components/WhatsappIcon";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import { formatarDataHoraFuso } from "@/src/domain/tempo";
import {
  formatarResponsaveisPermissao,
  type VisibilidadeGestaoPapeis,
} from "@/src/domain/permissoes";
import { obterTimesAtivos, type TimeLetra } from "@/src/domain/sorteio/tipos";

interface GrupoItem {
  id: string;
  nome: string;
}

interface AlocacaoPublica {
  inscricaoId: string;
  membroId: string;
  apelido: string;
  time: TimeLetra | "FIXO";
  papel: "goleiro" | "linha";
}

interface SorteioResumoItem {
  id: string;
  versao: number;
  tipo: "automatico" | "manual";
  status: "rascunho" | "confirmado" | "desatualizado" | "substituido";
  permitir_incompleto?: boolean;
  goleiros_fixos?: boolean;
  indice_repeticao: number;
  penalidade_total: number;
}

interface DetalheSorteioCache {
  sorteio: NonNullable<TimesData["sorteio"]>;
  alocacoes: AlocacaoPublica[];
  validacaoDura: TimesData["validacaoDura"];
  repeticao: TimesData["repeticao"];
}

interface TimesData {
  jogoId: string;
  grupoNome: string;
  fuso: string;
  jogoDataHora: string;
  quantidadeTimes?: number;
  podeGestao: boolean;
  visibilidadeTela?: VisibilidadeGestaoPapeis;
  partidaIniciada?: boolean;
  sorteioAutomaticoLiberado?: boolean;
  horarioSorteioAutomatico?: string;
  qtdAutomaticos?: number;
  sorteiosAutoExtrasLiberados?: boolean;
  limiteAutomaticos?: number;
  sorteios?: SorteioResumoItem[];
  detalhesPorSorteio?: Record<string, DetalheSorteioCache>;
  sorteio: {
    id: string;
    versao: number;
    tipo?: "automatico" | "manual";
    status: string;
    permitir_incompleto?: boolean;
    goleiros_fixos?: boolean;
    confirmado_em: string | null;
  } | null;
  alocacoes: AlocacaoPublica[];
  validacaoDura?: {
    valido: boolean;
    violacoes: Array<{ codigo: string; mensagem: string }>;
  } | null;
  repeticao?: {
    alerta: {
      nivel: "nenhum" | "amarelo" | "vermelho";
      mensagem: string | null;
      exigeJustificativa: boolean;
    };
  } | null;
}

export function TimesClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");
  const jogoIdQuery = searchParams.get("jogoId");
  const rapidoQuery = searchParams.get("rapido") === "1";
  const sorteioIdQuery = searchParams.get("sorteioId");

  const { grupos: gruposCtx } = useGrupos();
  const grupos = gruposCtx as GrupoItem[];
  const [grupoId] = useSelecaoGrupoSincronizada(grupos, grupoIdQuery);
  const [dados, setDados] = useState<TimesData | null>(null);
  const [carregando, setCarregando] = useState(
    () => gruposCtx.length > 0 || Boolean(jogoIdQuery),
  );
  const [grupoCarregado, setGrupoCarregado] = useState<string | null>(null);
  const loadSeqRef = useRef(0);

  const [cardSelecionadoId, setCardSelecionadoId] = useState<string | null>(
    sorteioIdQuery,
  );
  const [trocandoSorteio, setTrocandoSorteio] = useState(false);
  const [processandoAcao, setProcessandoAcao] = useState(false);
  const [acaoEmCurso, setAcaoEmCurso] = useState<
    "refazer" | "liberar" | "confirmar" | "manual" | null
  >(null);
  const [modalManualAberto, setModalManualAberto] = useState(false);
  const [justificativa, setJustificativa] = useState("");
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTipo, setToastTipo] = useState<"sucesso" | "erro">("sucesso");
  const [avisoErro, setAvisoErro] = useState<string | null>(null);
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

  const carregar = useCallback(
    async (
      idGrupo: string,
      sorteioId?: string,
      opcoes?: { jogoId?: string; rapido?: boolean },
    ) => {
      const seq = ++loadSeqRef.current;
      try {
        const jogoIdAlvo = opcoes?.jogoId || "atual";
        const paramsSort = new URLSearchParams();
        if (jogoIdAlvo === "atual") {
          paramsSort.set("grupoId", idGrupo);
        }
        if (sorteioId) paramsSort.set("sorteioId", sorteioId);
        if (opcoes?.rapido) paramsSort.set("rapido", "1");
        const querySort = paramsSort.toString()
          ? `?${paramsSort.toString()}`
          : "";

        const resSort = await fetch(
          `/api/jogos/${jogoIdAlvo}/sorteio-atual${querySort}`,
          { cache: "no-store" },
        );
        const jsonSort = await resSort.json();
        if (seq !== loadSeqRef.current) return;
        if (!resSort.ok) {
          setDados(null);
          return;
        }

        setDados({
          jogoId: jsonSort.jogo?.id ?? jogoIdAlvo,
          grupoNome: jsonSort.grupo?.nome ?? "",
          fuso: jsonSort.grupo?.fuso || "America/Sao_Paulo",
          jogoDataHora: jsonSort.jogo?.data_hora ?? "",
          quantidadeTimes: jsonSort.limites?.quantidadeTimes ?? 3,
          podeGestao: Boolean(jsonSort.permissoes?.podeGestao),
          visibilidadeTela: jsonSort.permissoes?.visibilidadeTela,
          partidaIniciada: Boolean(jsonSort.partidaIniciada),
          sorteioAutomaticoLiberado: jsonSort.sorteioAutomaticoLiberado,
          horarioSorteioAutomatico: jsonSort.horarioSorteioAutomatico,
          qtdAutomaticos: jsonSort.qtdAutomaticos,
          sorteiosAutoExtrasLiberados: jsonSort.sorteiosAutoExtrasLiberados,
          limiteAutomaticos: jsonSort.limiteAutomaticos,
          sorteios: jsonSort.sorteios ?? undefined,
          detalhesPorSorteio: jsonSort.detalhesPorSorteio ?? undefined,
          sorteio: jsonSort.sorteio ?? null,
          alocacoes: jsonSort.alocacoes ?? [],
          validacaoDura: jsonSort.validacaoDura ?? null,
          repeticao: jsonSort.repeticao ?? null,
        });

        const listaSorteios = (jsonSort.sorteios ?? []) as SorteioResumoItem[];
        const confirmado = listaSorteios.find((s) => s.status === "confirmado");
        if (sorteioId) {
          setCardSelecionadoId(jsonSort.sorteio?.id ?? sorteioId);
        } else if (confirmado) {
          setCardSelecionadoId(confirmado.id);
        } else if (jsonSort.permissoes?.podeGestao) {
          setCardSelecionadoId(null);
        } else {
          setCardSelecionadoId(jsonSort.sorteio?.id ?? null);
        }
      } finally {
        if (seq === loadSeqRef.current) {
          setGrupoCarregado(idGrupo);
          setCarregando(false);
        }
      }
    },
    [],
  );

  function aplicarTravaSePartidaIniciada(codigo?: string) {
    if (codigo !== "sorteio_bloqueado_partida_iniciada") return;
    setDados((prev) => (prev ? { ...prev, partidaIniciada: true } : prev));
    if (grupoId) {
      void carregar(grupoId, dados?.sorteio?.id, {
        jogoId: dados?.jogoId,
        rapido: true,
      });
    }
  }

  async function selecionarSorteio(sorteioId: string) {
    if (!dados?.jogoId || trocandoSorteio || processandoAcao) {
      return;
    }
    if (cardSelecionadoId === sorteioId) {
      setCardSelecionadoId(null);
      return;
    }
    if (sorteioId === dados.sorteio?.id) {
      setCardSelecionadoId(sorteioId);
      setAvisoErro(null);
      return;
    }
    const detalheEmMemoria = dados.detalhesPorSorteio?.[sorteioId];
    if (detalheEmMemoria) {
      setAvisoErro(null);
      setCardSelecionadoId(sorteioId);
      setDados((prev) =>
        prev
          ? {
              ...prev,
              sorteio: detalheEmMemoria.sorteio,
              alocacoes: detalheEmMemoria.alocacoes,
              validacaoDura: detalheEmMemoria.validacaoDura ?? null,
              repeticao: detalheEmMemoria.repeticao ?? null,
            }
          : prev,
      );
      return;
    }
    setTrocandoSorteio(true);
    setAvisoErro(null);
    try {
      const resSort = await fetch(
        `/api/jogos/${dados.jogoId}/sorteio-atual?sorteioId=${encodeURIComponent(sorteioId)}`,
        { cache: "no-store" },
      );
      const jsonSort = await resSort.json();
      if (!resSort.ok) return;
      setCardSelecionadoId(sorteioId);
      setDados((prev) =>
        prev
          ? {
              ...prev,
              podeGestao: jsonSort.permissoes?.podeGestao ?? prev.podeGestao,
              partidaIniciada:
                jsonSort.partidaIniciada ?? prev.partidaIniciada,
              qtdAutomaticos: jsonSort.qtdAutomaticos ?? prev.qtdAutomaticos,
              sorteiosAutoExtrasLiberados:
                jsonSort.sorteiosAutoExtrasLiberados ??
                prev.sorteiosAutoExtrasLiberados,
              limiteAutomaticos:
                jsonSort.limiteAutomaticos ?? prev.limiteAutomaticos,
              sorteios: jsonSort.sorteios ?? prev.sorteios,
              detalhesPorSorteio:
                jsonSort.detalhesPorSorteio ?? prev.detalhesPorSorteio,
              sorteio: jsonSort.sorteio ?? null,
              alocacoes: jsonSort.alocacoes ?? [],
              validacaoDura: jsonSort.validacaoDura ?? null,
              repeticao: jsonSort.repeticao ?? null,
            }
          : prev,
      );
    } finally {
      setTrocandoSorteio(false);
    }
  }

  async function refazerSorteio() {
    if (!dados?.jogoId || processandoAcao || dados.partidaIniciada) return;
    setProcessandoAcao(true);
    setAcaoEmCurso("refazer");
    try {
      const res = await fetch(`/api/jogos/${dados.jogoId}/sorteios/automatico`, {
        method: "POST",
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        mostrarErro(json.erro || "Não foi possível refazer o sorteio.");
        await carregar(grupoId, undefined, {
          jogoId: dados.jogoId,
          rapido: true,
        });
        return;
      }
      mostrarSucesso("Novo sorteio gerado! Selecione o que preferir para confirmar.");
      await carregar(grupoId, undefined, {
        jogoId: dados.jogoId,
        rapido: true,
      });
    } finally {
      setAcaoEmCurso(null);
      setProcessandoAcao(false);
    }
  }

  async function liberarMaisDoisSorteios() {
    if (!dados?.jogoId || processandoAcao || dados.partidaIniciada) return;
    setProcessandoAcao(true);
    setAcaoEmCurso("liberar");
    try {
      const res = await fetch(
        `/api/jogos/${dados.jogoId}/sorteios/liberar-extras`,
        { method: "POST", cache: "no-store" },
      );
      const json = await res.json();
      if (!res.ok) {
        mostrarErro(json.erro || "Não foi possível liberar mais 2 sorteios.");
        aplicarTravaSePartidaIniciada(json.codigo);
        return;
      }
      mostrarSucesso("Mais 2 sorteios automáticos liberados (limite 4/4)!");
      await carregar(grupoId, dados.sorteio?.id, {
        jogoId: dados.jogoId,
        rapido: true,
      });
    } finally {
      setAcaoEmCurso(null);
      setProcessandoAcao(false);
    }
  }

  async function abrirMontagemManualComBase(copiarDeSorteioId?: string) {
    if (!dados?.jogoId || processandoAcao || dados.partidaIniciada) return;
    setProcessandoAcao(true);
    try {
      const res = await fetch(`/api/jogos/${dados.jogoId}/sorteios/rascunho`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          permitirIncompleto: Boolean(dados.sorteio?.permitir_incompleto),
          goleirosFixos: Boolean(dados.sorteio?.goleiros_fixos),
          copiarDeSorteioId,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.sorteio?.id) {
        setModalManualAberto(false);
        mostrarErro(json.erro || "Não foi possível abrir montagem manual.");
        aplicarTravaSePartidaIniciada(json.codigo);
        return;
      }
      setModalManualAberto(false);
      router.push(
        `/gestao/sorteio?${grupoId ? `grupoId=${encodeURIComponent(grupoId)}&` : ""}sorteioId=${encodeURIComponent(json.sorteio.id)}`,
      );
    } finally {
      setProcessandoAcao(false);
    }
  }

  function clicarAjustarManual() {
    if (dados?.partidaIniciada) return;
    if ((dados?.sorteios?.length ?? 0) > 0) {
      setModalManualAberto(true);
      return;
    }
    router.push(
      grupoId ? `/gestao/sorteio?grupoId=${encodeURIComponent(grupoId)}` : "/gestao/sorteio",
    );
  }

  async function confirmarSorteioSelecionado() {
    if (!dados?.sorteio?.id || processandoAcao || dados.partidaIniciada) return;
    setProcessandoAcao(true);
    setAcaoEmCurso("confirmar");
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
        return;
      }
      mostrarSucesso("Sorteio confirmado e publicado para todos!");
      await carregar(grupoId, dados.sorteio.id, {
        jogoId: dados.jogoId,
        rapido: true,
      });
    } finally {
      setAcaoEmCurso(null);
      setProcessandoAcao(false);
    }
  }

  useEffect(() => {
    if (!grupoId) return;
    const usarJogoDaQuery = Boolean(
      jogoIdQuery && (!grupoIdQuery || grupoId === grupoIdQuery),
    );
    void carregar(grupoId, sorteioIdQuery || undefined, {
      jogoId: usarJogoDaQuery ? jogoIdQuery || undefined : undefined,
      rapido: usarJogoDaQuery && rapidoQuery,
    });
  }, [
    grupoId,
    grupoIdQuery,
    jogoIdQuery,
    rapidoQuery,
    sorteioIdQuery,
    carregar,
  ]);

  const times = obterTimesAtivos(
    dados?.quantidadeTimes ??
      (dados?.alocacoes.some((a) => a.time === "D") ? 4 : 3),
  );
  const [copiado, setCopiado] = useState(false);

  const ESTILO_TIME: Record<
    TimeLetra,
    { header: string; badge: string; label: string }
  > = {
    A: {
      header: "bg-[#1e3a8a] text-white dark:bg-[#021849]",
      badge: "bg-white/15 text-[#dbeafe] dark:text-[#38c6ff]",
      label: "Time A",
    },
    B: {
      header: "bg-[#0066e6] text-white",
      badge: "bg-white/15 text-white",
      label: "Time B",
    },
    C: {
      header: "bg-amber-600 text-white",
      badge: "bg-white/20 text-white",
      label: "Time C",
    },
    D: {
      header: "bg-emerald-700 text-white",
      badge: "bg-white/20 text-white",
      label: "Time D",
    },
  };

  function montarTextoTimesWhatsapp(): string {
    if (!dados?.sorteio) return "";
    const linhas: string[] = [
      `⚽ *TIMES SORTEADOS — ${dados.grupoNome}*`,
      `📅 ${formatarDataHoraFuso(dados.jogoDataHora, dados.fuso)}`,
    ];

    const goleirosFixos = dados.alocacoes.filter((a) => a.time === "FIXO");
    if (goleirosFixos.length > 0) {
      linhas.push("", "*Goleiros Fixos (★ Fixo):*");
      goleirosFixos.forEach((g) => {
        linhas.push(`🧤 ${g.apelido} (★ Fixo)`);
      });
    }

    for (const letra of times) {
      const jogadores = dados.alocacoes
        .filter((a) => a.time === letra)
        .sort((a, b) =>
          a.papel === b.papel ? 0 : a.papel === "goleiro" ? -1 : 1,
        );
      linhas.push("", `*Time ${letra}:*`);
      jogadores.forEach((j) => {
        linhas.push(
          j.papel === "goleiro" ? `🧤 ${j.apelido} (Goleiro)` : `• ${j.apelido}`,
        );
      });
    }

    return linhas.join("\n");
  }

  const textoWhatsapp = dados?.sorteio ? montarTextoTimesWhatsapp() : "";
  const urlWhatsapp = textoWhatsapp
    ? `https://wa.me/?text=${encodeURIComponent(textoWhatsapp)}`
    : "#";

  async function copiarTimesTexto() {
    if (!textoWhatsapp) return;
    try {
      await navigator.clipboard.writeText(textoWhatsapp);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      window.open(urlWhatsapp, "_blank", "noopener,noreferrer");
    }
  }

  const textoResponsaveisSorteio = formatarResponsaveisPermissao(
    dados?.visibilidadeTela,
    { fiscalMaiusculo: true },
  );

  const partidaIniciada = Boolean(dados?.partidaIniciada);
  const qtdAutomaticos = dados?.qtdAutomaticos ?? 0;
  const limiteAutomaticos = dados?.limiteAutomaticos ?? 2;
  const extrasLiberados = Boolean(dados?.sorteiosAutoExtrasLiberados);
  const cotaAutomaticoEsgotada = qtdAutomaticos >= limiteAutomaticos;
  const podeOptarMaisDois = cotaAutomaticoEsgotada && !extrasLiberados;

  const nomeSorteioSelecionado = (() => {
    if (!dados?.sorteio) return "Sorteio";
    const lista = dados.sorteios ?? [];
    const autos = lista.filter((s) => s.tipo === "automatico");
    const manuais = lista.filter((s) => s.tipo === "manual");
    const idxAuto = autos.findIndex((s) => s.id === dados.sorteio?.id);
    if (idxAuto >= 0) return `Sorteio ${idxAuto + 1}`;
    const idxManual = manuais.findIndex((s) => s.id === dados.sorteio?.id);
    if (idxManual >= 0) {
      return manuais.length > 1
        ? `Time Montagem Manual #${idxManual + 1}`
        : "Time Montagem Manual";
    }
    return `Sorteio #${dados.sorteio.versao}`;
  })();

  const mostrarTimes =
    !dados?.podeGestao || Boolean(cardSelecionadoId && dados?.sorteio);

  return (
    <PageContainer variante="padrao" className="space-y-5">
      <Toast mensagem={toastMsg} tipo={toastTipo} onFechar={fecharToast} duracaoMs={8000} />
      <EscolherSorteioManualModal
        aberto={modalManualAberto}
        sorteios={dados?.sorteios ?? []}
        sorteioAtualId={dados?.sorteio?.id}
        processando={processandoAcao}
        onEscolher={(idBase) => void abrirMontagemManualComBase(idBase)}
        onFechar={() => setModalManualAberto(false)}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
            Times sorteados
          </h1>
          {dados && (
            <p className="text-sm capitalize text-[#5a6270]">
              {dados.grupoNome} ·{" "}
              {formatarDataHoraFuso(dados.jogoDataHora, dados.fuso)}
            </p>
          )}
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <Link
            href={
              grupoId
                ? `/partidas?aba=historico&grupoId=${grupoId}`
                : "/partidas?aba=historico"
            }
            className="inline-flex min-h-11 items-center rounded-xl border border-[#e2e8f0] bg-white px-3 py-2 text-xs font-semibold text-[#5a6270] transition hover:border-[#cbd5e1] hover:text-[#1a1a2e]"
          >
            Rodadas anteriores
          </Link>

          {dados?.sorteio && mostrarTimes && (
            <div className="ml-auto flex items-center gap-1">
              <button
                type="button"
                onClick={copiarTimesTexto}
                title={copiado ? "Copiado!" : "Copiar times"}
                aria-label={copiado ? "Times copiados" : "Copiar times"}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full transition hover:scale-105"
              >
                <span
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full border transition ${
                    copiado
                      ? "border-emerald-400 bg-emerald-50 text-emerald-700"
                      : "border-[#cbd5e1] bg-white/80 text-[#475569] hover:border-[#94a3b8] hover:text-[#1a1a2e] dark:border-white/25 dark:bg-white/10 dark:text-white"
                  }`}
                >
                  {copiado ? (
                    <Check
                      size={14}
                      strokeWidth={ICON_STROKE}
                      aria-hidden="true"
                    />
                  ) : (
                    <Copy
                      size={14}
                      strokeWidth={ICON_STROKE}
                      aria-hidden="true"
                    />
                  )}
                </span>
              </button>
              <a
                href={urlWhatsapp}
                target="_blank"
                rel="noopener noreferrer"
                title="Compartilhar no WhatsApp"
                aria-label="Compartilhar no WhatsApp"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full transition hover:scale-105 hover:opacity-90"
              >
                <WhatsappIcon className="h-7 w-7" />
              </a>
            </div>
          )}
        </div>
      </div>

      {carregando || (Boolean(grupoId) && grupoCarregado !== grupoId) ? (
        <AppLoader mensagem="Carregando times sorteados..." />
      ) : !dados?.sorteio ? (
        <div className="space-y-3 rounded-2xl border border-[#e2e8f0] bg-white p-8 text-center">
          <p className="text-base font-bold text-[#1a1a2e]">
            Sorteio ainda não confirmado
          </p>
          <p className="text-sm text-[#5a6270]">
            {partidaIniciada
              ? "Já há partida iniciada nesta rodada. O sorteio está bloqueado apenas para visualização."
              : dados?.podeGestao
                ? `Realize e confirme o sorteio em Gestão → Sorteio para publicar os ${times.length} times da rodada.`
                : `Assim que o ${textoResponsaveisSorteio} confirmar o sorteio da rodada, os ${times.length} times aparecerão aqui.`}
          </p>
          {dados?.podeGestao && !partidaIniciada && (
            <div className="pt-1">
              <Link
                href={
                  grupoId
                    ? `/gestao/sorteio?grupoId=${grupoId}`
                    : "/gestao/sorteio"
                }
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0066e6] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd]"
              >
                Ir para Gestão → Sorteio
              </Link>
            </div>
          )}
        </div>
      ) : (
        <>
          {dados.podeGestao &&
            (partidaIniciada ? (
              <div className="flex items-center gap-2 rounded-2xl border border-[#cbd5e1] bg-[#f8fafc] px-4 py-3 text-xs font-semibold text-[#475569]">
                <Lock
                  size={ICON_SIZE.sm}
                  strokeWidth={ICON_STROKE}
                  className="shrink-0 text-[#0066e6]"
                  aria-hidden="true"
                />
                <span>
                  Partida já iniciada — sorteio bloqueado para alterações
                  (apenas visualização).
                </span>
              </div>
            ) : (
              <div className="space-y-3 rounded-2xl border border-[#bfdbfe] bg-[#e8f4ff] p-4 text-xs text-[#021849]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">
                  {dados.sorteio.status === "confirmado"
                    ? `${nomeSorteioSelecionado} publicado para todos os jogadores.`
                    : "Rascunho aguardando confirmação. Os jogadores ainda não veem estes times."}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {!cotaAutomaticoEsgotada && (
                    <button
                      type="button"
                      disabled={processandoAcao || trocandoSorteio}
                      onClick={() => void refazerSorteio()}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#0066e6] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-50"
                    >
                      <RefreshCw
                        size={ICON_SIZE.sm}
                        strokeWidth={ICON_STROKE}
                        className={acaoEmCurso === "refazer" ? "animate-spin" : ""}
                        aria-hidden="true"
                      />
                      <span>
                        {acaoEmCurso === "refazer"
                          ? "Gerando sorteio..."
                          : `Refazer sorteio (${qtdAutomaticos}/${limiteAutomaticos})`}
                      </span>
                    </button>
                  )}

                  {podeOptarMaisDois && (
                    <button
                      type="button"
                      disabled={processandoAcao}
                      onClick={() => void liberarMaisDoisSorteios()}
                      className="inline-flex min-h-10 items-center rounded-xl bg-[#0066e6] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-50"
                    >
                      Liberar +2 sorteios
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={processandoAcao || trocandoSorteio}
                    onClick={clicarAjustarManual}
                    className="inline-flex min-h-10 items-center rounded-xl border border-[#bfdbfe] bg-white px-3 py-2 text-xs font-bold text-[#021849] transition hover:bg-[#f4f7fc] disabled:opacity-50"
                  >
                    Ajustar manual
                  </button>
                </div>
              </div>

              {avisoErro && (
                <div
                  role="alert"
                  className="flex items-start justify-between gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle
                      size={ICON_SIZE.sm}
                      strokeWidth={ICON_STROKE}
                      className="mt-0.5 shrink-0 text-red-600"
                      aria-hidden="true"
                    />
                    <span className="font-semibold">{avisoErro}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAvisoErro(null)}
                    aria-label="Fechar alerta"
                    className="shrink-0 rounded p-0.5 text-red-700 hover:bg-red-100"
                  >
                    <X size={14} strokeWidth={ICON_STROKE} aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
            ))}

          {dados.sorteio.status === "desatualizado" && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
              <span>
                Sorteio desatualizado: houve alteração na lista de titulares
                após a confirmação. Aguarde o ajuste do {textoResponsaveisSorteio}.
              </span>
              {dados.podeGestao && !partidaIniciada && (
                <Link
                  href={
                    grupoId
                      ? `/gestao/sorteio?grupoId=${grupoId}`
                      : "/gestao/sorteio"
                  }
                  className="inline-flex min-h-9 items-center rounded-lg bg-amber-700 px-3 text-xs font-bold text-white transition hover:bg-amber-800"
                >
                  Ajustar em Gestão → Sorteio
                </Link>
              )}
            </div>
          )}

          {dados.podeGestao &&
            dados.sorteios &&
            dados.sorteios.length > 0 &&
            (() => {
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
                const selecionado = item.id === cardSelecionadoId;
                const aprovado = item.status === "confirmado";
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={trocandoSorteio}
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
                        {aprovado
                          ? "Sorteio publicado"
                          : "Toque para ver os times"}
                      </p>
                    </div>
                  </button>
                );
              }

              return (
                <section className="space-y-3">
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

                  {mostrarTimes &&
                    !partidaIniciada &&
                    dados.sorteio &&
                    dados.sorteio.status !== "confirmado" && (
                    <div className="space-y-2.5">
                      {dados.validacaoDura && !dados.validacaoDura.valido && (
                        <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                          {dados.validacaoDura.violacoes[0]?.mensagem ??
                            "Regras obrigatórias pendentes bloqueiam a confirmação."}
                        </p>
                      )}

                      {dados.repeticao?.alerta.mensagem && (
                        <div
                          className={`rounded-xl border px-3 py-2 text-xs ${
                            dados.repeticao.alerta.nivel === "vermelho"
                              ? "border-red-300 bg-red-50 text-red-800"
                              : "border-amber-300 bg-amber-50 text-amber-900"
                          }`}
                        >
                          <p className="font-bold">
                            {dados.repeticao.alerta.mensagem}
                          </p>
                          {dados.repeticao.alerta.exigeJustificativa && (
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

                      <div className="flex justify-center pt-1">
                        <button
                          type="button"
                          disabled={
                            processandoAcao ||
                            trocandoSorteio ||
                            dados.validacaoDura?.valido === false
                          }
                          onClick={() => void confirmarSorteioSelecionado()}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                        >
                          {acaoEmCurso === "confirmar" ? (
                            <>
                              <RefreshCw
                                size={ICON_SIZE.sm}
                                strokeWidth={ICON_STROKE}
                                className="animate-spin"
                                aria-hidden="true"
                              />
                              <span>Confirmando sorteio...</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2
                                size={ICON_SIZE.sm}
                                strokeWidth={ICON_STROKE}
                                aria-hidden="true"
                              />
                              <span>Confirmar {nomeSorteioSelecionado}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              );
            })()}

          {/* Empilhados no celular, 3 colunas no computador (exibidos apenas quando um card estiver selecionado para gestão) */}
          {mostrarTimes && (
          <div className="space-y-4">
            {dados.alocacoes.some((a) => a.time === "FIXO") && (
              <section className="overflow-hidden rounded-2xl border border-amber-300 bg-white shadow-sm">
                <div className="flex items-center justify-between bg-amber-50 px-4 py-3 text-amber-950">
                  <h2 className="text-sm font-extrabold tracking-tight">
                    🧤 Goleiros Fixos (★ Fixo)
                  </h2>
                  <span className="rounded-full bg-amber-200/80 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                    {dados.alocacoes.filter((a) => a.time === "FIXO").length} fixos
                  </span>
                </div>
                <ul className="grid grid-cols-1 divide-y divide-[#f1f5f9] p-4 sm:grid-cols-2 sm:gap-3 sm:divide-y-0">
                  {dados.alocacoes
                    .filter((a) => a.time === "FIXO")
                    .map((g) => (
                      <li
                        key={g.inscricaoId}
                        className="flex items-center justify-between py-2 text-sm sm:rounded-xl sm:border sm:border-amber-200 sm:bg-amber-50/40 sm:px-3 sm:py-2"
                      >
                        <span className="font-semibold text-[#1a1a2e]">
                          {g.apelido}
                        </span>
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[0.6875rem] font-bold uppercase text-amber-800">
                          ★ Fixo
                        </span>
                      </li>
                    ))}
                </ul>
              </section>
            )}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {times.map((letra) => {
              const estilo = ESTILO_TIME[letra];
              const jogadores = dados.alocacoes
                .filter((a) => a.time === letra)
                .sort((a, b) =>
                  a.papel === b.papel ? 0 : a.papel === "goleiro" ? -1 : 1,
                );

              return (
                <section
                  key={letra}
                  className="overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white shadow-sm"
                >
                  <div
                    className={`flex items-center justify-between px-4 py-3 ${estilo.header}`}
                  >
                    <h2 className="text-base font-extrabold tracking-tight">
                      {estilo.label}
                    </h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${estilo.badge}`}
                    >
                      {jogadores.length} jogadores
                    </span>
                  </div>
                  <ul className="divide-y divide-[#f1f5f9] p-4">
                    {jogadores.map((j) => (
                      <li
                        key={j.inscricaoId}
                        className="flex items-center justify-between py-2 text-sm first:pt-0 last:pb-0"
                      >
                        <span className="font-semibold text-[#1a1a2e]">
                          {j.apelido}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[0.6875rem] font-bold uppercase ${
                            j.papel === "goleiro"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-[#f1f5f9] text-[#5a6270]"
                          }`}
                        >
                          {j.papel === "goleiro" ? "Goleiro" : "Linha"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
          </div>
          )}
        </>
      )}
    </PageContainer>
  );
}
