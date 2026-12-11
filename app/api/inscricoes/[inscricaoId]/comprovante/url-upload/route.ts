import { randomUUID } from "node:crypto";
import { solicitarUploadComprovanteSchema } from "@/src/schemas/pagamentos";
import { getDb } from "@/src/server/db";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";
import { agendarRegistroFalhaPagamentoPix } from "@/src/server/radar-erros";
import { criarUrlUploadComprovante } from "@/src/server/storage";

const EXTENSOES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "application/pdf": "pdf",
};

/**
 * POST /api/inscricoes/[inscricaoId]/comprovante/url-upload
 * Devolve URL assinada para envio direto ao bucket privado `comprovantes`.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ inscricaoId: string }> },
) {
  const auth = await exigirSessao();
  if (!auth.ok) return auth.resposta;

  const { inscricaoId } = await context.params;
  const rota = `/api/inscricoes/${inscricaoId}/comprovante/url-upload`;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = solicitarUploadComprovanteSchema.safeParse(body);
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message ?? "dados_invalidos";
    agendarRegistroFalhaPagamentoPix({
      etapa: "url-upload",
      statusHttp: 400,
      codigo: "upload_validacao",
      mensagem: msg,
      rota,
      usuarioId: auth.dados.id,
      inscricaoId,
      jogador: auth.dados.nome,
    });
    return jsonErro(msg, 400, "validacao");
  }

  const { data: insc, error } = await getDb()
    .from("inscricoes")
    .select(
      "id, jogo_id, situacao, eh_convidado, forma_pagamento, membro:membros!inscricoes_membro_id_fkey(usuario_id, grupo_id), convidado_por:membros!inscricoes_convidado_por_membro_id_fkey(usuario_id, grupo_id)",
    )
    .eq("id", inscricaoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!insc || insc.situacao !== "ativa") {
    return jsonErro("inscricao_nao_encontrada", 404);
  }

  const membroRaw = insc.eh_convidado ? insc.convidado_por : insc.membro;
  const membro = Array.isArray(membroRaw) ? membroRaw[0] : membroRaw;
  if (!membro || membro.usuario_id !== auth.dados.id) {
    return jsonErro("sem_permissao", 403);
  }

  if (insc.forma_pagamento !== "pix") {
    const msg = "Altere a forma de pagamento para Pix antes de enviar comprovante.";
    agendarRegistroFalhaPagamentoPix({
      etapa: "url-upload",
      statusHttp: 409,
      codigo: "forma_nao_pix",
      mensagem: msg,
      rota,
      usuarioId: auth.dados.id,
      grupoId: membro.grupo_id,
      inscricaoId,
      jogador: auth.dados.nome,
      detalhes: { "Forma atual": insc.forma_pagamento },
    });
    return jsonErro(msg, 409, "forma_nao_pix");
  }

  const ext = EXTENSOES[parsed.data.contentType] ?? "jpg";
  const path = `${membro.grupo_id}/${insc.jogo_id}/${inscricaoId}/${randomUUID()}.${ext}`;

  try {
    const upload = await criarUrlUploadComprovante(path);
    return jsonOk({ ok: true, ...upload });
  } catch {
    return jsonErro(
      "Não foi possível preparar o upload do comprovante.",
      500,
      "falha_storage",
    );
  }
}
