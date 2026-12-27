import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import {
  BOT_MENSAGENS_BOLEIRAS,
  formatarTituloPushComGrupo,
  MENSAGENS_PLANO_SEMANAL,
  planoPermiteBotWhatsapp,
  planoPermiteEditarMensagensBot,
  planoUsaMensagensBoleiras,
  PUSH_MENSAGENS_BOLEIRAS,
  sortearVarianteSemRepetir,
  STATUS_PAGAMENTO_PROMOCAO,
  tomDoPlano,
  type EventoBotWhatsapp,
  type EventoPlanoSemanal,
} from "@/src/domain/mensagens-catalogo";
import {
  extrairConfigGrupo,
  renderizarMensagemWhatsapp,
  WHATSAPP_MENSAGENS_PADRAO,
  type WhatsappEventosAtivosConfig,
  type WhatsappMensagensConfig,
} from "@/src/schemas/grupos";
import { executarEnvioWhatsappComRetry } from "@/src/domain/whatsapp-envio";
import { getDb } from "@/src/server/db";
import { getEnv } from "@/src/server/env";
import { registrarLog } from "@/src/server/logs";
import { registrarErroSistema } from "@/src/server/radar-erros";
import {
  botWhatsappEstaConfigurado,
  enviarMensagemGrupoBotWhatsapp,
  reconectarBotWhatsapp,
} from "@/src/server/whatsapp-bot";

export function obterBaseUrlRequisicao(request?: Request): string {
  if (request) {
    const forwardedHost = request.headers.get("x-forwarded-host");
    const host = forwardedHost || request.headers.get("host");
    if (host) {
      const forwardedProto = request.headers.get("x-forwarded-proto");
      const proto =
        forwardedProto ||
        (host.startsWith("localhost") || host.startsWith("127.0.0.1")
          ? "http"
          : "https");
      return `${proto}://${host}`.replace(/\/+$/, "");
    }
    try {
      return new URL(request.url).origin.replace(/\/+$/, "");
    } catch {
      // fallback abaixo
    }
  }

  try {
    return getEnv().APP_URL.replace(/\/+$/, "");
  } catch {
    return "";
  }
}

export function obterUrlAppConfigurada(): string {
  try {
    return getEnv().APP_URL.trim().replace(/\/+$/, "");
  } catch {
    return "";
  }
}

export function caminhoDestinoAviso(tipo: string, grupoId?: string): string {
  const qs = grupoId ? `?grupoId=${encodeURIComponent(grupoId)}` : "";
  switch (tipo) {
    case "aquecimento_vespera":
    case "pre_abertura_hoje":
    case "lista_aberta":
    case "lembrete_vagas":
    case "lista_completa_dia_jogo":
    case "partida_cancelada":
    case "partida_reaberta":
      return `/lista${qs}`;
    case "times_confirmados":
      return `/times${qs}`;
    case "sorteio_aguardando_aprovacao":
    case "sorteio_desatualizado":
      return `/gestao/sorteio${qs}`;
    case "cadastro_pendente":
      return `/gestao/pendentes${qs}`;
    case "suplente_promovido":
    case "lembrete_pagamento":
      return `/minha-inscricao${qs}`;
    case "partidas_resumo":
      return `/partidas${qs}`;
    default:
      return "/inicio";
  }
}

const RODAPES_APP_BOLEIRO = [
  "📲 Abre o app *Peneira-FC* e confere tudo por lá, craque!",
  "📲 Cola lá no app *Peneira-FC* pra acompanhar — sem migué!",
  "📲 Confere os detalhes direto no app *Peneira-FC*!",
] as const;

export function montarTextoWhatsappAvisoApp(
  texto: string,
  usaBoleiro: boolean,
  incluirChamadaApp = true,
  appUrl: string = obterUrlAppConfigurada(),
): string {
  const limpo = texto.trim();
  const urlLimpa = String(appUrl || "").trim().replace(/\/+$/, "");
  const partes = [limpo];

  if (incluirChamadaApp) {
    const rodape = usaBoleiro
      ? RODAPES_APP_BOLEIRO[
          Math.floor(Math.random() * RODAPES_APP_BOLEIRO.length)
        ]
      : "📲 Confira os detalhes no app *Peneira-FC*.";
    partes.push(rodape);
  }

  if (urlLimpa && !limpo.includes(urlLimpa)) {
    partes.push(`🔗 ${urlLimpa}`);
  }

  return partes.join("\n\n");
}

export function montarTextoWhatsappComLink(
  texto: string,
  _urlDestino?: string | null,
): string {
  void _urlDestino;
  const limpo = texto.trim();
  if (!limpo) return "";
  if (limpo.includes("Peneira-FC") || limpo.includes("Peneira FC")) {
    return limpo;
  }
  return `${limpo}\n\n📲 Confira os detalhes no app *Peneira-FC*.`;
}

export function gerarLinkWhatsapp(
  texto: string,
  urlDestino?: string | null,
): string {
  const textoFinal = montarTextoWhatsappComLink(texto, urlDestino);
  return `https://wa.me/?text=${encodeURIComponent(textoFinal)}`;
}

let vapidConfigurado = false;

function configurarVapid(): boolean {
  if (vapidConfigurado) return true;
  try {
    const env = getEnv();
    if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return false;
    setVapidDetails(
      env.APP_URL,
      env.VAPID_PUBLIC_KEY,
      env.VAPID_PRIVATE_KEY,
    );
    vapidConfigurado = true;
    return true;
  } catch {
    return false;
  }
}

export interface DisparoAviso {
  grupoId: string;
  tipo: string;
  texto: string;
  tituloPush?: string;
  urlPush?: string;
  /** Se omitido, envia push para todos os membros ativos do grupo. */
  destinatariosUsuarioIds?: string[];
  /** Se true, grava no mural do grupo (padrão true). */
  gravarMural?: boolean;
  /** Se true, dispara no grupo do WhatsApp caso o bot esteja ativo (padrão: acompanha gravarMural). */
  enviarWhatsappGrupo?: boolean;
  /** Variáveis para renderizar a frase personalizada do bot de WhatsApp ({jogador}, {times}, etc.). */
  variaveisTemplate?: Record<string, string | undefined>;
}

const EVENTOS_WHATSAPP_CONFIGURAVEIS = new Set<
  keyof WhatsappEventosAtivosConfig
>([
  "aquecimento_vespera",
  "pre_abertura_hoje",
  "lista_aberta",
  "lembrete_vagas",
  "lista_completa_dia_jogo",
  "lembrete_pagamento",
  "suplente_promovido",
  "times_confirmados",
  "sorteio_desatualizado",
  "partidas_resumo",
]);

const EVENTOS_PLANO_SEMANAL = new Set<EventoPlanoSemanal>([
  "aquecimento_vespera",
  "pre_abertura_hoje",
  "lista_completa_dia_jogo",
  "partidas_resumo",
]);

/**
 * Grava o aviso no mural do grupo, dispara no grupo do WhatsApp (se o bot Baileys
 * estiver configurado e ativo para o grupo) e dispara Web Push (VAPID) se configurado.
 * Erros de envio nunca derrubam a operação principal.
 */
export async function criarAvisoENotificar(params: DisparoAviso): Promise<void> {
  const db = getDb();

  const { data: grupo } = await db
    .from("grupos")
    .select("nome, config")
    .eq("id", params.grupoId)
    .maybeSingle();

  const cfg = extrairConfigGrupo(grupo?.config);
  const plano = cfg.plano ?? "pro";
  const tom = tomDoPlano(plano);
  const usaBoleiro = planoUsaMensagensBoleiras(plano);
  const tipoEvento = params.tipo as keyof WhatsappEventosAtivosConfig;
  const ehEventoConfiguravel = EVENTOS_WHATSAPP_CONFIGURAVEIS.has(tipoEvento);

  const varsBase: Record<string, string | undefined> = {
    grupo: grupo?.nome ?? "",
    ...params.variaveisTemplate,
  };

  if (
    params.tipo === "suplente_promovido" &&
    (params.variaveisTemplate?.pagamento_local !== undefined ||
      params.variaveisTemplate?.pagamento_confirmado !== undefined)
  ) {
    const ehLocal = params.variaveisTemplate.pagamento_local === "1";
    const jaConfirmado = params.variaveisTemplate.pagamento_confirmado === "1";
    if (ehLocal) {
      varsBase.status_pagamento = STATUS_PAGAMENTO_PROMOCAO[tom].local;
    } else if (jaConfirmado) {
      varsBase.status_pagamento =
        params.variaveisTemplate.status_pagamento ||
        "Presença já confirmada.";
    } else {
      varsBase.status_pagamento = STATUS_PAGAMENTO_PROMOCAO[tom].app;
    }
  }

  let textoResolvido = params.texto;

  const resolverComoTemplate =
    ehEventoConfiguravel &&
    (params.tipo !== "partidas_resumo" || Boolean(params.variaveisTemplate));

  if (resolverComoTemplate) {
    const chaveMsg = tipoEvento as keyof WhatsappMensagensConfig;
    const msgPadrao = WHATSAPP_MENSAGENS_PADRAO[chaveMsg];
    const variantesCustom = cfg.whatsapp_mensagens_variantes?.[chaveMsg];

    if (usaBoleiro) {
      // Pro: sorteia das variações customizadas (ou boleiras padrão) sem repetir
      const { data: ultimoAviso } = await db
        .from("avisos")
        .select("texto")
        .eq("grupo_id", params.grupoId)
        .eq("tipo", params.tipo)
        .order("criado_em", { ascending: false })
        .limit(1)
        .maybeSingle();

      const variantesBase =
        planoPermiteEditarMensagensBot(plano) &&
        variantesCustom &&
        variantesCustom.length > 0
          ? variantesCustom
          : BOT_MENSAGENS_BOLEIRAS[tipoEvento as EventoBotWhatsapp];

      const variantesRenderizadas = variantesBase.map((v) =>
        renderizarMensagemWhatsapp(v, varsBase),
      );
      textoResolvido = sortearVarianteSemRepetir(
        variantesRenderizadas,
        ultimoAviso?.texto,
      );
    } else {
      // Free / Basic: frase padrão do sistema
      textoResolvido = renderizarMensagemWhatsapp(msgPadrao, varsBase);
    }
  } else if (
    EVENTOS_PLANO_SEMANAL.has(params.tipo as EventoPlanoSemanal) &&
    params.variaveisTemplate
  ) {
    const eventoSemanal = params.tipo as EventoPlanoSemanal;
    const variantesSemanal = MENSAGENS_PLANO_SEMANAL[eventoSemanal][tom];

    if (usaBoleiro && variantesSemanal.length > 1) {
      const { data: ultimoAviso } = await db
        .from("avisos")
        .select("texto")
        .eq("grupo_id", params.grupoId)
        .eq("tipo", params.tipo)
        .order("criado_em", { ascending: false })
        .limit(1)
        .maybeSingle();

      const renderizadas = variantesSemanal.map((v) =>
        renderizarMensagemWhatsapp(v, varsBase),
      );
      textoResolvido = sortearVarianteSemRepetir(
        renderizadas,
        ultimoAviso?.texto,
      );
    } else {
      textoResolvido = renderizarMensagemWhatsapp(variantesSemanal[0], varsBase);
    }
  }

  if (params.gravarMural !== false) {
    await db.from("avisos").insert({
      grupo_id: params.grupoId,
      tipo: params.tipo,
      texto: textoResolvido,
    });
  }

  const deveEnviarWhatsapp =
    params.enviarWhatsappGrupo ?? params.gravarMural !== false;

  if (
    deveEnviarWhatsapp &&
    planoPermiteBotWhatsapp(plano) &&
    botWhatsappEstaConfigurado()
  ) {
    try {
      const eventoHabilitado = ehEventoConfiguravel
        ? (cfg.whatsapp_eventos?.[tipoEvento] ?? true)
        : true;

      if (cfg.whatsapp_bot_ativo && cfg.whatsapp_grupo_jid && eventoHabilitado) {
        const textoGrupo = montarTextoWhatsappAvisoApp(
          textoResolvido,
          usaBoleiro,
          params.tipo !== "teste",
        );

        const grupoJid = cfg.whatsapp_grupo_jid;
        const resultadoEnvio = await executarEnvioWhatsappComRetry({
          enviar: () =>
            enviarMensagemGrupoBotWhatsapp({
              instancia: params.grupoId,
              grupoJid,
              texto: textoGrupo,
            }),
          reconectar: () => reconectarBotWhatsapp(params.grupoId),
        });

        if (!resultadoEnvio.ok) {
          const erroMsg =
            resultadoEnvio.erro ?? "Falha desconhecida no envio WhatsApp.";
          console.error("Falha ao disparar aviso no grupo do WhatsApp:", {
            grupoId: params.grupoId,
            tipo: params.tipo,
            tentativas: resultadoEnvio.tentativas,
            erro: erroMsg,
          });
          await Promise.allSettled([
            registrarLog({
              grupoId: params.grupoId,
              acao: "WHATSAPP_AVISO_FALHA",
              entidade: "avisos",
              depois: {
                tipo: params.tipo,
                erro: erroMsg,
                tentativas: resultadoEnvio.tentativas,
              },
            }),
            registrarErroSistema({
              origem: "api_500",
              nivel: "erro",
              codigo: "WHATSAPP_ENVIO_FALHA",
              mensagem: `Falha ao enviar aviso "${params.tipo}" no WhatsApp: ${erroMsg}`,
              detalheTecnico: JSON.stringify({
                grupoId: params.grupoId,
                tipo: params.tipo,
                tentativas: resultadoEnvio.tentativas,
                erro: erroMsg,
              }),
              rota: "/api/cron/tick",
              ultimoGrupoId: params.grupoId,
            }),
          ]);
        }
      }
    } catch (err) {
      const erroTexto = err instanceof Error ? err.message : String(err);
      console.error("Falha ao disparar aviso no grupo do WhatsApp:", err);
      await registrarErroSistema({
        origem: "api_500",
        nivel: "erro",
        codigo: "WHATSAPP_ENVIO_EXCECAO",
        mensagem: `Exceção ao enviar aviso "${params.tipo}" no WhatsApp: ${erroTexto}`,
        detalheTecnico: JSON.stringify({
          grupoId: params.grupoId,
          tipo: params.tipo,
          erro: erroTexto,
        }),
        rota: "/api/cron/tick",
        ultimoGrupoId: params.grupoId,
      });
    }
  }

  if (!configurarVapid()) return;

  let tituloPushFinal = params.tituloPush || "Peneira FC";
  let corpoPushFinal = textoResolvido;

  if (usaBoleiro && params.tipo in PUSH_MENSAGENS_BOLEIRAS) {
    const tplPush =
      PUSH_MENSAGENS_BOLEIRAS[
        params.tipo as keyof typeof PUSH_MENSAGENS_BOLEIRAS
      ];
    tituloPushFinal = renderizarMensagemWhatsapp(tplPush.titulo, varsBase);
    corpoPushFinal = renderizarMensagemWhatsapp(tplPush.corpo, varsBase);
  }

  tituloPushFinal = formatarTituloPushComGrupo(tituloPushFinal, grupo?.nome);

  try {
    let usuarioIds = params.destinatariosUsuarioIds;
    if (!usuarioIds) {
      const { data: membros } = await db
        .from("membros")
        .select("usuario_id")
        .eq("grupo_id", params.grupoId)
        .eq("status", "ativo");
      usuarioIds = (membros ?? []).map((m) => m.usuario_id);
    }

    if (usuarioIds.length === 0) return;

    const { data: subs } = await db
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .in("usuario_id", usuarioIds);

    if (!subs || subs.length === 0) return;

    const payload = JSON.stringify({
      title: tituloPushFinal,
      body: corpoPushFinal.slice(0, 180),
      url: params.urlPush || `/inicio?grupoId=${params.grupoId}`,
    });

    const expiradas: string[] = [];

    await Promise.allSettled(
      subs.map(async (sub) => {
        try {
          await sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload,
          );
        } catch (err: unknown) {
          const statusCode =
            typeof err === "object" && err !== null && "statusCode" in err
              ? Number((err as { statusCode?: number }).statusCode)
              : 0;
          if (statusCode === 404 || statusCode === 410) {
            expiradas.push(sub.id);
          }
        }
      }),
    );

    if (expiradas.length > 0) {
      await db.from("push_subscriptions").delete().in("id", expiradas);
    }
  } catch (err) {
    console.error("Falha ao enviar Web Push:", err);
  }
}

export async function obterAdmsDoGrupo(grupoId: string): Promise<string[]> {
  const { data } = await getDb()
    .from("membros")
    .select("usuario_id")
    .eq("grupo_id", grupoId)
    .eq("status", "ativo")
    .eq("papel_adm", true);
  return (data ?? []).map((m) => m.usuario_id);
}

export async function obterFiscaisEAdmsDoGrupo(
  grupoId: string,
): Promise<string[]> {
  const { data } = await getDb()
    .from("membros")
    .select("usuario_id")
    .eq("grupo_id", grupoId)
    .eq("status", "ativo")
    .or("papel_adm.eq.true,papel_fiscal.eq.true");
  return (data ?? []).map((m) => m.usuario_id);
}

/**
 * Envia alerta Web Push direto aos Superadmins ativos (usado pelo Radar de Erros).
 */
export async function notificarSuperadminsPush(params: {
  title: string;
  body: string;
  url?: string;
}): Promise<void> {
  if (!configurarVapid()) return;

  try {
    const db = getDb();
    const { data: superadmins } = await db
      .from("usuarios")
      .select("id")
      .eq("is_superadmin", true)
      .eq("status", "ativo");

    const ids = (superadmins ?? []).map((u) => u.id as string);
    if (ids.length === 0) return;

    const { data: subs } = await db
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .in("usuario_id", ids);

    if (!subs || subs.length === 0) return;

    const payload = JSON.stringify({
      title: params.title,
      body: params.body,
      url: params.url || "/superadmin",
    });

    const expiradas: string[] = [];
    await Promise.allSettled(
      subs.map(async (sub) => {
        try {
          await sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload,
          );
        } catch (err: unknown) {
          const statusCode =
            typeof err === "object" && err !== null && "statusCode" in err
              ? Number((err as { statusCode?: number }).statusCode)
              : 0;
          if (statusCode === 404 || statusCode === 410) {
            expiradas.push(sub.id);
          }
        }
      }),
    );

    if (expiradas.length > 0) {
      await db.from("push_subscriptions").delete().in("id", expiradas);
    }
  } catch (err) {
    console.error("Falha ao enviar alerta push para Superadmin:", err);
  }
}

/**
 * Envia 1 notificação Web Push curta para todos os usuários ativos
 * com inscrição registrada quando um comunicado de novidade é publicado.
 */
export async function notificarComunicadoNovidadePush(params: {
  titulo: string;
  mensagem: string;
  url?: string;
}): Promise<void> {
  if (!configurarVapid()) return;

  try {
    const db = getDb();
    const { data: usuariosAtivos } = await db
      .from("usuarios")
      .select("id")
      .eq("status", "ativo");

    const ids = (usuariosAtivos ?? []).map((u) => u.id as string);
    if (ids.length === 0) return;

    const { data: subs } = await db
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .in("usuario_id", ids);

    if (!subs || subs.length === 0) return;

    const payload = JSON.stringify({
      title: params.titulo.trim().slice(0, 70) || "✨ Novidade no Peneira FC",
      body:
        params.mensagem.trim().slice(0, 140) ||
        "Toque para ver as novidades no app.",
      url: params.url || "/inicio",
    });

    const expiradas: string[] = [];
    await Promise.allSettled(
      subs.map(async (sub) => {
        try {
          await sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload,
          );
        } catch (err: unknown) {
          const statusCode =
            typeof err === "object" && err !== null && "statusCode" in err
              ? Number((err as { statusCode?: number }).statusCode)
              : 0;
          if (statusCode === 404 || statusCode === 410) {
            expiradas.push(sub.id);
          }
        }
      }),
    );

    if (expiradas.length > 0) {
      await db.from("push_subscriptions").delete().in("id", expiradas);
    }
  } catch (err) {
    console.error("Falha ao enviar push de novidade para usuários:", err);
  }
}
