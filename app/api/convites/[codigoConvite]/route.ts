import { connection } from "next/server";
import { getDb } from "@/src/server/db";
import {
  extrairIpRequisicao,
  verificarRateLimitMemoria,
} from "@/src/server/auth/ip-rate-limit";
import { jsonErro, jsonOk } from "@/src/server/guards";

export async function GET(
  request: Request,
  context: { params: Promise<{ codigoConvite: string }> },
) {
  await connection();

  const ip = extrairIpRequisicao(request);
  const rl = verificarRateLimitMemoria({
    chave: `convite:${ip}`,
    maxRequisicoes: 30,
    janelaMs: 5 * 60 * 1000,
  });
  if (!rl.permitido) {
    return jsonErro(
      "Muitas consultas de convite. Aguarde alguns minutos.",
      429,
      "muitas_tentativas",
    );
  }

  const { codigoConvite } = await context.params;

  const { data: grupo, error } = await getDb()
    .from("grupos")
    .select("id, nome")
    .eq("codigo_convite", codigoConvite)
    .maybeSingle();

  if (error) {
    return jsonErro("falha_banco", 500);
  }
  if (!grupo) {
    return jsonErro("convite_invalido", 404);
  }

  return jsonOk({ grupo });
}
