"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  interpretarComandoVoz,
  type ConfigPartidas,
  type LinhaClassificacao,
  type LinhaRankingJogador,
  type TimeLetra,
} from "@/src/domain/partidas";
import { Toast } from "@/src/components/Toast";

interface GrupoItem {
  id: string;
  nome: string;
}

interface JogadorTime {
  inscricaoId: string;
  apelido: string;
  time: TimeLetra;
  papel: "goleiro" | "linha";
}

interface PartidaItem {
  id: string;
  numero: number;
  time_casa: TimeLetra;
  time_visitante: TimeLetra;
  time_defensor: TimeLetra | null;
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
  permissoes: { podeControlar: boolean };
  temTimesConfirmados: boolean;
  jogadoresTimes: JogadorTime[];
  partidaAtiva: PartidaItem | null;
  partidas: PartidaItem[];
  eventos: EventoItem[];
  sugestaoProxima: {
    time_casa: TimeLetra;
    time_visitante: TimeLetra;
    time_defensor: TimeLetra | null;
  };
  classificacao: LinhaClassificacao[];
  ranking: LinhaRankingJogador[];
  whatsappResumoUrl: string;
}

const COR_TIME: Record<TimeLetra, string> = {
  A: "bg-blue-600 text-white",
  B: "bg-emerald-600 text-white",
  C: "bg-amber-500 text-white",
};

function formatarMinSeg(totalSegundos: number): string {
  const s = Math.max(0, Math.floor(totalSegundos));
  const min = Math.floor(s / 60);
  const seg = s % 60;
  return `${String(min).padStart(2, "0")}:${String(seg).padStart(2, "0")}`;
}

function calcularSegundosCorridos(p: PartidaItem, agoraMs: number): number {
  const base = Number(p.segundos_acumulados) || 0;
  if (p.status !== "em_andamento" || !p.retomada_em) return base;
  const delta = Math.max(
    0,
    Math.floor((agoraMs - new Date(p.retomada_em).getTime()) / 1000),
  );
  return base + delta;
}

export function PartidasClient() {
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");

  const [grupos, setGrupos] = useState<GrupoItem[]>([]);
  const [grupoId, setGrupoId] = useState("");
  const [jogoId, setJogoId] = useState<string | null>(null);
  const [dados, setDados] = useState<PartidasResponse | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [processando, setProcessando] = useState(false);

  // Confronto ao iniciar nova partida
  const [casaNova, setCasaNova] = useState<TimeLetra>("A");
  const [visitanteNova, setVisitanteNova] = useState<TimeLetra>("B");

  // Modal/painel rápido de gol
  const [timeGolAberto, setTimeGolAberto] = useState<TimeLetra | null>(null);
  const [autorGolId, setAutorGolId] = useState("");
  const [assistGolId, setAssistGolId] = useState("");
  const [golContra, setGolContra] = useState(false);

  // Cronômetro ao vivo
  const [agoraMs, setAgoraMs] = useState(() => Date.now());
  const [ouvindoVoz, setOuvindoVoz] = useState(false);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTipo, setToastTipo] = useState<"sucesso" | "erro">("sucesso");
  const fecharToast = useCallback(() => setToastMsg(null), []);

  const carregar = useCallback(async (idGrupo: string) => {
    try {
      const resJogo = await fetch(`/api/grupos/${idGrupo}/jogo-atual`);
      const jsonJogo = await resJogo.json();
      if (!resJogo.ok || !jsonJogo.jogo?.id) {
        setJogoId(null);
        setDados(null);
        return;
      }
      setJogoId(jsonJogo.jogo.id);

      const resPart = await fetch(`/api/jogos/${jsonJogo.jogo.id}/partidas`);
      const jsonPart = (await resPart.json()) as PartidasResponse & {
        erro?: string;
      };
      if (!resPart.ok) {
        setToastTipo("erro");
        setToastMsg(jsonPart.erro || "Erro ao carregar partidas.");
        return;
      }
      setDados(jsonPart);
      setCasaNova(jsonPart.sugestaoProxima.time_casa);
      setVisitanteNova(jsonPart.sugestaoProxima.time_visitante);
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
        const lista = (data.grupos ?? []) as GrupoItem[];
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

  // Atualiza relógio a cada 1 segundo quando há partida em andamento
  useEffect(() => {
    if (dados?.partidaAtiva?.status !== "em_andamento") return;
    const id = setInterval(() => setAgoraMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [dados?.partidaAtiva?.status]);

  async function iniciarPartida() {
    if (!jogoId || !dados) return;
    if (casaNova === visitanteNova) {
      setToastTipo("erro");
      setToastMsg("Escolha dois times diferentes.");
      return;
    }
    setProcessando(true);
    try {
      const res = await fetch(`/api/jogos/${jogoId}/partidas`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          time_casa: casaNova,
          time_visitante: visitanteNova,
          time_defensor: dados.sugestaoProxima.time_defensor,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível iniciar a partida.");
        return;
      }
      setToastTipo("sucesso");
      setToastMsg(`Partida #${json.partida.numero} iniciada!`);
      await carregar(grupoId);
    } finally {
      setProcessando(false);
    }
  }

  async function acaoPartida(
    acao: "pausar" | "retomar" | "encerrar",
    quemSaiManual?: TimeLetra | null,
  ) {
    if (!dados?.partidaAtiva) return;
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
      if (acao === "encerrar") {
        setToastMsg(
          json.decisao?.vencedor === "empate"
            ? `Empate! Time ${json.decisao.quemSai} sai, Time ${json.decisao.quemFica} fica.`
            : `Vitória do Time ${json.decisao?.vencedor}!`,
        );
      } else {
        setToastMsg(acao === "pausar" ? "Partida pausada." : "Partida retomada!");
      }
      setTimeGolAberto(null);
      await carregar(grupoId);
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
    if (!dados?.partidaAtiva) return;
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
      setToastTipo("sucesso");
      setToastMsg(
        json.atingiuLimiteGols
          ? "Gol registrado! Limite de gols atingido — pode encerrar a partida."
          : "Gol registrado!",
      );
      await carregar(grupoId);
    } finally {
      setProcessando(false);
    }
  }

  async function desfazerGol(eventoId: string) {
    if (!dados?.partidaAtiva) return;
    setProcessando(true);
    try {
      const res = await fetch(
        `/api/partidas/${dados.partidaAtiva.id}/eventos/${eventoId}`,
        { method: "DELETE" },
      );
      if (res.ok) {
        setToastTipo("sucesso");
        setToastMsg("Gol removido.");
        await carregar(grupoId);
      }
    } finally {
      setProcessando(false);
    }
  }

  function ativarVoz() {
    if (!dados?.partidaAtiva) return;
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
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
    };

    rec.lang = "pt-BR";
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    setOuvindoVoz(true);
    rec.onresult = (ev) => {
      const frase = ev.results?.[0]?.[0]?.transcript ?? "";
      if (!dados.partidaAtiva) return;
      const emQuadra = dados.jogadoresTimes.filter(
        (j) =>
          j.time === dados.partidaAtiva!.time_casa ||
          j.time === dados.partidaAtiva!.time_visitante,
      );
      const cmd = interpretarComandoVoz(
        frase,
        emQuadra,
        dados.partidaAtiva.time_casa,
        dados.partidaAtiva.time_visitante,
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
    rec.onerror = () => {
      setOuvindoVoz(false);
      setToastTipo("erro");
      setToastMsg("Não foi possível captar o áudio.");
    };
    rec.onend = () => setOuvindoVoz(false);
    rec.start();
  }

  const partidaAtiva = dados?.partidaAtiva ?? null;
  const eventosPartidaAtiva = partidaAtiva
    ? (dados?.eventos ?? []).filter((e) => e.partida_id === partidaAtiva.id)
    : [];
  const encerradas = (dados?.partidas ?? []).filter(
    (p) => p.status === "encerrada",
  );

  const segundosAtuais = partidaAtiva
    ? calcularSegundosCorridos(partidaAtiva, agoraMs)
    : 0;
  const tempoEsgotado =
    partidaAtiva !== null && segundosAtuais >= partidaAtiva.duracao_segundos;

  const empatadoAgora =
    partidaAtiva !== null &&
    partidaAtiva.gols_casa === partidaAtiva.gols_visitante;

  const jogadoresDoTimeGol = timeGolAberto
    ? (dados?.jogadoresTimes ?? []).filter((j) =>
        golContra && partidaAtiva
          ? j.time ===
            (timeGolAberto === partidaAtiva.time_casa
              ? partidaAtiva.time_visitante
              : partidaAtiva.time_casa)
          : j.time === timeGolAberto,
      )
    : [];

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Toast mensagem={toastMsg} tipo={toastTipo} onFechar={fecharToast} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">Partidas do dia</h1>
          {dados && (
            <p className="text-xs text-zinc-500">
              {dados.grupo.nome} · {dados.configPartidas.tempo_partida_minutos}{" "}
              min
              {dados.configPartidas.limite_gols
                ? ` ou ${dados.configPartidas.limite_gols} gols`
                : ""}
            </p>
          )}
        </div>

        {grupos.length > 1 && (
          <select
            value={grupoId}
            onChange={(e) => {
              setCarregando(true);
              setGrupoId(e.target.value);
            }}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
          >
            {grupos.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nome}
              </option>
            ))}
          </select>
        )}
      </div>

      {carregando ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 text-sm text-zinc-500">
          Carregando partidas...
        </div>
      ) : !dados ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 text-sm text-zinc-500">
          Nenhum jogo encontrado para hoje.
        </div>
      ) : (
        <>
          {/* Card da Partida Ao Vivo */}
          {partidaAtiva ? (
            <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
              {/* Placar grande estilo app esportivo */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-1 flex-col items-center gap-1">
                  <span
                    className={`flex h-12 w-12 items-center justify-center rounded-2xl text-lg font-extrabold shadow-sm ${COR_TIME[partidaAtiva.time_casa]}`}
                  >
                    {partidaAtiva.time_casa}
                  </span>
                  <span className="text-xs font-semibold text-zinc-700">
                    Time {partidaAtiva.time_casa}
                    {partidaAtiva.time_defensor === partidaAtiva.time_casa
                      ? " ★"
                      : ""}
                  </span>
                </div>

                <div className="flex flex-col items-center">
                  <div className="flex items-center gap-3 text-4xl font-black tracking-tight text-zinc-900">
                    <span>{partidaAtiva.gols_casa}</span>
                    <span className="text-sm font-semibold text-zinc-400">
                      vs
                    </span>
                    <span>{partidaAtiva.gols_visitante}</span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        partidaAtiva.status === "em_andamento"
                          ? "bg-red-600 text-white"
                          : "bg-zinc-200 text-zinc-700"
                      }`}
                    >
                      {partidaAtiva.status === "em_andamento"
                        ? "Ao vivo"
                        : "Pausada"}
                    </span>
                    <span
                      className={`font-mono text-sm font-bold ${
                        tempoEsgotado ? "text-red-600" : "text-zinc-800"
                      }`}
                    >
                      {formatarMinSeg(segundosAtuais)}
                    </span>
                    <span className="text-[11px] text-zinc-400">
                      / {formatarMinSeg(partidaAtiva.duracao_segundos)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-1 flex-col items-center gap-1">
                  <span
                    className={`flex h-12 w-12 items-center justify-center rounded-2xl text-lg font-extrabold shadow-sm ${COR_TIME[partidaAtiva.time_visitante]}`}
                  >
                    {partidaAtiva.time_visitante}
                  </span>
                  <span className="text-xs font-semibold text-zinc-700">
                    Time {partidaAtiva.time_visitante}
                    {partidaAtiva.time_defensor === partidaAtiva.time_visitante
                      ? " ★"
                      : ""}
                  </span>
                </div>
              </div>

              {/* Controles de Fiscal / ADM */}
              {dados.permissoes.podeControlar && (
                <div className="space-y-3 border-t border-zinc-100 pt-3">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={processando}
                      onClick={() => {
                        setTimeGolAberto(partidaAtiva.time_casa);
                        setGolContra(false);
                        setAutorGolId("");
                        setAssistGolId("");
                      }}
                      className="rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      + Gol Time {partidaAtiva.time_casa}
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
                      className="rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      + Gol Time {partidaAtiva.time_visitante}
                    </button>
                  </div>

                  {/* Painel de seleção de autor e assistência */}
                  {timeGolAberto && (
                    <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-emerald-900">
                          Gol para o Time {timeGolAberto}
                        </span>
                        <label className="flex items-center gap-1.5 text-[11px] text-zinc-700">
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

                      <div className="grid gap-2 sm:grid-cols-2">
                        <select
                          value={autorGolId}
                          onChange={(e) => setAutorGolId(e.target.value)}
                          className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="">Autor do gol (opcional)</option>
                          {jogadoresDoTimeGol.map((j) => (
                            <option key={j.inscricaoId} value={j.inscricaoId}>
                              {j.apelido}
                            </option>
                          ))}
                        </select>

                        {!golContra && (
                          <select
                            value={assistGolId}
                            onChange={(e) => setAssistGolId(e.target.value)}
                            className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                          >
                            <option value="">Assistência (opcional)</option>
                            {jogadoresDoTimeGol
                              .filter((j) => j.inscricaoId !== autorGolId)
                              .map((j) => (
                                <option
                                  key={j.inscricaoId}
                                  value={j.inscricaoId}
                                >
                                  {j.apelido}
                                </option>
                              ))}
                          </select>
                        )}
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={processando}
                          onClick={() =>
                            registrarGol({
                              timeBeneficiado: timeGolAberto,
                              tipo: golContra ? "gol_contra" : "gol",
                              autorId: autorGolId || null,
                              assistId:
                                !golContra && assistGolId ? assistGolId : null,
                            })
                          }
                          className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                        >
                          Confirmar gol
                        </button>
                        <button
                          type="button"
                          onClick={() => setTimeGolAberto(null)}
                          className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-zinc-600"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={processando || ouvindoVoz}
                      onClick={ativarVoz}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        ouvindoVoz
                          ? "border-red-400 bg-red-50 text-red-700"
                          : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
                      }`}
                    >
                      {ouvindoVoz ? "🎤 Ouvindo..." : "🎤 Gol por voz"}
                    </button>

                    <button
                      type="button"
                      disabled={processando}
                      onClick={() =>
                        acaoPartida(
                          partidaAtiva.status === "em_andamento"
                            ? "pausar"
                            : "retomar",
                        )
                      }
                      className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      {partidaAtiva.status === "em_andamento"
                        ? "Pausar"
                        : "Retomar"}
                    </button>

                    {empatadoAgora &&
                    dados.configPartidas.regra_empate === "manual" ? (
                      <>
                        <button
                          type="button"
                          disabled={processando}
                          onClick={() =>
                            acaoPartida("encerrar", partidaAtiva.time_casa)
                          }
                          className="ml-auto rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
                        >
                          Encerrar (Sai {partidaAtiva.time_casa})
                        </button>
                        <button
                          type="button"
                          disabled={processando}
                          onClick={() =>
                            acaoPartida("encerrar", partidaAtiva.time_visitante)
                          }
                          className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
                        >
                          Encerrar (Sai {partidaAtiva.time_visitante})
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={processando}
                        onClick={() => acaoPartida("encerrar")}
                        className="ml-auto rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
                      >
                        Encerrar partida
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Linha do tempo de eventos da partida */}
              <div className="border-t border-zinc-100 pt-3">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                  Linha do tempo — Partida #{partidaAtiva.numero}
                </p>
                {eventosPartidaAtiva.length === 0 ? (
                  <p className="text-xs text-zinc-400">
                    Nenhum gol marcado ainda.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {eventosPartidaAtiva.map((ev) => (
                      <li
                        key={ev.id}
                        className="flex items-center justify-between rounded-lg bg-zinc-50 px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-zinc-900">
                            ⚽{" "}
                            {ev.autor_apelido ?? `Time ${ev.time_beneficiado}`}
                            {ev.tipo === "gol_contra" ? " (contra)" : ""}
                          </span>
                          {ev.assistencia_apelido && (
                            <span className="text-zinc-500">
                              {" "}
                              · Assist.: {ev.assistencia_apelido}
                            </span>
                          )}
                          <span className="ml-2 font-mono text-[11px] text-zinc-400">
                            {formatarMinSeg(ev.segundo_partida)} · Time{" "}
                            {ev.time_beneficiado}
                          </span>
                        </div>
                        {dados.permissoes.podeControlar && (
                          <button
                            type="button"
                            onClick={() => desfazerGol(ev.id)}
                            className="text-[11px] font-medium text-red-600 hover:underline"
                          >
                            Desfazer
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          ) : (
            /* Iniciar próxima partida */
            dados.permissoes.podeControlar && (
              <section className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
                <p className="text-sm font-semibold text-zinc-900">
                  Iniciar Partida #{dados.partidas.length + 1}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={casaNova}
                    onChange={(e) => setCasaNova(e.target.value as TimeLetra)}
                    className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold"
                  >
                    <option value="A">Time A</option>
                    <option value="B">Time B</option>
                    <option value="C">Time C</option>
                  </select>
                  <span className="text-xs font-bold text-zinc-400">VS</span>
                  <select
                    value={visitanteNova}
                    onChange={(e) =>
                      setVisitanteNova(e.target.value as TimeLetra)
                    }
                    className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold"
                  >
                    <option value="A">Time A</option>
                    <option value="B">Time B</option>
                    <option value="C">Time C</option>
                  </select>
                  <button
                    type="button"
                    disabled={processando}
                    onClick={iniciarPartida}
                    className="ml-auto rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {processando ? "Iniciando..." : "▶ Iniciar partida"}
                  </button>
                </div>
                {!dados.temTimesConfirmados && (
                  <p className="text-[11px] text-amber-700">
                    Dica: confirme o sorteio em Gestão → Sorteio para selecionar
                    os nomes dos jogadores nos gols e usar o comando de voz.
                  </p>
                )}
              </section>
            )
          )}

          {/* Classificação final do dia */}
          <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-700">
                Classificação do dia ({encerradas.length} encerradas)
              </h2>
              {encerradas.length > 0 && (
                <a
                  href={dados.whatsappResumoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  Enviar resultado no WhatsApp ↗
                </a>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 text-[11px] uppercase text-zinc-500">
                  <tr>
                    <th className="py-2">Time</th>
                    <th className="py-2 text-center">J</th>
                    <th className="py-2 text-center">V</th>
                    <th className="py-2 text-center">E</th>
                    <th className="py-2 text-center">D</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {dados.classificacao.map((c) => (
                    <tr key={c.time}>
                      <td className="py-2 font-semibold text-zinc-900">
                        Time {c.time}
                      </td>
                      <td className="py-2 text-center">{c.jogos}</td>
                      <td className="py-2 text-center font-bold text-emerald-700">
                        {c.vitorias}
                      </td>
                      <td className="py-2 text-center text-zinc-500">
                        {c.empates}
                      </td>
                      <td className="py-2 text-center text-zinc-500">
                        {c.derrotas}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[11px] text-zinc-400">
              Empate não contabiliza vitória. Critério: Vitórias.
            </p>
          </section>

          {/* Artilharia e assistências */}
          {dados.ranking.length > 0 && (
            <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-700">
                Artilharia e assistências
              </h2>
              <ul className="divide-y divide-zinc-100 text-xs">
                {dados.ranking.map((j, idx) => (
                  <li
                    key={j.inscricaoId}
                    className="flex items-center justify-between py-2 first:pt-0 last:pb-0"
                  >
                    <span className="font-medium text-zinc-900">
                      {idx + 1}. {j.apelido}
                      {j.time ? (
                        <span className="ml-1 text-zinc-400">
                          (Time {j.time})
                        </span>
                      ) : null}
                    </span>
                    <span className="font-semibold text-zinc-700">
                      {j.gols} gol{j.gols === 1 ? "" : "s"}
                      {j.assistencias > 0
                        ? ` · ${j.assistencias} assist.`
                        : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Histórico de partidas do dia */}
          {encerradas.length > 0 && (
            <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-700">
                Histórico do dia
              </h2>
              <ul className="divide-y divide-zinc-100 text-xs">
                {encerradas.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between py-2 first:pt-0 last:pb-0"
                  >
                    <span className="font-medium text-zinc-800">
                      #{p.numero} · Time {p.time_casa}{" "}
                      <strong>
                        {p.gols_casa} × {p.gols_visitante}
                      </strong>{" "}
                      Time {p.time_visitante}
                    </span>
                    <span className="text-zinc-500">
                      {p.vencedor === "empate"
                        ? `Empate (saiu ${p.proximo_fora})`
                        : `Vitória ${p.vencedor}`}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
