import { connection } from "next/server";
import { getDb } from "@/src/server/db";

export async function GET() {
  // Garante execução em tempo de requisição (sem prerender/cache).
  await connection();

  try {
    const { error } = await getDb()
      .from("grupos")
      .select("id", { head: true, count: "exact" })
      .limit(1);

    if (error) {
      return Response.json(
        { erro: "falha_banco", codigo: error.code || "500" },
        { status: 500, headers: { "Cache-Control": "no-store" } },
      );
    }

    return Response.json(
      { ok: true, banco: "conectado" },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json(
      { erro: "falha_configuracao", codigo: "500" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
