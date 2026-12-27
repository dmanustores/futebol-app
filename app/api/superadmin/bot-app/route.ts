import { connection, type NextRequest } from "next/server";
import { z } from "zod";
import { MENSAGEM_COMANDO_APP_SISTEMA } from "@/src/domain/mensagens-catalogo";
import { getDb } from "@/src/server/db";
import { exigirSuperadmin, jsonErro, jsonOk } from "@/src/server/guards";

const CHAVE_MENSAGEM_APP = "bot_comando_app_mensagem";

const atualizarMensagemAppSchema = z.object({
  mensagem: z
    .string()
    .max(2000, "Mensagem muito longa (máximo 2000 caracteres).")
    .optional(),
  restaurarPadrao: z.boolean().optional().default(false),
});

/**
 * GET /api/superadmin/bot-app
 * Retorna a mensagem atual do comando !app do bot (personalizada ou padrão do sistema).
 */
export async function GET() {
  await connection();
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  const db = getDb();
  const { data, error } = await db
    .from("configuracoes_sistema")
    .select("valor, atualizado_em")
    .eq("chave", CHAVE_MENSAGEM_APP)
    .maybeSingle();

  if (error) {
    return jsonErro("Erro ao carregar configuração do comando !app.", 500);
  }

  const valorPersonalizado =
    typeof data?.valor === "string" && data.valor.trim().length > 0
      ? data.valor
      : null;

  return jsonOk({
    mensagem: valorPersonalizado ?? MENSAGEM_COMANDO_APP_SISTEMA,
    personalizada: Boolean(valorPersonalizado),
    padrao: MENSAGEM_COMANDO_APP_SISTEMA,
    atualizado_em: data?.atualizado_em ?? null,
  });
}

/**
 * PATCH /api/superadmin/bot-app
 * Atualiza ou restaura a mensagem do comando !app do bot (exclusivo Superadmin).
 */
export async function PATCH(req: NextRequest) {
  await connection();
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  const body = await req.json().catch(() => null);
  const parsed = atualizarMensagemAppSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "Dados inválidos.",
      400,
    );
  }

  const db = getDb();
  const textoLimpo = (parsed.data.mensagem ?? "").trim();

  if (
    parsed.data.restaurarPadrao ||
    !textoLimpo ||
    textoLimpo === MENSAGEM_COMANDO_APP_SISTEMA.trim()
  ) {
    const { error } = await db
      .from("configuracoes_sistema")
      .delete()
      .eq("chave", CHAVE_MENSAGEM_APP);

    if (error) {
      return jsonErro("Erro ao restaurar mensagem padrão do !app.", 500);
    }

    return jsonOk({
      mensagem: MENSAGEM_COMANDO_APP_SISTEMA,
      personalizada: false,
      padrao: MENSAGEM_COMANDO_APP_SISTEMA,
      atualizado_em: null,
    });
  }

  const agora = new Date().toISOString();
  const { error } = await db.from("configuracoes_sistema").upsert(
    {
      chave: CHAVE_MENSAGEM_APP,
      valor: textoLimpo,
      atualizado_por: auth.dados.id,
      atualizado_em: agora,
    },
    { onConflict: "chave" },
  );

  if (error) {
    return jsonErro("Erro ao salvar mensagem do comando !app.", 500);
  }

  return jsonOk({
    mensagem: textoLimpo,
    personalizada: true,
    padrao: MENSAGEM_COMANDO_APP_SISTEMA,
    atualizado_em: agora,
  });
}
