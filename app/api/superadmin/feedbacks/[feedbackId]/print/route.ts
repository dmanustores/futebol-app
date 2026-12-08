import { NextResponse } from "next/server";
import { connection } from "next/server";
import { getDb } from "@/src/server/db";
import { exigirSuperadmin, jsonErro } from "@/src/server/guards";
import { criarUrlVisualizacaoComprovante } from "@/src/server/storage";

/**
 * GET /api/superadmin/feedbacks/[feedbackId]/print
 * Gera uma URL assinada nova no momento do clique e redireciona para o print,
 * evitando expiração (InvalidJWT / exp) quando o painel fica aberto por mais de 5 min.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ feedbackId: string }> },
) {
  await connection();
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  const { feedbackId } = await context.params;
  if (!feedbackId) {
    return jsonErro("Relato inválido.", 400, "id_invalido");
  }

  const db = getDb();
  const { data: row, error } = await db
    .from("feedbacks")
    .select("print_path")
    .eq("id", feedbackId)
    .maybeSingle();

  if (error) {
    return jsonErro("Falha ao buscar print do relato.", 500, "falha_banco");
  }
  const printPath = (row?.print_path as string | null) ?? null;
  if (!printPath) {
    return jsonErro("Print não encontrado para este relato.", 404, "print_nao_encontrado");
  }

  const signedUrl = await criarUrlVisualizacaoComprovante(printPath);
  if (!signedUrl) {
    return jsonErro("Não foi possível gerar o link do print.", 500, "falha_storage");
  }

  return NextResponse.redirect(signedUrl, 307);
}
