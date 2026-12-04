import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import {
  extrairConfigGrupo,
  renderizarMensagemWhatsapp,
  type WhatsappEventosAtivosConfig,
  type WhatsappMensagensConfig,
} from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import { getEnv } from "@/src/server/env";
import {
  botWhatsappEstaConfigurado,
  enviarMensagemGrupoBotWhatsapp,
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

export function caminhoDestinoAviso(tipo: string, grupoId?: string): string {
  const qs = grupoId ? `?grupoId=${encodeURIComponent(grupoId)}` : "";
  switch (tipo) {
    case "lista_aberta":
    case "lembrete_vagas":
      return `/lista${qs}`;
    case "times_confirmados":
      return `/times${qs}`;
    case "sorteio_desatualizado":
      return `/gestao/sorteio${qs}`;
    case "cadastro_pendente":
      return `/gestao/pendentes${qs}`;
    case "suplente_promovido":
      return `/minha-inscricao${qs}`;
    case "partidas_resumo":
      return `/partidas${qs}`;
    default:
      return "/inicio";
  }
}

export function montarTextoWhatsappComLink(
  texto: string,
  urlDestino?: string | null,
): string {
  const limpo = texto.trim();
  const url = urlDestino?.trim();
  if (!url || limpo.includes(url)) return limpo;
  return `${limpo}\n\n🔗 ${url}`;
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
  "lista_aberta",
  "lembrete_vagas",
  "suplente_promovido",
  "times_confirmados",
  "sorteio_desatualizado",
]);

/**
 * Grava o aviso no mural do grupo, dispara no grupo do WhatsApp (se o bot Baileys
 * estiver configurado e ativo para o grupo) e dispara Web Push (VAPID) se configurado.
 * Erros de envio nunca derrubam a operação principal.
 */
export async function criarAvisoENotificar(params: DisparoAviso): Promise<void> {
  const db = getDb();

  if (params.gravarMural !== false) {
    await db.from("avisos").insert({
      grupo_id: params.grupoId,
      tipo: params.tipo,
      texto: params.texto,
    });
  }

  const deveEnviarWhatsapp =
    params.enviarWhatsappGrupo ?? params.gravarMural !== false;

  if (deveEnviarWhatsapp && botWhatsappEstaConfigurado()) {
    try {
      const { data: grupo } = await db
        .from("grupos")
        .select("nome, config")
        .eq("id", params.grupoId)
        .maybeSingle();

      const cfg = extrairConfigGrupo(grupo?.config);
      const tipoEvento = params.tipo as keyof WhatsappEventosAtivosConfig;
      const eventoHabilitado = EVENTOS_WHATSAPP_CONFIGURAVEIS.has(tipoEvento)
        ? (cfg.whatsapp_eventos?.[tipoEvento] ?? true)
        : true;

      if (cfg.whatsapp_bot_ativo && cfg.whatsapp_grupo_jid && eventoHabilitado) {
        const templateCustom = EVENTOS_WHATSAPP_CONFIGURAVEIS.has(tipoEvento)
          ? cfg.whatsapp_mensagens?.[tipoEvento as keyof WhatsappMensagensConfig]
          : undefined;

        const textoBase = templateCustom
          ? renderizarMensagemWhatsapp(templateCustom, {
              grupo: grupo?.nome ?? "",
              ...params.variaveisTemplate,
            })
          : params.texto;

        const baseUrl = obterBaseUrlRequisicao();
        const caminho = caminhoDestinoAviso(params.tipo, params.grupoId);
        const urlDestino = baseUrl ? `${baseUrl}${caminho}` : undefined;
        const textoGrupo = montarTextoWhatsappComLink(textoBase, urlDestino);

        await enviarMensagemGrupoBotWhatsapp({
          instancia: params.grupoId,
          grupoJid: cfg.whatsapp_grupo_jid,
          texto: textoGrupo,
        });
      }
    } catch (err) {
      console.error("Falha ao disparar aviso no grupo do WhatsApp:", err);
    }
  }

  if (!configurarVapid()) return;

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
      title: params.tituloPush || "Lista de Futebol",
      body: params.texto.slice(0, 180),
      url: params.urlPush || "/inicio",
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
