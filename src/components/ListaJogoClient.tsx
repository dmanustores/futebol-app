"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Trash2 } from "lucide-react";
import { formatarDataHoraFuso } from "@/src/domain/tempo";
import { gerarUrlGoogleMaps } from "@/src/schemas/grupos";
import { AppLoader } from "@/src/components/AppLoader";
import { ConfirmDialog } from "@/src/components/ConfirmDialog";
import { lerGrupoSalvo } from "@/src/components/GrupoSeletorTopo";
import { PageContainer } from "@/src/components/PageContainer";
import {
  IconeStatusPagamento,
  StatusPagamentoBadge,
} from "@/src/components/StatusPagamentoBadge";
import { Toast } from "@/src/components/Toast";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";

interface GrupoItem {
  id: string;
  nome: string;
}

interface JogoAtualResponse {
  grupo: {
    id: string;
    nome: string;
    fuso: string;
    chave_pix?: string;
    local_nome?: string;
    local_url?: string;
    local_lat?: number | null;
    local_lng?: number | null;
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
    titulares: number;
    suplentes: number;
    vagas_titulares?: number;
    vagas_suplentes?: number;
    vagas_totais?: number;
  } | null;
  membro?: {
    id: string;
    apelido: string;
    posicao: "linha" | "goleiro";
  } | null;
  minhaInscricao: {
    id: string;
    tipo: "titular" | "suplente";
    ordem: number;
    posicao: "linha" | "goleiro";
    forma_pagamento: string;
    status_pagamento: string;
  } | null;
  permissoes: {
    podeLiberar: boolean;
    podeInscrever: boolean;
    podeConfigurarConvidados?: boolean;
  };
  convidadosInfo?: {
    ativo: boolean;
    limitePorMembro: number | null;
    meusConvidadosNoJogo: number;
    podeCancelarConvidado: boolean;
  };
  lista?: {
    titulares: LinhaInscricao[];
    suplentes: LinhaInscricao[];
    naoPagos: LinhaInscricao[];
    permissoes?: {
      podeRemoverAdm?: boolean;
    };
  };
}

interface LinhaInscricao {
  id: string;
  ordem: number;
  tipo: "titular" | "suplente";
  posicao: "linha" | "goleiro";
  forma_pagamento: "pix" | "dinheiro" | "cartao";
  status_pagamento: "pendente" | "pago" | "local" | "contestado";
  prazo_pagamento?: string | null;
  com_advertencia?: boolean;
  eh_convidado?: boolean;
  convidado_por_membro_id?: string | null;
  convidado_por_apelido?: string | null;
  apelido: string;
  nome: string;
}

const BADGE_PAGAMENTO: Record<
  LinhaInscricao["status_pagamento"],
  { texto: string; classe: string }
> = {
  pago: {
    texto: "Pago (Pix)",
    classe: "bg-emerald-100 text-emerald-800",
  },
  local: {
    texto: "No local",
    classe: "bg-blue-100 text-blue-800",
  },
  pendente: {
    texto: "Pix pendente",
    classe: "bg-amber-100 text-amber-800",
  },
  contestado: {
    texto: "Contestado",
    classe: "bg-red-100 text-red-700",
  },
};

const STATUS_JOGO_LABEL: Record<string, { texto: string; classe: string }> = {
  agendado: { texto: "Aguardando abertura", classe: "bg-zinc-100 text-zinc-700" },
  aberto: { texto: "Lista aberta", classe: "bg-emerald-100 text-emerald-800" },
  fechado: { texto: "Lista fechada", classe: "bg-amber-100 text-amber-800" },
  sorteado: { texto: "Times sorteados", classe: "bg-blue-100 text-blue-800" },
  encerrado: { texto: "Encerrado", classe: "bg-zinc-200 text-zinc-600" },
};

export function ListaJogoClient() {
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");

  const [grupos, setGrupos] = useState<GrupoItem[]>([]);
  const [grupoId, setGrupoId] = useState(grupoIdQuery ?? "");
  const [dadosJogo, setDadosJogo] = useState<JogoAtualResponse | null>(null);
  const [titulares, setTitulares] = useState<LinhaInscricao[]>([]);
  const [suplentes, setSuplentes] = useState<LinhaInscricao[]>([]);
  const [naoPagos, setNaoPagos] = useState<LinhaInscricao[]>([]);
  const [podeRemoverAdm, setPodeRemoverAdm] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [liberando, setLiberando] = useState(false);
  const [processandoPresenca, setProcessandoPresenca] = useState(false);
  const [confirmacaoPendente, setConfirmacaoPendente] = useState<
    | { tipo: "cancelar_minha" }
    | { tipo: "remover_adm"; item: LinhaInscricao }
    | null
  >(null);
  const [formaPagamentoRapida, setFormaPagamentoRapida] = useState<
    "pix" | "dinheiro" | "cartao"
  >("pix");
  const [removendoId, setRemovendoId] = useState<string | null>(null);
  const [mostrarMapa, setMostrarMapa] = useState(false);
  const [mostrarFormConvidado, setMostrarFormConvidado] = useState(false);
  const [convidadoNome, setConvidadoNome] = useState("");
  const [convidadoPosicao, setConvidadoPosicao] = useState<"linha" | "goleiro">(
    "linha",
  );
  const [salvandoConvidado, setSalvandoConvidado] = useState(false);
  const [mostrarRegraConvidados, setMostrarRegraConvidados] = useState(false);
  const [regraConvidadosAtivo, setRegraConvidadosAtivo] = useState(true);
  const [regraConvidadosLimite, setRegraConvidadosLimite] = useState<
    number | null
  >(null);
  const [salvandoRegraConvidados, setSalvandoRegraConvidados] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTipo, setToastTipo] = useState<"sucesso" | "erro">("sucesso");

  const fecharToast = useCallback(() => setToastMsg(null), []);

  const carregarTudo = useCallback(
    async (id: string, signal?: AbortSignal) => {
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
          setToastTipo("erro");
          setToastMsg(jsonJogo.erro || "Não foi possível carregar o jogo.");
          return;
        }
        setDadosJogo(jsonJogo);

        if (jsonJogo.jogo?.id && jsonJogo.lista) {
          setTitulares(jsonJogo.lista.titulares ?? []);
          setSuplentes(jsonJogo.lista.suplentes ?? []);
          setNaoPagos(jsonJogo.lista.naoPagos ?? []);
          setPodeRemoverAdm(Boolean(jsonJogo.lista.permissoes?.podeRemoverAdm));
        } else {
          setTitulares([]);
          setSuplentes([]);
          setNaoPagos([]);
          setPodeRemoverAdm(false);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setToastTipo("erro");
        setToastMsg("Erro de conexão.");
      } finally {
        if (!signal?.aborted) {
          setCarregando(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    let ativo = true;
    fetch("/api/grupos")
      .then((r) => r.json())
      .then((data) => {
        if (!ativo) return;
        const lista = (data.grupos ?? []) as GrupoItem[];
        setGrupos(lista);
        if (lista.length > 0) {
          const salvo = lerGrupoSalvo();
          const inicial =
            lista.find((g) => g.id === grupoIdQuery)?.id ??
            lista.find((g) => g.id === salvo)?.id ??
            lista[0].id;
          setGrupoId((atual) => (atual === inicial ? atual : inicial));
        } else {
          setCarregando(false);
        }
      })
      .catch(() => {
        if (ativo && !grupoIdQuery) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [grupoIdQuery]);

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

  async function confirmarVouDireto() {
    if (!dadosJogo?.jogo?.id || processandoPresenca) return;
    setProcessandoPresenca(true);
    try {
      const res = await fetch(`/api/jogos/${dadosJogo.jogo.id}/inscricoes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ forma_pagamento: formaPagamentoRapida }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(data.erro || "Não foi possível confirmar sua vaga.");
        return;
      }
      const rotulo =
        data.tipo === "titular"
          ? `Titular #${data.ordem}`
          : `Suplente #${data.ordem}`;
      setToastTipo("sucesso");
      setToastMsg(`Presença confirmada! Você entrou como ${rotulo}.`);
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

  function removerInscricaoAdm(item: LinhaInscricao) {
    if (!dadosJogo?.jogo?.id) return;
    setConfirmacaoPendente({ tipo: "remover_adm", item });
  }

  async function executarRemoverInscricaoAdm(item: LinhaInscricao) {
    if (!dadosJogo?.jogo?.id) return;
    setRemovendoId(item.id);
    try {
      const res = await fetch(
        `/api/jogos/${dadosJogo.jogo.id}/inscricoes/${item.id}`,
        { method: "DELETE" },
      );
      const data = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(data.erro || "Não foi possível remover a inscrição.");
        return;
      }
      setConfirmacaoPendente(null);
      setToastTipo("sucesso");
      setToastMsg(
        data.promovidos > 0
          ? `${item.apelido} removido. Suplente promovido!`
          : `${item.apelido} removido da lista.`,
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

  async function salvarRegraConvidadosRapido() {
    if (!grupoId) return;
    setSalvandoRegraConvidados(true);
    try {
      const res = await fetch(`/api/grupos/${grupoId}/config/convidados`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          convidados_ativo: regraConvidadosAtivo,
          convidados_limite_por_membro: regraConvidadosLimite,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(data.erro || "Não foi possível atualizar a regra.");
        return;
      }
      setMostrarRegraConvidados(false);
      setToastTipo("sucesso");
      setToastMsg("Regra de convidados atualizada!");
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
  const osmEmbedUrl = temCoordenadas
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${(localLng - 0.005).toFixed(6)},${(localLat - 0.003).toFixed(6)},${(localLng + 0.005).toFixed(6)},${(localLat + 0.003).toFixed(6)}&layer=mapnik&marker=${localLat.toFixed(6)},${localLng.toFixed(6)}`
    : null;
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
  const percentualTitulares =
    vagasTitulares > 0
      ? Math.min(100, Math.round((titulares.length / vagasTitulares) * 100))
      : 100;
  const vagasTitularesLivres = Math.max(0, vagasTitulares - titulares.length);

  async function copiarListaWhatsApp() {
    if (!jogo || !dadosJogo) return;
    const linhas: string[] = [
      `⚽ *${dadosJogo.grupo.nome}*`,
      `📅 ${formatarDataHoraFuso(jogo.data_hora, fuso)}`,
      ...(localNome ? [`📍 ${localNome}`] : []),
      ...(mapaUrl ? [`🗺️ Mapa: ${mapaUrl}`] : []),
      `💰 Valor: R$ ${jogo.valor.toFixed(2).replace(".", ",")}`,
      "",
      `*TITULARES (${titulares.length}/15):*`,
      ...(titulares.length === 0
        ? ["_Nenhum inscrito ainda_"]
        : titulares.map((t, i) => {
            const iconePag =
              t.status_pagamento === "pago"
                ? "✅"
                : t.status_pagamento === "local"
                  ? "💵"
                  : "⏳";
            const pos = t.posicao === "goleiro" ? " (Goleiro)" : "";
            return `${i + 1}. ${t.apelido}${pos} ${iconePag}`;
          })),
    ];

    if (suplentes.length > 0) {
      linhas.push("", `*SUPLENTES (${suplentes.length}/5):*`);
      suplentes.forEach((s, i) => {
        const pos = s.posicao === "goleiro" ? " (Goleiro)" : "";
        linhas.push(`${16 + i}. ${s.apelido}${pos}`);
      });
    }

    if (pixPendentes.length > 0) {
      linhas.push(
        "",
        `⏳ *Pix pendente (${pixPendentes.length}):* ${pixPendentes
          .map((p) => p.apelido)
          .join(", ")}`,
      );
    }

    if (grupoId) {
      linhas.push("", `🔗 ${window.location.origin}/lista?grupoId=${encodeURIComponent(grupoId)}`);
    }

    const texto = linhas.join("\n");
    try {
      await navigator.clipboard.writeText(texto);
      setToastTipo("sucesso");
      setToastMsg("Lista copiada! Cole no grupo do WhatsApp.");
    } catch {
      window.open(
        `https://wa.me/?text=${encodeURIComponent(texto)}`,
        "_blank",
        "noopener,noreferrer",
      );
    }
  }

  return (
    <PageContainer variante="padrao" className="space-y-5">
      <Toast mensagem={toastMsg} tipo={toastTipo} onFechar={fecharToast} />
      <ConfirmDialog
        aberto={confirmacaoPendente !== null}
        titulo={
          confirmacaoPendente?.tipo === "remover_adm"
            ? `Remover ${confirmacaoPendente.item.apelido} da lista?`
            : "Confirmar que você não vai?"
        }
        descricao={
          confirmacaoPendente?.tipo === "remover_adm"
            ? "Se este jogador for titular, o primeiro suplente da fila sobe automaticamente."
            : "Sua vaga será liberada imediatamente para o próximo da fila."
        }
        labelConfirmar={
          confirmacaoPendente?.tipo === "remover_adm"
            ? "Sim, remover"
            : "Sim, liberar vaga"
        }
        variante="destrutivo"
        processando={processandoPresenca || removendoId !== null}
        onCancelar={() => setConfirmacaoPendente(null)}
        onConfirmar={() => {
          if (!confirmacaoPendente) return;
          if (confirmacaoPendente.tipo === "cancelar_minha") {
            return executarCancelarMinha();
          }
          return executarRemoverInscricaoAdm(confirmacaoPendente.item);
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
            Lista do jogo
          </h1>
          {dadosJogo?.grupo && (
            <p className="text-sm text-[#5a6270]">{dadosJogo.grupo.nome}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

          {grupos.length > 1 && (
            <select
              value={grupoId}
              onChange={(e) => {
                setCarregando(true);
                setMostrarMapa(false);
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
      </div>

      {carregando ? (
        <AppLoader mensagem="Carregando lista do jogo..." />
      ) : !jogo ? (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-sm text-[#5a6270]">
          Nenhum grupo ou jogo encontrado.
        </div>
      ) : (
        <>
          {/* Card Hero do jogo */}
          <section className="rounded-2xl bg-gradient-to-br from-[#021849] via-[#06204f] to-[#0a2a6b] p-5 text-white shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#38c6ff]">
                  Próxima rodada
                </p>
                <p className="mt-1 text-xl font-extrabold capitalize tracking-tight text-white">
                  {formatarDataHoraFuso(jogo.data_hora, fuso)}
                </p>
              </div>
              {statusInfo && (
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${statusInfo.classe}`}
                >
                  {statusInfo.texto}
                </span>
              )}
            </div>

            {/* Detalhes completos da partida */}
            <div className="mt-4 grid gap-3 rounded-xl border border-white/10 bg-white/[0.06] p-3.5 text-xs sm:grid-cols-2">
              <div>
                <p className="text-[0.6875rem] font-semibold uppercase tracking-wider text-[#93c5fd]">
                  Valor e vagas
                </p>
                <p className="mt-0.5 text-sm font-semibold text-white">
                  R$ {jogo.valor.toFixed(2).replace(".", ",")}
                  <span className="font-normal text-[#c5d5e9]">
                    {" "}
                    · 15 titulares + 5 suplentes
                  </span>
                </p>
              </div>

              <div>
                <p className="text-[0.6875rem] font-semibold uppercase tracking-wider text-[#93c5fd]">
                  {jogo.status === "agendado"
                    ? "Abertura prevista"
                    : "Prazo de pagamento Pix"}
                </p>
                <p className="mt-0.5 text-sm font-semibold capitalize text-white">
                  {formatarDataHoraFuso(
                    jogo.status === "agendado"
                      ? jogo.abertura_prevista
                      : jogo.prazo_pagamento_padrao,
                    fuso,
                  )}
                </p>
              </div>

              {temLocal && (
                <div className="border-t border-white/10 pt-3 sm:col-span-2">
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <p className="text-[0.6875rem] font-semibold uppercase tracking-wider text-[#93c5fd]">
                        Local da partida
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-white">
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="h-4 w-4 shrink-0 text-[#38c6ff]"
                          aria-hidden="true"
                        >
                          <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                          <circle cx="12" cy="10" r="3" />
                        </svg>
                        <span className="break-words">
                          {localNome || "Localização cadastrada"}
                        </span>
                      </p>
                    </div>

                    {mapaUrl && (
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {osmEmbedUrl && (
                          <button
                            type="button"
                            onClick={() => setMostrarMapa((v) => !v)}
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/20 sm:flex-none"
                          >
                            {mostrarMapa ? "Ocultar mapa" : "Ver mapa"}
                          </button>
                        )}
                        <a
                          href={mapaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-[#38c6ff]/50 bg-[#0066e6]/30 px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#0066e6]/55 sm:flex-none"
                        >
                          Abrir no mapa ↗
                        </a>
                      </div>
                    )}
                  </div>

                  {mostrarMapa && osmEmbedUrl && (
                    <div className="mt-3 overflow-hidden rounded-xl border border-white/15 bg-white">
                      <iframe
                        title={`Mapa de ${localNome || dadosJogo?.grupo.nome || "local da partida"}`}
                        src={osmEmbedUrl}
                        className="h-48 w-full border-0"
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Resposta rápida 1-toque: ✓ Vou / ✕ Não vou */}
            {dadosJogo?.permissoes.podeInscrever &&
              (jogo.status === "aberto" ||
                (dadosJogo.minhaInscricao &&
                  ["aberto", "fechado"].includes(jogo.status))) && (
                <div className="mt-4 rounded-xl border border-white/15 bg-white/[0.07] p-3">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#93c5fd]">
                      Sua resposta para o jogo
                    </p>
                    {!dadosJogo.minhaInscricao && (
                      <div className="inline-flex rounded-lg bg-[#021849]/70 p-0.5 text-xs">
                        {(
                          [
                            { id: "pix", label: "Pix" },
                            { id: "dinheiro", label: "Dinheiro" },
                            { id: "cartao", label: "Cartão" },
                          ] as const
                        ).map((fp) => (
                          <button
                            key={fp.id}
                            type="button"
                            onClick={() => setFormaPagamentoRapida(fp.id)}
                            className={`rounded-md px-2.5 py-1 font-bold transition ${
                              formaPagamentoRapida === fp.id
                                ? "bg-[#0066e6] text-white shadow-xs"
                                : "text-[#c5d5e9] hover:text-white"
                            }`}
                          >
                            {fp.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {dadosJogo.minhaInscricao ? (
                      <>
                        <Link
                          href={`/minha-inscricao?grupoId=${grupoId}`}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2.5 text-xs font-extrabold text-white shadow-sm ring-2 ring-emerald-300/50 transition hover:bg-emerald-600 active:scale-[0.98]"
                        >
                          <span>✓ Vou</span>
                          <span className="rounded-md bg-black/15 px-1.5 py-0.5 text-[0.6875rem]">
                            {dadosJogo.minhaInscricao.tipo === "titular"
                              ? `#${dadosJogo.minhaInscricao.ordem}`
                              : `Sup #${dadosJogo.minhaInscricao.ordem}`}
                          </span>
                        </Link>
                        <button
                          type="button"
                          disabled={processandoPresenca}
                          onClick={cancelarNaoVouDireto}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-300/40 bg-red-500/15 px-3 py-2.5 text-xs font-extrabold text-red-200 transition hover:bg-red-500/25 active:scale-[0.98] disabled:opacity-60"
                        >
                          {processandoPresenca ? "Cancelando..." : "✕ Não vou"}
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={processandoPresenca}
                          onClick={confirmarVouDireto}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-600 active:scale-[0.98] disabled:opacity-60"
                        >
                          {processandoPresenca ? "Confirmando..." : "✓ Vou"}
                        </button>
                        <div className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 text-xs font-bold text-[#c5d5e9]">
                          ✕ Fora da lista
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:flex sm:flex-wrap">
              {jogo.status === "agendado" && dadosJogo?.permissoes.podeLiberar && (
                <button
                  type="button"
                  disabled={liberando}
                  onClick={liberarLista}
                  className="inline-flex items-center justify-center rounded-xl bg-[#0066e6] px-4 py-2.5 text-center text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
                >
                  {liberando ? "Liberando..." : "Liberar lista agora"}
                </button>
              )}

              {dadosJogo?.minhaInscricao && (
                <Link
                  href={`/minha-inscricao?grupoId=${grupoId}`}
                  className="inline-flex items-center justify-center rounded-xl border border-[#38c6ff]/60 bg-[#0066e6]/35 px-4 py-2.5 text-center text-xs font-bold text-white transition hover:bg-[#0066e6]/55"
                >
                  Ver Pix e comprovante →
                </Link>
              )}

              <button
                type="button"
                onClick={copiarListaWhatsApp}
                className="inline-flex items-center justify-center rounded-xl border border-[#3c506f] bg-[#0a2a6b]/80 px-3.5 py-2.5 text-center text-xs font-semibold text-[#c5d5e9] transition hover:bg-[#0a2a6b] hover:text-white"
              >
                Copiar p/ WhatsApp
              </button>
            </div>
          </section>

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
              <p className="mt-0.5 text-xs text-[#5a6270]">
                {dadosJogo?.minhaInscricao
                  ? dadosJogo.minhaInscricao.posicao === "goleiro"
                    ? "Goleiro"
                    : "Linha"
                  : jogo.status === "aberto"
                    ? "Vagas abertas"
                    : "Acompanhe abaixo"}
              </p>
            </div>

            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#5a6270]">
                  Titulares
                </p>
                <span className="shrink-0 text-xs font-bold text-[#0066e6]">
                  {percentualTitulares}%
                </span>
              </div>
              <p className="mt-1.5 text-base font-extrabold text-[#1a1a2e]">
                {titulares.length}
                <span className="text-xs font-semibold text-[#5a6270]">
                  /{vagasTitulares}
                </span>
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#e2e8f0]">
                <div
                  className="h-full rounded-full bg-[#0066e6] transition-all"
                  style={{ width: `${percentualTitulares}%` }}
                />
              </div>
            </div>

            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#5a6270]">
                Em espera
              </p>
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
              </p>
            </div>

            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#5a6270]">
                Pix pendente
              </p>
              {jogo.status === "agendado" || titulares.length === 0 ? (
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

          {/* Titulares */}
          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#1a1a2e]">
                Titulares ({titulares.length}/{vagasTitulares})
              </h2>
              <span className="rounded-full bg-[#e8f4ff] px-2.5 py-0.5 text-xs font-semibold text-[#0066e6]">
                {titulares.filter((t) => t.posicao === "goleiro").length} goleiro(s)
              </span>
            </div>

            {titulares.length === 0 ? (
              <p className="rounded-xl bg-[#f4f7fc] p-4 text-center text-sm text-[#5a6270]">
                Nenhum titular inscrito ainda.
              </p>
            ) : (
              <ul className="divide-y divide-[#f1f5f9]">
                {titulares.map((item, idx) => {
                  const badge = BADGE_PAGAMENTO[item.status_pagamento];
                  const isGoleiro = item.posicao === "goleiro";
                  const ehMinhaInscricao = Boolean(
                    dadosJogo?.minhaInscricao?.id &&
                      item.id === dadosJogo.minhaInscricao.id,
                  );
                  const podePagarAgora =
                    ehMinhaInscricao &&
                    (item.status_pagamento === "pendente" ||
                      item.status_pagamento === "contestado");
                  return (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                            isGoleiro
                              ? "bg-[#021849] text-white"
                              : "bg-[#f1f5f9] text-[#021849]"
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-[#1a1a2e]">
                              {item.apelido}
                            </p>
                            {item.eh_convidado && (
                              <span className="rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-1.5 py-0.5 text-[0.6875rem] font-semibold text-[#475569]">
                                Convidado
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#5a6270]">
                            <span
                              className={
                                isGoleiro
                                  ? "inline-flex items-center gap-1 rounded border border-[#cbd5e1] bg-[#f1f5f9] px-1.5 py-0.5 text-[0.6875rem] font-bold text-[#021849]"
                                  : "font-medium text-[#5a6270]"
                              }
                            >
                              {isGoleiro ? "Goleiro" : "Linha"}
                            </span>
                            {item.eh_convidado && item.convidado_por_apelido && (
                              <span>· por {item.convidado_por_apelido}</span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                        {podePagarAgora ? (
                          <Link
                            href={`/minha-inscricao?grupoId=${grupoId}`}
                            title="Clique para enviar seu comprovante de pagamento"
                            className={`tap-target inline-flex min-w-[7.5rem] items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                              item.status_pagamento === "contestado"
                                ? "border-red-200 bg-red-100 text-red-700 hover:bg-red-200"
                                : "border-amber-200 bg-amber-100 text-amber-900 hover:bg-amber-200"
                            }`}
                          >
                            <IconeStatusPagamento status={item.status_pagamento} />
                            <span>{badge.texto}</span>
                            <span aria-hidden="true">→</span>
                          </Link>
                        ) : (
                          <StatusPagamentoBadge
                            status={item.status_pagamento}
                            textoCustom={badge.texto}
                            className="min-w-[7.5rem]"
                          />
                        )}
                        {podeRemoverAdm && (
                          <button
                            type="button"
                            disabled={removendoId === item.id}
                            aria-label={`Remover ${item.apelido}`}
                            title={`Remover ${item.apelido}`}
                            onClick={() => removerInscricaoAdm(item)}
                            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-red-200 text-red-600 transition hover:bg-red-50 disabled:opacity-50 sm:w-auto sm:px-3 sm:text-xs sm:font-semibold"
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
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Suplentes */}
          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#1a1a2e]">
                Fila de suplentes ({suplentes.length}/{vagasSuplentes})
              </h2>

              <div className="flex flex-wrap items-center gap-2">
                {dadosJogo?.permissoes.podeConfigurarConvidados && (
                  <button
                    type="button"
                    onClick={() => {
                      setRegraConvidadosAtivo(
                        dadosJogo.convidadosInfo?.ativo ?? true,
                      );
                      setRegraConvidadosLimite(
                        dadosJogo.convidadosInfo?.limitePorMembro ?? null,
                      );
                      setMostrarRegraConvidados((v) => !v);
                    }}
                    className="inline-flex min-h-11 items-center rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-xs font-semibold text-[#5a6270] transition hover:border-[#cbd5e1] hover:text-[#1a1a2e]"
                  >
                    Regra de convidados
                  </button>
                )}

                {jogo.status === "aberto" &&
                  dadosJogo?.permissoes.podeInscrever &&
                  (dadosJogo.convidadosInfo?.ativo ?? true) &&
                  suplentes.length < 5 &&
                  titulares.length + suplentes.length < 20 &&
                  (dadosJogo.convidadosInfo?.limitePorMembro === null ||
                    dadosJogo.convidadosInfo?.limitePorMembro === undefined ||
                    (dadosJogo.convidadosInfo?.meusConvidadosNoJogo ?? 0) <
                      dadosJogo.convidadosInfo.limitePorMembro) && (
                    <button
                      type="button"
                      onClick={() => setMostrarFormConvidado((v) => !v)}
                      className="inline-flex min-h-11 items-center rounded-lg bg-[#0066e6] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd]"
                    >
                      {mostrarFormConvidado
                        ? "Fechar"
                        : "+ Adicionar convidado"}
                    </button>
                  )}
              </div>
            </div>

            {/* Painel rápido ADM/Fiscal para alterar regra de convidados no dia */}
            {mostrarRegraConvidados &&
              dadosJogo?.permissoes.podeConfigurarConvidados && (
                <div className="mb-3 space-y-3 rounded-xl border border-[#bfdbfe] bg-[#f4f7fc] p-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-[#021849]">
                      Ajustar regra de convidados
                    </p>
                    <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-[#1a1a2e]">
                      <input
                        type="checkbox"
                        checked={regraConvidadosAtivo}
                        onChange={(e) =>
                          setRegraConvidadosAtivo(e.target.checked)
                        }
                        className="h-4 w-4 accent-[#0066e6]"
                      />
                      Permitir convidados
                    </label>
                  </div>

                  {regraConvidadosAtivo && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#5a6270]">
                        Limite por membro:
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
                        <option value="">Livre (sem limite)</option>
                        <option value="1">1 por membro</option>
                        <option value="2">2 por membro</option>
                        <option value="3">3 por membro</option>
                        <option value="4">4 por membro</option>
                        <option value="5">5 por membro</option>
                      </select>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={salvandoRegraConvidados}
                      onClick={salvarRegraConvidadosRapido}
                      className="rounded-lg bg-[#0066e6] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#0052bd] disabled:opacity-60"
                    >
                      {salvandoRegraConvidados ? "Salvando..." : "Salvar regra"}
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

                <p className="text-xs text-[#5a6270]">
                  O convidado entra na fila de suplentes{" "}
                  <strong>atrás dos membros do grupo</strong>. Caso suba para
                  titular, o pagamento é obrigatório via <strong>Pix</strong>{" "}
                  dentro do prazo.
                </p>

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

            {suplentes.length === 0 ? (
              <p className="rounded-xl bg-[#f4f7fc] p-4 text-center text-sm text-[#5a6270]">
                Nenhum suplente na fila.
              </p>
            ) : (
              <ul className="divide-y divide-[#f1f5f9]">
                {suplentes.map((item, idx) => {
                  const podeCancelarMeuConvidado =
                    Boolean(item.eh_convidado) &&
                    Boolean(dadosJogo?.membro?.id) &&
                    item.convidado_por_membro_id === dadosJogo?.membro?.id &&
                    Boolean(dadosJogo?.convidadosInfo?.podeCancelarConvidado);
                  return (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f1f5f9] text-xs font-bold text-[#5a6270]">
                          {16 + idx}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-[#1a1a2e]">
                              {item.apelido}
                            </p>
                            {item.eh_convidado && (
                              <span className="rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-1.5 py-0.5 text-[0.6875rem] font-semibold text-[#475569]">
                                Convidado
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#5a6270]">
                            <span
                              className={
                                item.posicao === "goleiro"
                                  ? "inline-flex items-center gap-1 rounded border border-[#cbd5e1] bg-[#f1f5f9] px-1.5 py-0.5 text-[0.6875rem] font-bold text-[#021849]"
                                  : "font-medium text-[#5a6270]"
                              }
                            >
                              {item.posicao === "goleiro" ? "Goleiro" : "Linha"}
                            </span>
                            {item.eh_convidado && item.convidado_por_apelido && (
                              <span>· por {item.convidado_por_apelido}</span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {item.com_advertencia && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[0.6875rem] font-semibold text-amber-800">
                            Advertência
                          </span>
                        )}
                        {Boolean(item.prazo_pagamento) &&
                          item.status_pagamento === "pendente" && (
                            <span className="rounded-full bg-red-100 px-2 py-0.5 text-[0.6875rem] font-semibold text-red-700">
                              Não pago
                            </span>
                          )}
                        <span className="inline-flex min-w-[6.5rem] items-center justify-center rounded-full border border-[#e2e8f0] bg-[#f8fafc] px-2.5 py-1 text-xs font-semibold text-[#5a6270]">
                          Suplente #{idx + 1}
                        </span>
                        {(podeRemoverAdm || podeCancelarMeuConvidado) && (
                          <button
                            type="button"
                            disabled={removendoId === item.id}
                            aria-label={`Remover ${item.apelido}`}
                            title={`Remover ${item.apelido}`}
                            onClick={() => removerInscricaoAdm(item)}
                            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-red-200 text-red-600 transition hover:bg-red-50 disabled:opacity-50 sm:w-auto sm:px-3 sm:text-xs sm:font-semibold"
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
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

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
        </>
      )}
    </PageContainer>
  );
}
