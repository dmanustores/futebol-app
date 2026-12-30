"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing, Clock, MessageSquareQuote, ShieldCheck } from "lucide-react";
import {
  HORAS_SEM_INSCRICAO_LEMBRETE_OPCOES,
  MAX_LEMBRETES_POR_DIA_OPCOES,
  type LembreteVagasConfig,
} from "@/src/domain/lembrete-vagas";
import {
  PLANOS_LABEL,
  planoPermiteBotWhatsapp,
  planoPermiteEditarMensagensBot,
  planoUsaMensagensBoleiras,
  type PlanoGrupo,
} from "@/src/domain/mensagens-catalogo";
import type {
  WhatsappComandosVariantesConfig,
  WhatsappEventosAtivosConfig,
  WhatsappMensagensVariantesConfig,
} from "@/src/schemas/grupos";
import {
  ITENS_FRASES_BOT,
  WhatsappFrasesBotCard,
} from "@/src/components/WhatsappFrasesBotCard";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";

export type SubsecaoBot = "eventos" | "regras" | "frases";

interface StatusBot {
  status: "desconectado" | "conectando" | "aguardando_qr" | "conectado";
  conectado: boolean;
  numeroConectado: string | null;
  nomeConectado: string | null;
  qrDataUrl: string | null;
  ultimoErro: string | null;
}

interface GrupoWaItem {
  id: string;
  subject: string;
  size?: number;
}

interface Props {
  grupoId: string;
  plano: PlanoGrupo;
  isSuperadmin?: boolean;
  subsecao: SubsecaoBot | null;
  onSubsecaoChange: (v: SubsecaoBot | null) => void;
  servidorConfigurado: boolean;
  botAtivo: boolean;
  onBotAtivoChange: (v: boolean) => void;
  comandosAtivos: boolean;
  onComandosAtivosChange: (v: boolean) => void;
  grupoJid: string;
  onGrupoJidChange: (v: string) => void;
  eventos: WhatsappEventosAtivosConfig;
  onEventosChange: (v: WhatsappEventosAtivosConfig) => void;
  lembreteConfig: LembreteVagasConfig;
  onLembreteConfigChange: (v: LembreteVagasConfig) => void;
  variantes: WhatsappMensagensVariantesConfig;
  onVariantesChange: (v: WhatsappMensagensVariantesConfig) => void;
  comandosVariantes: WhatsappComandosVariantesConfig;
  onComandosVariantesChange: (v: WhatsappComandosVariantesConfig) => void;
  salvando: boolean;
  onSalvarBot: () => Promise<void>;
}

export function WhatsappBotConfigCard({
  grupoId,
  plano,
  isSuperadmin = false,
  subsecao,
  onSubsecaoChange,
  servidorConfigurado,
  botAtivo,
  onBotAtivoChange,
  comandosAtivos,
  onComandosAtivosChange,
  grupoJid,
  onGrupoJidChange,
  eventos,
  onEventosChange,
  lembreteConfig,
  onLembreteConfigChange,
  variantes,
  onVariantesChange,
  comandosVariantes,
  onComandosVariantesChange,
  salvando,
  onSalvarBot,
}: Props) {
  const [statusBot, setStatusBot] = useState<StatusBot | null>(null);
  const [carregandoStatus, setCarregandoStatus] = useState(false);
  const [gruposWa, setGruposWa] = useState<GrupoWaItem[]>([]);
  const [carregandoGrupos, setCarregandoGrupos] = useState(false);
  const [executandoAcao, setExecutandoAcao] = useState(false);
  const [erroQrImagem, setErroQrImagem] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const consultarStatus = useCallback(
    async (incluirGrupos = false, silencioso = false) => {
      if (!grupoId || !servidorConfigurado) return;
      if (!silencioso) {
        setCarregandoStatus(true);
        setErro(null);
      }
      if (incluirGrupos) setCarregandoGrupos(true);

      try {
        const res = await fetch(
          `/api/grupos/${grupoId}/whatsapp${incluirGrupos ? "?grupos=1" : ""}`,
          { cache: "no-store" },
        );
        const data = await res.json();
        if (!res.ok) {
          if (!silencioso) {
            setErro(data.erro || "Não foi possível consultar o status do bot.");
          }
          return;
        }
        if (data?.botDisponivel === false) {
          setStatusBot(null);
          if (!silencioso) {
            setErro(
              data.erroBot ||
                "Servidor do bot temporariamente indisponível. Aguarde alguns segundos e tente novamente.",
            );
          }
          return;
        }
        setStatusBot(data.status ?? null);
        if (incluirGrupos && Array.isArray(data.grupos)) {
          setGruposWa(data.grupos);
          if (data.grupos.length === 0) {
            setErro(
              "Nenhum grupo encontrado. Adicione o número do bot ao grupo do futebol e tente novamente.",
            );
          } else {
            setMsg(`${data.grupos.length} grupo(s) carregado(s). Selecione abaixo e salve.`);
          }
        }
      } catch {
        if (!silencioso) setErro("Erro de conexão ao consultar o bot.");
      } finally {
        if (!silencioso) setCarregandoStatus(false);
        if (incluirGrupos) setCarregandoGrupos(false);
      }
    },
    [grupoId, servidorConfigurado],
  );

  // Carrega status inicial quando servidor estiver configurado
  useEffect(() => {
    if (!servidorConfigurado || !grupoId) return;
    let ativo = true;
    fetch(`/api/grupos/${grupoId}/whatsapp`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!ativo || !data) return;
        if (data.botDisponivel === false) {
          setStatusBot(null);
          setErro(
            data.erroBot ||
              "Servidor do bot temporariamente indisponível. Aguarde alguns segundos e clique em Atualizar status.",
          );
          return;
        }
        if (data.status) {
          setStatusBot(data.status);
        }
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [servidorConfigurado, grupoId]);

  // Atualiza automaticamente a cada 4s enquanto estiver aguardando leitura do QR Code
  useEffect(() => {
    if (!servidorConfigurado || !statusBot) return;
    if (statusBot.status !== "aguardando_qr" && statusBot.status !== "conectando") {
      return;
    }
    const timer = window.setInterval(() => {
      void consultarStatus(false, true);
    }, 4_000);
    return () => window.clearInterval(timer);
  }, [servidorConfigurado, statusBot, consultarStatus]);

  async function executarAcaoBot(acao: "testar" | "reconectar" | "desconectar") {
    if (!grupoId) return;
    setExecutandoAcao(true);
    setErro(null);
    setMsg(null);
    try {
      const res = await fetch(`/api/grupos/${grupoId}/whatsapp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          acao,
          ...(acao === "testar" && grupoJid.trim()
            ? { grupoJid: grupoJid.trim() }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível concluir a ação.");
        return;
      }

      if (data.status) {
        setStatusBot(data.status);
      }

      if (acao === "testar") {
        setMsg("Mensagem de teste enviada no grupo do WhatsApp!");
      } else if (acao === "desconectar") {
        setGruposWa([]);
        setMsg("WhatsApp desconectado. Aguarde alguns segundos para gerar um novo QR Code.");
        window.setTimeout(() => void consultarStatus(false, true), 2_500);
      } else {
        setMsg("Solicitada reconexão / atualização do QR Code.");
        window.setTimeout(() => void consultarStatus(false, true), 2_000);
      }
    } catch {
      setErro("Erro de conexão com o servidor do bot.");
    } finally {
      setExecutandoAcao(false);
    }
  }

  const permiteBot = planoPermiteBotWhatsapp(plano);
  const usaBoleiro = planoUsaMensagensBoleiras(plano);
  const permiteEditarFrases = planoPermiteEditarMensagensBot(plano);

  const badgeStatus = !permiteBot
    ? { texto: `Plano ${PLANOS_LABEL[plano]}`, classe: "bg-zinc-100 text-zinc-700" }
    : !servidorConfigurado
      ? { texto: "Variáveis pendentes na Vercel", classe: "bg-amber-100 text-amber-900" }
      : statusBot?.conectado
        ? {
            texto: `Conectado${statusBot.numeroConectado ? ` · ${statusBot.numeroConectado}` : ""}`,
            classe: "bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-200",
          }
        : statusBot?.status === "aguardando_qr"
          ? { texto: "Aguardando QR Code", classe: "bg-blue-100 text-blue-900" }
          : statusBot?.status === "conectando"
            ? { texto: "Conectando...", classe: "bg-amber-100 text-amber-900" }
            : { texto: "Desconectado", classe: "bg-zinc-100 text-zinc-700" };

  if (!permiteBot) {
    return (
      <section className="space-y-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold tracking-tight text-[#1a1a2e]">
              Bot de WhatsApp (Avisos no grupo)
            </h2>
            <p className="mt-0.5 text-xs text-[#5a6270]">
              Envio automático no grupo do WhatsApp e comandos (!lista, !times, !pix, !local).
            </p>
          </div>
          <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-bold text-zinc-700 dark:bg-[#071633] dark:text-[#c5d5e9]">
            Plano {PLANOS_LABEL[plano]}
          </span>
        </div>
        <div className="rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] p-3.5 text-xs text-[#1a1a2e] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#e2e8f0]">
          <p className="font-bold text-[#0066e6] dark:text-[#38c6ff]">
            Recurso exclusivo do Plano PRO
          </p>
          <p className="mt-1 text-[#475569] dark:text-[#9fb3d1]">
            No plano <strong>Basic</strong> o grupo utiliza mural interno, notificações Push e compartilhamento manual no WhatsApp. No plano <strong>PRO</strong> libera o Bot de WhatsApp automático, modo <strong>Boleiro Aleatório</strong> e personalização livre das frases.
          </p>
        </div>
      </section>
    );
  }

  const eventosConfiguraveis = ITENS_FRASES_BOT.filter((i) => i.temToggle);
  const totalEventosAtivos = eventosConfiguraveis.filter(
    (i) => eventos[i.chave as keyof WhatsappEventosAtivosConfig],
  ).length;

  const nomesJanelasAtivas = [
    lembreteConfig.enviar_manha ? "Manhã" : null,
    lembreteConfig.enviar_tarde ? "Tarde" : null,
    lembreteConfig.enviar_noite ? "Noite" : null,
  ].filter(Boolean);
  const resumoJanelas =
    nomesJanelasAtivas.length > 0
      ? nomesJanelasAtivas.join(", ")
      : "Nenhuma janela";

  if (subsecao === "eventos") {
    return (
      <section className="space-y-4">
        <div className="space-y-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#1a1a2e]">
                Eventos automáticos do bot
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#5a6270]">
                Escolha quais avisos o bot deve enviar automaticamente no grupo
                do WhatsApp.
              </p>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                botAtivo
                  ? "bg-[#e8f4ff] text-[#0066e6]"
                  : "bg-[#f1f5f9] text-[#64748b]"
              }`}
            >
              {botAtivo
                ? `${totalEventosAtivos}/${eventosConfiguraveis.length} ativos`
                : "Avisos pausados"}
            </span>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#bfdbfe] bg-[#f8fbff] p-3 text-xs font-bold text-[#1a1a2e]">
            <span>Enviar avisos automáticos no grupo do WhatsApp</span>
            <input
              type="checkbox"
              checked={botAtivo}
              onChange={(e) => onBotAtivoChange(e.target.checked)}
              disabled={salvando}
              className="h-4 w-4 shrink-0 accent-[#0066e6]"
            />
          </label>
        </div>

        <div
          className={`grid grid-cols-1 gap-3 xl:grid-cols-2 ${
            !botAtivo ? "opacity-60" : ""
          }`}
        >
          {eventosConfiguraveis.map((item) => {
            const chave = item.chave as keyof WhatsappEventosAtivosConfig;
            const ativoEvento = eventos[chave];
            return (
              <label
                key={item.chave}
                className="flex cursor-pointer items-start justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-3.5 transition hover:border-[#cbd5e1]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-extrabold text-[#1a1a2e]">
                      {item.titulo}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        ativoEvento && botAtivo
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-[#f1f5f9] text-[#64748b]"
                      }`}
                    >
                      {!botAtivo
                        ? "Bot pausado"
                        : ativoEvento
                          ? "Ativo"
                          : "Pausado"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#5a6270]">
                    {item.quando}
                  </p>
                </div>

                <input
                  type="checkbox"
                  checked={ativoEvento}
                  onChange={(e) =>
                    onEventosChange({
                      ...eventos,
                      [chave]: e.target.checked,
                    })
                  }
                  disabled={salvando || !botAtivo}
                  className="mt-1 h-4 w-4 shrink-0 accent-[#0066e6]"
                />
              </label>
            );
          })}
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={salvando}
            onClick={() => void onSalvarBot()}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#0066e6] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60 sm:w-auto"
          >
            {salvando ? "Salvando..." : "Salvar eventos"}
          </button>
        </div>
      </section>
    );
  }

  if (subsecao === "regras") {
    return (
      <section className="space-y-4">
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#1a1a2e]">
                Horários e Regras do Bot
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#5a6270]">
                Ajuste a frequência do lembrete de vagas abertas e confira as
                regras automáticas de proteção contra spam.
              </p>
            </div>
            <span className="rounded-full bg-[#e8f4ff] px-2.5 py-1 text-[11px] font-bold text-[#0066e6]">
              Lembrete {lembreteConfig.horas_sem_inscricao}h · até{" "}
              {lembreteConfig.max_por_dia}x/dia
            </span>
          </div>
        </div>

        <div className="space-y-4 rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-bold text-[#1a1a2e]">
              <Clock
                size={14}
                strokeWidth={ICON_STROKE}
                className="text-[#0066e6]"
                aria-hidden="true"
              />
              <span>Tempo sem nova inscrição antes de lembrar vagas abertas</span>
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {HORAS_SEM_INSCRICAO_LEMBRETE_OPCOES.map((horas) => {
                const selecionado =
                  lembreteConfig.horas_sem_inscricao === horas;
                return (
                  <button
                    key={horas}
                    type="button"
                    disabled={salvando}
                    onClick={() =>
                      onLembreteConfigChange({
                        ...lembreteConfig,
                        horas_sem_inscricao: horas,
                      })
                    }
                    className={`min-h-11 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      selecionado
                        ? "border-[#0066e6] bg-[#e8f4ff] text-[#0066e6]"
                        : "border-[#e2e8f0] bg-[#f8fafc] text-[#475569] hover:border-[#cbd5e1]"
                    }`}
                  >
                    {horas}h{horas === 3 ? " (padrão)" : ""}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-[#f1f5f9] pt-4">
            <p className="text-xs font-bold text-[#1a1a2e]">
              Limite máximo de lembretes por dia
            </p>
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              {MAX_LEMBRETES_POR_DIA_OPCOES.map((qtd) => {
                const selecionado = lembreteConfig.max_por_dia === qtd;
                return (
                  <button
                    key={qtd}
                    type="button"
                    disabled={salvando}
                    onClick={() =>
                      onLembreteConfigChange({
                        ...lembreteConfig,
                        max_por_dia: qtd,
                      })
                    }
                    className={`min-h-11 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      selecionado
                        ? "border-[#0066e6] bg-[#e8f4ff] text-[#0066e6]"
                        : "border-[#e2e8f0] bg-[#f8fafc] text-[#475569] hover:border-[#cbd5e1]"
                    }`}
                  >
                    {qtd}x/dia{qtd === 3 ? " (padrão)" : ""}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-[#f1f5f9] pt-4">
            <p className="text-xs font-bold text-[#1a1a2e]">
              Janelas permitidas (sempre antes da hora do jogo)
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {(
                [
                  {
                    campo: "enviar_manha" as const,
                    label: "Manhã (08h–13h)",
                  },
                  {
                    campo: "enviar_tarde" as const,
                    label: "Tarde (13h–19h)",
                  },
                  {
                    campo: "enviar_noite" as const,
                    label: "Início da noite (19h–21h)",
                  },
                ] as const
              ).map((janela) => (
                <label
                  key={janela.campo}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3.5 py-2 text-xs font-semibold text-[#1a1a2e]"
                >
                  <input
                    type="checkbox"
                    checked={lembreteConfig[janela.campo]}
                    disabled={salvando}
                    onChange={(e) =>
                      onLembreteConfigChange({
                        ...lembreteConfig,
                        [janela.campo]: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-[#0066e6]"
                  />
                  <span>{janela.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-2 rounded-2xl border border-[#e2e8f0] bg-[#f8fafc] p-4 text-xs text-[#475569]">
          <p className="flex items-center gap-1.5 font-extrabold text-[#1a1a2e]">
            <ShieldCheck
              size={14}
              strokeWidth={ICON_STROKE}
              className="text-[#0066e6]"
              aria-hidden="true"
            />
            <span>Regras automáticas ativas no grupo</span>
          </p>
          <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed">
            <li>
              <strong>Pré-abertura:</strong> envia contagem regressiva{" "}
              <strong>2h antes</strong> e <strong>1h antes</strong> da abertura,
              e libera a lista na hora configurada.
            </li>
            <li>
              <strong>Lembrete de vagas:</strong> aguarda no mínimo{" "}
              <strong>2h após a abertura</strong>, respeita o intervalo sem
              inscrições até{" "}
              <strong>{lembreteConfig.max_por_dia}x por dia</strong> e pausa
              automaticamente quando a lista enche (avisando 1x ao completar e
              no dia do jogo) ou quando chega a hora da partida.
            </li>
            <li>
              <strong>Anti-spam de comandos:</strong> intervalo de{" "}
              <strong>60s</strong> por comando repetido, <strong>10s</strong>{" "}
              entre comandos e limite de <strong>6 respostas a cada 5 min</strong>.
            </li>
          </ul>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={salvando}
            onClick={() => void onSalvarBot()}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#0066e6] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60 sm:w-auto"
          >
            {salvando ? "Salvando..." : "Salvar horários e regras"}
          </button>
        </div>
      </section>
    );
  }

  if (subsecao === "frases") {
    return (
      <WhatsappFrasesBotCard
        plano={plano}
        isSuperadmin={isSuperadmin}
        eventos={eventos}
        variantes={variantes}
        onVariantesChange={onVariantesChange}
        comandosVariantes={comandosVariantes}
        onComandosVariantesChange={onComandosVariantesChange}
        salvando={salvando}
        onSalvar={onSalvarBot}
      />
    );
  }

  return (
    <section className="space-y-4 rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-extrabold tracking-tight text-[#1a1a2e]">
            Bot de WhatsApp (Baileys · Avisos no grupo)
          </h2>
          <p className="mt-0.5 text-xs text-[#5a6270]">
            Envia automaticamente no grupo do WhatsApp quando a lista da partida
            abrir, um suplente for promovido ou os times forem confirmados.
          </p>
        </div>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-bold ${badgeStatus.classe}`}
        >
          {badgeStatus.texto}
        </span>
      </div>

      {!servidorConfigurado && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <p className="font-bold">Servidor do bot ainda não configurado na Vercel</p>
          <p className="mt-1">
            Suba o micro-serviço da pasta{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-xs">
              bot/
            </code>{" "}
            e cadastre{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-xs">
              WHATSAPP_BOT_URL
            </code>{" "}
            e{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-xs">
              WHATSAPP_BOT_SECRET
            </code>{" "}
            na Vercel para conectar via QR Code direto aqui.
          </p>
        </div>
      )}

      {msg && (
        <div className="rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-3.5 py-2 text-xs font-semibold text-[#0066e6]">
          {msg}
        </div>
      )}
      {erro && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700">
          {erro}
        </div>
      )}

      {/* Área de conexão / QR Code integrado */}
      {servidorConfigurado && (
        <div className="space-y-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[#1a1a2e]">
                Conexão do WhatsApp do bot
              </p>
              <p className="text-xs text-[#5a6270]">
                {statusBot?.conectado
                  ? `Conectado como ${statusBot.nomeConectado || statusBot.numeroConectado || "WhatsApp"}.`
                  : statusBot?.ultimoErro ||
                    "Escaneie o QR Code com o celular do bot em Aparelhos conectados."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={carregandoStatus || executandoAcao}
                onClick={() => void consultarStatus(false, false)}
                className="inline-flex min-h-11 items-center rounded-lg border border-[#cbd5e1] bg-white px-3.5 py-2 text-xs font-bold text-[#1a1a2e] transition hover:bg-[#f1f5f9] disabled:opacity-50"
              >
                {carregandoStatus ? "Atualizando..." : "Atualizar status"}
              </button>
              {statusBot?.conectado ? (
                <button
                  type="button"
                  disabled={executandoAcao}
                  onClick={() => void executarAcaoBot("desconectar")}
                  className="inline-flex min-h-11 items-center rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-bold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                >
                  Desconectar
                </button>
              ) : (
                <button
                  type="button"
                  disabled={executandoAcao}
                  onClick={() => void executarAcaoBot("reconectar")}
                  className="inline-flex min-h-11 items-center rounded-lg bg-[#0066e6] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#0052bd] disabled:opacity-50"
                >
                  Gerar QR Code
                </button>
              )}
            </div>
          </div>

          {!statusBot?.conectado && statusBot?.qrDataUrl && (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-[#e2e8f0] bg-white p-4 text-center">
              {erroQrImagem ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs font-medium text-amber-900">
                  Não foi possível renderizar o QR Code. Clique em &ldquo;Gerar QR Code&rdquo; para tentar novamente.
                </div>
              ) : (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={statusBot.qrDataUrl}
                  alt="QR Code para conectar o bot do WhatsApp"
                  onError={() => setErroQrImagem(true)}
                  className="h-56 w-56 rounded-lg border border-[#e2e8f0]"
                />
              )}
              <p className="text-xs font-semibold text-[#1a1a2e]">
                Abra o WhatsApp do bot → Aparelhos conectados → Conectar aparelho
              </p>
              <p className="text-xs text-[#5a6270]">
                Esta tela atualiza automaticamente assim que você escanear.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Configuração do grupo destino e frases */}
      <div className="space-y-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3.5">
        <label className="flex cursor-pointer items-start gap-2.5 text-xs font-semibold text-[#334155]">
          <input
            type="checkbox"
            checked={comandosAtivos}
            onChange={(e) => onComandosAtivosChange(e.target.checked)}
            disabled={salvando || !botAtivo}
            className="mt-0.5 h-4 w-4 accent-[#0066e6]"
          />
          <span>
            Responder comandos dos jogadores no grupo{" "}
            <span className="font-normal text-[#5a6270]">
              (!lista, !times, !pix, !local, !horario, !clima, !ajuda — com proteção anti-spam)
            </span>
          </span>
        </label>

        <div className="space-y-2">
          <label
            htmlFor="whatsapp-grupo-jid"
            className="block text-xs font-bold text-[#1a1a2e]"
          >
            ID do grupo no WhatsApp (JID)
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="whatsapp-grupo-jid"
              type="text"
              placeholder="Ex.: 120363000000000000@g.us"
              value={grupoJid}
              onChange={(e) => onGrupoJidChange(e.target.value)}
              disabled={salvando}
              className="h-10 min-w-0 flex-1 rounded-xl border border-[#cbd5e1] bg-white px-3 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6]"
            />
              <button
                type="button"
                disabled={
                  carregandoGrupos ||
                  !servidorConfigurado ||
                  !statusBot?.conectado ||
                  salvando
                }
                onClick={() => void consultarStatus(true, false)}
                className="min-h-11 shrink-0 rounded-xl border border-[#cbd5e1] bg-white px-3.5 text-xs font-bold text-[#1a1a2e] transition hover:bg-[#f1f5f9] disabled:opacity-50"
              >
                {carregandoGrupos ? "Buscando..." : "Carregar grupos do WhatsApp"}
              </button>
            </div>

            {gruposWa.length > 0 && (
              <select
                value={grupoJid}
                onChange={(e) => onGrupoJidChange(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 text-sm font-medium text-[#1a1a2e] outline-none focus:border-[#0066e6]"
              >
              <option value="">Selecione o grupo do WhatsApp...</option>
              {gruposWa.map((gw) => (
                <option key={gw.id} value={gw.id}>
                  {gw.subject}
                  {gw.size ? ` (${gw.size} participantes)` : ""}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Submenus em cascata dentro do Bot: Eventos, Horários e Regras, e Frases */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => onSubsecaoChange("eventos")}
            className="group flex flex-col justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-3.5 text-left transition hover:border-[#cbd5e1] active:scale-[0.98]"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e8f4ff] text-[#0066e6]">
                <BellRing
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
              <p className="truncate text-sm font-extrabold text-[#1a1a2e]">
                Eventos
              </p>
              <p className="mt-0.5 truncate text-xs text-[#5a6270]">
                {botAtivo
                  ? `${totalEventosAtivos}/${eventosConfiguraveis.length} ativos · Ligar ou pausar`
                  : "Avisos pausados · Configurar"}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSubsecaoChange("regras")}
            className="group flex flex-col justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-3.5 text-left transition hover:border-[#cbd5e1] active:scale-[0.98]"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e8f4ff] text-[#0066e6]">
                <Clock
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
              <p className="truncate text-sm font-extrabold text-[#1a1a2e]">
                Horários e Regras
              </p>
              <p className="mt-0.5 truncate text-xs text-[#5a6270]">
                {lembreteConfig.horas_sem_inscricao}h · até{" "}
                {lembreteConfig.max_por_dia}x/dia · {resumoJanelas}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSubsecaoChange("frases")}
            className="group flex flex-col justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-3.5 text-left transition hover:border-[#cbd5e1] active:scale-[0.98]"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e8f4ff] text-[#0066e6]">
                <MessageSquareQuote
                  size={ICON_SIZE.md}
                  strokeWidth={ICON_STROKE}
                  aria-hidden="true"
                />
              </span>
              <span className="rounded-full bg-[#e8f4ff] px-2 py-0.5 text-[10px] font-bold text-[#0066e6]">
                Plano {PLANOS_LABEL[plano]}
              </span>
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-[#1a1a2e]">
                Frases
              </p>
              <p className="mt-0.5 truncate text-xs text-[#5a6270]">
                {permiteEditarFrases
                  ? "Ver e editar variações"
                  : usaBoleiro
                    ? "Ver variações boleiras"
                    : "Ver mensagens padrão"}
              </p>
            </div>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={
              executandoAcao ||
              !servidorConfigurado ||
              !statusBot?.conectado ||
              !grupoJid.trim()
            }
            onClick={() => void executarAcaoBot("testar")}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-4 py-2 text-xs font-bold text-[#0066e6] transition hover:bg-[#d6ebff] disabled:opacity-50"
          >
            {executandoAcao ? "Enviando..." : "Enviar mensagem de teste"}
          </button>
          <button
            type="button"
            disabled={salvando}
            onClick={() => void onSalvarBot()}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
          >
            {salvando ? "Salvando..." : "Salvar bot"}
          </button>
        </div>
      </div>
    </section>
  );
}
