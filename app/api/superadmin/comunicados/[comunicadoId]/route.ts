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
  agendadoPara: z
    .string()
    .datetime({ offset: true, message: "Data e hora de agendamento inválidas." })
    .optional()
    .nullable(),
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
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const db = getDb();
  const { ativo, notificarNovamente, agendadoPara } = parsed.data;
  const dataAgendada = agendadoPara ? new Date(agendadoPara) : null;
  const agendarParaFuturo = Boolean(
    ativo &&
      dataAgendada &&
      !Number.isNaN(dataAgendada.getTime()) &&
      dataAgendada.getTime() > Date.now() + 15_000,
  );
  const agendadoIso = agendarParaFuturo ? dataAgendada!.toISOString() : null;
  const renotificarImediato = ativo && !agendarParaFuturo && notificarNovamente;

  const { data: atual, error: erroBusca } = await db
    .from("comunicados_sistema")
    .select("id, titulo, mensagem")
    .eq("id", comunicadoId)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!atual) return jsonErro("comunicado_nao_encontrado", 404);

  const pushAgendado =
    agendarParaFuturo && notificarNovamente
      ? sugerirTextoPushNovidade([
          { titulo: atual.titulo, mensagem: atual.mensagem },
        ])
      : null;

  const { error } = await db
    .from("comunicados_sistema")
    .update(
      agendarParaFuturo
        ? {
            ativo: false,
            agendado_para: agendadoIso,
            push_pendente: notificarNovamente,
            push_titulo: pushAgendado?.titulo ?? null,
            push_mensagem: pushAgendado?.mensagem ?? null,
            renotificar_ao_ativar: notificarNovamente,
            push_enviado_em: null,
          }
        : {
            ativo,
            agendado_para: null,
            push_pendente: false,
            push_titulo: null,
            push_mensagem: null,
            renotificar_ao_ativar: false,
          },
    )
    .eq("id", comunicadoId);

  if (error) return jsonErro("falha_banco", 500);

  if (renotificarImediato) {
    const { error: erroLimpar } = await db
      .from("comunicados_lidos")
      .delete()
      .eq("comunicado_id", comunicadoId);
    if (erroLimpar) return jsonErro("falha_banco", 500);
  }

  after(async () => {
    await registrarLog({
      usuarioId: auth.dados.id,
      acao: agendarParaFuturo
        ? "comunicado_novidade_reativacao_agendada"
        : ativo
          ? "comunicado_novidade_reativado"
          : "comunicado_novidade_encerrado",
      entidade: "comunicados_sistema",
      entidadeId: comunicadoId,
      depois: agendarParaFuturo
        ? { agendadoPara: agendadoIso, notificarNovamente }
        : renotificarImediato
          ? { ativo, notificarNovamente: true }
          : { ativo },
    });

    if (renotificarImediato) {
      const push = sugerirTextoPushNovidade([
        { titulo: atual.titulo, mensagem: atual.mensagem },
      ]);
      await notificarComunicadoNovidadePush({
        titulo: push.titulo || `✨ ${atual.titulo}`,
        mensagem: push.mensagem || atual.mensagem,
        url: "/inicio",
      });
    }
  });

  return jsonOk({
    ok: true,
    ativo: agendarParaFuturo ? false : ativo,
    agendadoPara: agendadoIso,
    renotificado: renotificarImediato,
  });
}
