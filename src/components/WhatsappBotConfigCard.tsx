"use client";

import { useCallback, useEffect, useState } from "react";
import {
  PLANOS_LABEL,
  planoPermiteBotWhatsapp,
  planoPermiteEditarMensagensBot,
  planoUsaMensagensBoleiras,
  type PlanoGrupo,
} from "@/src/domain/mensagens-catalogo";
import {
  WHATSAPP_EVENTOS_PADRAO,
  WHATSAPP_MENSAGENS_PADRAO,
  type WhatsappEventosAtivosConfig,
  type WhatsappMensagensConfig,
} from "@/src/schemas/grupos";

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
  servidorConfigurado: boolean;
  botAtivo: boolean;
  onBotAtivoChange: (v: boolean) => void;
  comandosAtivos: boolean;
  onComandosAtivosChange: (v: boolean) => void;
  grupoJid: string;
  onGrupoJidChange: (v: string) => void;
  mensagens: WhatsappMensagensConfig;
  onMensagensChange: (v: WhatsappMensagensConfig) => void;
  eventos: WhatsappEventosAtivosConfig;
  onEventosChange: (v: WhatsappEventosAtivosConfig) => void;
  salvando: boolean;
  onSalvarBot: () => Promise<void>;
}

const ITENS_MENSAGEM = [
  {
    chave: "lista_aberta",
    titulo: "Lista da partida liberada",
    dica: "Variável disponível: {grupo}",
    temToggle: true,
  },
  {
    chave: "lembrete_vagas",
    titulo: "Lembrete de vagas abertas (manhã e tarde se ficar 3h+ sem inscrição)",
    dica: "Variáveis: {vagas}, {titulares}, {max_titulares}, {goleiros}, {grupo}",
    temToggle: true,
  },
  {
    chave: "suplente_promovido",
    titulo: "Suplente promovido para titular",
    dica: "Variáveis: {jogador}, {status_pagamento}, {grupo}",
    temToggle: true,
  },
  {
    chave: "times_confirmados",
    titulo: "Times confirmados",
    dica: "Variáveis: {times}, {grupo}",
    temToggle: true,
  },
  {
    chave: "sorteio_desatualizado",
    titulo: "Alteração na lista após sorteio",
    dica: "Variável disponível: {grupo}",
    temToggle: true,
  },
  {
    chave: "teste",
    titulo: "Mensagem de teste",
    dica: "Variável disponível: {grupo}",
    temToggle: false,
  },
] as const;

export function WhatsappBotConfigCard({
  grupoId,
  plano,
  servidorConfigurado,
  botAtivo,
  onBotAtivoChange,
  comandosAtivos,
  onComandosAtivosChange,
  grupoJid,
  onGrupoJidChange,
  mensagens,
  onMensagensChange,
  eventos,
  onEventosChange,
  salvando,
  onSalvarBot,
}: Props) {
  const [statusBot, setStatusBot] = useState<StatusBot | null>(null);
  const [carregandoStatus, setCarregandoStatus] = useState(false);
  const [gruposWa, setGruposWa] = useState<GrupoWaItem[]>([]);
  const [carregandoGrupos, setCarregandoGrupos] = useState(false);
  const [executandoAcao, setExecutandoAcao] = useState(false);
  const [mostrarMensagens, setMostrarMensagens] = useState(false);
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
        if (ativo && data?.status) {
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
          ...(acao === "testar" ? { textoTeste: mensagens.teste } : {}),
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
          <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-bold text-zinc-700">
            Plano Free
          </span>
        </div>
        <div className="rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] p-3.5 text-xs text-[#1a1a2e]">
          <p className="font-bold text-[#0066e6]">
            Recurso disponível a partir do Plano Basic
          </p>
          <p className="mt-1 text-[#475569]">
            No plano <strong>Free</strong> o grupo usa mural interno, notificações Push e compartilhamento manual no WhatsApp. No <strong>Basic</strong> o bot envia mensagens padrão automaticamente; no <strong>Pro</strong> libera o modo <strong>Boleiro Aleatório</strong>; e no <strong>Ultra</strong> permite personalizar cada frase livremente.
          </p>
        </div>
      </section>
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
        <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-[#1a1a2e]">
          <input
            type="checkbox"
            checked={botAtivo}
            onChange={(e) => onBotAtivoChange(e.target.checked)}
            disabled={salvando}
            className="h-4 w-4 accent-[#0066e6]"
          />
          <span>Enviar avisos automáticos no grupo do WhatsApp</span>
        </label>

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
              (!lista, !times, !pix, !local, !horario, !ajuda — com proteção anti-spam)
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

        {/* Estilo e editor de frases conforme o plano */}
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-xs font-bold text-[#1a1a2e]">
                  Mensagens automáticas do bot
                </p>
                <span className="rounded-full bg-[#e8f4ff] px-2 py-0.5 text-[10px] font-bold text-[#0066e6]">
                  Plano {PLANOS_LABEL[plano]} ·{" "}
                  {permiteEditarFrases
                    ? "Boleiro + Personalizável"
                    : usaBoleiro
                      ? "Modo Boleiro Aleatório"
                      : "Mensagens Padrão"}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#5a6270]">
                {permiteEditarFrases
                  ? "Edite as frases livremente ou deixe o padrão para sortear variantes boleiras (o link do app é incluído automaticamente)."
                  : usaBoleiro
                    ? "No Plano Pro o bot sorteia frases boleiras aleatórias sem repetir. A edição livre de textos estará disponível no Plano Ultra."
                    : "No Plano Basic o bot utiliza as mensagens padrão do sistema. Faça upgrade para o Pro para liberar frases boleiras aleatórias."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMostrarMensagens((v) => !v)}
              className="inline-flex min-h-11 items-center rounded-lg border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2 text-xs font-bold text-[#1a1a2e] transition hover:bg-[#f1f5f9]"
            >
              {mostrarMensagens
                ? "Ocultar eventos"
                : permiteEditarFrases
                  ? "Ver e editar frases"
                  : "Configurar eventos"}
            </button>
          </div>

          {mostrarMensagens && (
            <div className="mt-3 space-y-3 border-t border-[#f1f5f9] pt-3">
              {ITENS_MENSAGEM.map((item) => {
                const ativoEvento = item.temToggle ? eventos[item.chave] : true;
                return (
                  <div
                    key={item.chave}
                    className="space-y-1.5 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor={`wa-msg-${item.chave}`}
                        className="text-xs font-bold text-[#1a1a2e]"
                      >
                        {item.titulo}
                      </label>
                      {item.temToggle && (
                        <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#475569]">
                          <input
                            type="checkbox"
                            checked={ativoEvento}
                            onChange={(e) =>
                              onEventosChange({
                                ...eventos,
                                [item.chave]: e.target.checked,
                              })
                            }
                            disabled={salvando}
                            className="h-3.5 w-3.5 accent-[#0066e6]"
                          />
                          <span>Enviar no grupo</span>
                        </label>
                      )}
                    </div>
                    {permiteEditarFrases && (
                      <>
                        <textarea
                          id={`wa-msg-${item.chave}`}
                          rows={2}
                          maxLength={500}
                          disabled={salvando || !ativoEvento}
                          value={mensagens[item.chave]}
                          onChange={(e) =>
                            onMensagensChange({
                              ...mensagens,
                              [item.chave]: e.target.value,
                            })
                          }
                          className="w-full rounded-xl border border-[#cbd5e1] bg-white px-3 py-2 text-xs text-[#1a1a2e] outline-none focus:border-[#0066e6] disabled:opacity-50"
                        />
                        <p className="text-[0.6875rem] text-[#5a6270]">{item.dica}</p>
                      </>
                    )}
                  </div>
                );
              })}

              {permiteEditarFrases && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={salvando}
                    onClick={() => {
                      onMensagensChange({ ...WHATSAPP_MENSAGENS_PADRAO });
                      onEventosChange({ ...WHATSAPP_EVENTOS_PADRAO });
                      setMsg(
                        "Textos padrão restaurados. Clique em Salvar bot para confirmar.",
                      );
                    }}
                    className="tap-target text-xs font-semibold text-[#5a6270] hover:text-[#1a1a2e] hover:underline"
                  >
                    Restaurar textos padrão
                  </button>
                </div>
              )}
            </div>
          )}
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
