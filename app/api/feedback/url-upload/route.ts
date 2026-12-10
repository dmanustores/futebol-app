import { randomUUID } from "node:crypto";
import {
  LIMITE_ENVIOS_POR_HORA,
  solicitarUploadPrintFeedbackSchema,
} from "@/src/schemas/feedback";
import { getDb } from "@/src/server/db";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";
import { criarUrlUploadComprovante } from "@/src/server/storage";

const EXTENSOES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
};

/**
 * POST /api/feedback/url-upload
 * Devolve URL assinada para envio direto de print opcional ao bucket privado.
 */
export async function POST(request: Request) {
  const auth = await exigirSessao();
  if (!auth.ok) return auth.resposta;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("Corpo da requisição inválido.", 400, "json_invalido");
  }

  const parsed = solicitarUploadPrintFeedbackSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "Arquivo inválido.",
      400,
      "dados_invalidos",
    );
  }

  const isSuperadmin =
    auth.dados.is_superadmin || auth.dados.is_superadmin_real;

  if (!isSuperadmin) {
    const umaHoraAtras = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count, error: countError } = await getDb()
      .from("feedbacks")
      .select("id", { count: "exact", head: true })
      .eq("usuario_id", auth.dados.id)
      .gte("criado_em", umaHoraAtras);

    if (countError) {
      return jsonErro(
        "Não foi possível verificar o limite de envios.",
        500,
        "falha_banco",
      );
    }

    if ((count ?? 0) >= LIMITE_ENVIOS_POR_HORA) {
      return jsonErro(
        `Você já enviou ${LIMITE_ENVIOS_POR_HORA} relatos na última hora. Aguarde um pouco para enviar outro.`,
        429,
        "muitos_envios",
      );
    }
  }

  const ext = EXTENSOES[parsed.data.contentType] ?? "jpg";
  const path = `feedbacks/${auth.dados.id}/${randomUUID()}.${ext}`;

  try {
    const upload = await criarUrlUploadComprovante(path);
    return jsonOk({ ok: true, ...upload });
  } catch {
    return jsonErro(
      "Não foi possível preparar o envio da imagem.",
      500,
      "falha_storage",
    );
  }
}
