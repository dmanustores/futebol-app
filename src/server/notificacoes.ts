import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import { getDb } from "@/src/server/db";
import { getEnv } from "@/src/server/env";

export function gerarLinkWhatsapp(texto: string): string {
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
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
}

/**
 * Grava o aviso no mural do grupo e dispara Web Push (VAPID) se configurado.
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
