import "server-only";
import { sugerirTextoPushNovidade } from "@/src/domain/novidades-sugestoes";
import { getDb } from "@/src/server/db";
import { registrarLog } from "@/src/server/logs";
import { notificarComunicadoNovidadePush } from "@/src/server/notificacoes";

/**
 * Ativa comunicados agendados cujo horário já venceu, limpando leituras anteriores
 * quando for reativação com renotificação e disparando o Web Push curto pendente.
 */
export async function processarComunicadosAgendados(
  agora = new Date(),
): Promise<number> {
  const db = getDb();
  const agoraIso = agora.toISOString();

  const { data: vencidos, error } = await db
    .from("comunicados_sistema")
    .select(
      "id, titulo, mensagem, versao, push_pendente, push_titulo, push_mensagem, renotificar_ao_ativar, criado_por",
    )
    .eq("ativo", false)
    .not("agendado_para", "is", null)
    .lte("agendado_para", agoraIso)
    .order("agendado_para", { ascending: true })
    .limit(10);

  if (error || !vencidos || vencidos.length === 0) {
    return 0;
  }

  let ativados = 0;

  for (const item of vencidos) {
    const { data: atualizado } = await db
      .from("comunicados_sistema")
      .update({
        ativo: true,
        agendado_para: null,
        criado_em: agoraIso,
        push_pendente: false,
        renotificar_ao_ativar: false,
        ...(item.push_pendente ? { push_enviado_em: agoraIso } : {}),
      })
      .eq("id", item.id)
      .eq("ativo", false)
      .not("agendado_para", "is", null)
      .select("id")
      .maybeSingle();

    if (!atualizado) continue;
    ativados += 1;

    if (item.renotificar_ao_ativar) {
      await db
        .from("comunicados_lidos")
        .delete()
        .eq("comunicado_id", item.id);
    }

    if (item.push_pendente) {
      const sugestaoPush = sugerirTextoPushNovidade([
        { titulo: item.titulo, mensagem: item.mensagem },
      ]);
      await notificarComunicadoNovidadePush({
        titulo:
          item.push_titulo || sugestaoPush.titulo || `✨ ${item.titulo}`,
        mensagem:
          item.push_mensagem || sugestaoPush.mensagem || item.mensagem,
        url: "/inicio",
      });
    }

    await registrarLog({
      usuarioId: item.criado_por ?? null,
      acao: "comunicado_novidade_disparado_agendamento",
      entidade: "comunicados_sistema",
      entidadeId: item.id,
      depois: {
        titulo: item.titulo,
        versao: item.versao,
        pushEnviado: Boolean(item.push_pendente),
      },
    });
  }

  return ativados;
}
