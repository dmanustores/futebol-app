import { after } from "next/server";
import { z } from "zod";
import {
  extrairIpRequisicao,
  verificarRateLimitMemoria,
} from "@/src/server/auth/ip-rate-limit";
import { getDb } from "@/src/server/db";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

const EVENTOS_PIX_PERMITIDOS = [
  "pix_tela_aberta",
  "pix_arquivo_selecionado",
  "pix_analise_ok",
  "pix_analise_erro",
  "pix_confirmar_clicado",
  "pix_upload_erro",
  "pix_registro_erro",
] as const;

const eventoPixSchema = z.object({
  evento: z.enum(EVENTOS_PIX_PERMITIDOS),
  mensagem: z.string().trim().max(300).optional(),
  detalhes: z
    .record(
      z.string().max(40),
      z.union([z.string().max(160), z.number(), z.boolean(), z.null()]),
    )
    .optional(),
});

/**
 * POST /api/inscricoes/[inscricaoId]/comprovante/evento
 * Registra em `logs` cada etapa do jogador no fluxo de envio de comprovante Pix
 * (abertura da tela, seleção de arquivo, análise, clique em confirmar e eventuais falhas).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ inscricaoId: string }> },
) {
  const auth = await exigirSessao();
  if (!auth.ok) return auth.resposta;

  const { inscricaoId } = await context.params;
  const ip = extrairIpRequisicao(request);
  const rl = verificarRateLimitMemoria({
    chave: `evento-pix:${auth.dados.id}:${inscricaoId}:${ip}`,
    maxRequisicoes: 30,
    janelaMs: 10 * 60 * 1000,
  });
  if (!rl.permitido) {
    return jsonOk({ ok: true, ignorado: true });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = eventoPixSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro("evento_invalido", 400);
  }

  const db = getDb();
  const { data: insc } = await db
    .from("inscricoes")
    .select(
      "id, jogo_id, situacao, eh_convidado, convidado_nome, membro:membros!inscricoes_membro_id_fkey(usuario_id, grupo_id, apelido), convidado_por:membros!inscricoes_convidado_por_membro_id_fkey(usuario_id, grupo_id, apelido)",
    )
    .eq("id", inscricaoId)
    .maybeSingle();

  if (!insc || insc.situacao !== "ativa") {
    return jsonOk({ ok: true, ignorado: true });
  }

  const membroRaw = insc.eh_convidado ? insc.convidado_por : insc.membro;
  const membro = Array.isArray(membroRaw) ? membroRaw[0] : membroRaw;
  if (!membro || membro.usuario_id !== auth.dados.id) {
    return jsonErro("sem_permissao", 403);
  }

  const apelido = insc.eh_convidado
    ? `${insc.convidado_nome ?? "Convidado"} (conv.)`
    : (membro.apelido ?? auth.dados.nome);

  const depois: Record<string, unknown> = {
    jogador: apelido,
    ...(parsed.data.detalhes ?? {}),
    ...(parsed.data.mensagem ? { mensagem: parsed.data.mensagem } : {}),
  };

  after(async () => {
    await registrarLog({
      grupoId: membro.grupo_id,
      usuarioId: auth.dados.id,
      acao: parsed.data.evento,
      entidade: "pagamentos_pix_fluxo",
      entidadeId: inscricaoId,
      depois,
    });
  });

  return jsonOk({ ok: true });
}
