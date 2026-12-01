import { connection } from "next/server";
import { getDb } from "@/src/server/db";
import { jsonErro, jsonOk } from "@/src/server/guards";

export async function GET(
  _request: Request,
  context: { params: Promise<{ codigoConvite: string }> },
) {
  await connection();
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
