import { connection } from "next/server";
import { z } from "zod";
import { processarComunicadosAgendados } from "@/src/server/comunicados-agendados";
import { getDb } from "@/src/server/db";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";

const JANELA_NOVIDADES_DIAS = 30;
const LIMITE_NOVIDADES_MODAL = 10;

const marcarLidoSchema = z
  .object({
    comunicadoId: z.string().uuid("Comunicado inválido.").optional(),
    comunicadoIds: z
      .array(z.string().uuid("Comunicado inválido."))
      .min(1)
      .max(20)
      .optional(),
  })
  .refine((d) => Boolean(d.comunicadoId || (d.comunicadoIds && d.comunicadoIds.length > 0)), {
    message: "Informe ao menos um comunicado.",
  });

/**
 * GET /api/me/comunicado-pendente
 * Retorna os comunicados ativos dos últimos 30 dias que o usuário ainda não marcou como lidos.
 */
export async function GET() {
  await connection();
  const auth = await exigirSessao();
  if (!auth.ok) return auth.resposta;

  await processarComunicadosAgendados().catch(() => 0);

  const db = getDb();
  const limiteData = new Date(
    Date.now() - JANELA_NOVIDADES_DIAS * 24 * 60 * 60 * 1000,
  ).toISOString();

  const { data: ativos, error } = await db
    .from("comunicados_sistema")
    .select("id, titulo, mensagem, versao, criado_em")
    .eq("ativo", true)
    .gte("criado_em", limiteData)
    .order("criado_em", { ascending: false })
    .limit(LIMITE_NOVIDADES_MODAL);

  if (error || !ativos || ativos.length === 0) {
    return jsonOk({ comunicados: [], ativos: [], comunicado: null });
  }

  const ids = ativos.map((c) => c.id);
  const { data: lidos } = await db
    .from("comunicados_lidos")
    .select("comunicado_id")
    .eq("usuario_id", auth.dados.id)
    .in("comunicado_id", ids);

  const lidosSet = new Set((lidos ?? []).map((l) => l.comunicado_id));
  const naoLidos = ativos.filter((c) => !lidosSet.has(c.id));

  return jsonOk({
    comunicados: naoLidos,
    ativos,
    comunicado: naoLidos[0] ?? null,
  });
}

/**
 * POST /api/me/comunicado-pendente
 * Marca um ou mais comunicados como lidos pelo usuário atual (não aparecem novamente).
 */
export async function POST(request: Request) {
  const auth = await exigirSessao();
  if (!auth.ok) return auth.resposta;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = marcarLidoSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro("dados_invalidos", 400, "validacao");
  }

  const ids = Array.from(
    new Set([
      ...(parsed.data.comunicadoId ? [parsed.data.comunicadoId] : []),
      ...(parsed.data.comunicadoIds ?? []),
    ]),
  );

  const agoraIso = new Date().toISOString();
  const registros = ids.map((id) => ({
    comunicado_id: id,
    usuario_id: auth.dados.id,
    lido_em: agoraIso,
  }));

  const { error } = await getDb()
    .from("comunicados_lidos")
    .upsert(registros, { onConflict: "comunicado_id,usuario_id" });

  if (error) return jsonErro("falha_banco", 500);
  return jsonOk({ ok: true });
}
