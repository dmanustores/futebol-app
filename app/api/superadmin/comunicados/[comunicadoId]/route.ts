import { after } from "next/server";
import { z } from "zod";
import { sugerirTextoPushNovidade } from "@/src/domain/novidades-sugestoes";
import { getDb } from "@/src/server/db";
import { exigirSuperadmin, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import { notificarComunicadoNovidadePush } from "@/src/server/notificacoes";

const atualizarComunicadoSchema = z.object({
  ativo: z.boolean(),
  notificarNovamente: z.boolean().optional().default(false),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ comunicadoId: string }> },
) {
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  const { comunicadoId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = atualizarComunicadoSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro("dados_invalidos", 400, "validacao");
  }

  const db = getDb();
  const { ativo, notificarNovamente } = parsed.data;
  const renotificar = ativo && notificarNovamente;

  const { data: comunicado, error } = await db
    .from("comunicados_sistema")
    .update({ ativo })
    .eq("id", comunicadoId)
    .select("id, titulo, mensagem")
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!comunicado) return jsonErro("comunicado_nao_encontrado", 404);

  if (renotificar) {
    const { error: erroLimpar } = await db
      .from("comunicados_lidos")
      .delete()
      .eq("comunicado_id", comunicadoId);
    if (erroLimpar) return jsonErro("falha_banco", 500);
  }

  after(async () => {
    await registrarLog({
      usuarioId: auth.dados.id,
      acao: ativo
        ? "comunicado_novidade_reativado"
        : "comunicado_novidade_encerrado",
      entidade: "comunicados_sistema",
      entidadeId: comunicadoId,
      depois: renotificar ? { ativo, notificarNovamente: true } : { ativo },
    });

    if (renotificar) {
      const push = sugerirTextoPushNovidade([
        { titulo: comunicado.titulo, mensagem: comunicado.mensagem },
      ]);
      await notificarComunicadoNovidadePush({
        titulo: push.titulo || `✨ ${comunicado.titulo}`,
        mensagem: push.mensagem || comunicado.mensagem,
        url: "/inicio",
      });
    }
  });

  return jsonOk({ ok: true, ativo, renotificado: renotificar });
}
