import { connection } from "next/server";
import { z } from "zod";
import { ehEndpointWebPushSeguro } from "@/src/lib/push-url";
import { getDb } from "@/src/server/db";
import { getEnv } from "@/src/server/env";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";

const inscreverPushSchema = z.object({
  endpoint: z
    .url("Endpoint inválido.")
    .refine(ehEndpointWebPushSeguro, "Endpoint Web Push não permitido."),
  keys: z.object({
    p256dh: z.string().min(10),
    auth: z.string().min(6),
  }),
});

const removerPushSchema = z.object({
  endpoint: z.url("Endpoint inválido."),
});

export async function GET(request: Request) {
  await connection();
  const auth = await exigirSessao();
  if (!auth.ok) return auth.resposta;

  let publicKey: string | null = null;
  try {
    const env = getEnv();
    if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
      publicKey = env.VAPID_PUBLIC_KEY;
    }
  } catch {
    publicKey = null;
  }

  const { searchParams } = new URL(request.url);
  const endpoint = searchParams.get("endpoint")?.trim() || null;

  let query = getDb()
    .from("push_subscriptions")
    .select("id", { count: "exact", head: true })
    .eq("usuario_id", auth.dados.id);

  if (endpoint) {
    query = query.eq("endpoint", endpoint);
  }

  const { count } = await query;

  return jsonOk({
    configurado: Boolean(publicKey),
    publicKey,
    inscrito: (count ?? 0) > 0,
  });
}

export async function POST(request: Request) {
  const auth = await exigirSessao();
  if (!auth.ok) return auth.resposta;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = inscreverPushSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro("dados_invalidos", 400, "validacao");
  }

  const { endpoint, keys } = parsed.data;
  const { error } = await getDb()
    .from("push_subscriptions")
    .upsert(
      {
        usuario_id: auth.dados.id,
        endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
      },
      { onConflict: "endpoint" },
    );

  if (error) return jsonErro("falha_banco", 500);
  return jsonOk({ ok: true }, 201);
}

export async function DELETE(request: Request) {
  const auth = await exigirSessao();
  if (!auth.ok) return auth.resposta;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = removerPushSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro("dados_invalidos", 400, "validacao");
  }

  await getDb()
    .from("push_subscriptions")
    .delete()
    .eq("usuario_id", auth.dados.id)
    .eq("endpoint", parsed.data.endpoint);

  return jsonOk({ ok: true });
}
