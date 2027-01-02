import { createHash, timingSafeEqual } from "node:crypto";
import { connection } from "next/server";
import { getEnv } from "@/src/server/env";
import { executarTickTodosGrupos } from "@/src/server/tick";
import { pingarHealthBotWhatsapp } from "@/src/server/whatsapp-bot";

const semCache = { "Cache-Control": "no-store" };

function naoAutorizado() {
  return Response.json(
    { erro: "nao_autorizado", codigo: "401" },
    { status: 401, headers: semCache },
  );
}

/** Compara strings em tempo constante (hash SHA-256 iguala os tamanhos). */
function tokensIguais(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export async function GET(request: Request) {
  await connection();

  const auth = request.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return naoAutorizado();
  const token = auth.slice("Bearer ".length);

  let segredo: string;
  try {
    segredo = getEnv().CRON_SECRET;
  } catch {
    return Response.json(
      { erro: "falha_configuracao", codigo: "500" },
      { status: 500, headers: semCache },
    );
  }

  if (!token || !tokensIguais(token, segredo)) return naoAutorizado();

  const agora = new Date();
  try {
    await pingarHealthBotWhatsapp();
    const resultados = await executarTickTodosGrupos(agora);
    return Response.json(
      {
        ok: true,
        agora: agora.toISOString(),
        gruposProcessados: resultados.length,
        abertosAgora: resultados.filter((r) => r.abriuAgora).length,
      },
      { headers: semCache },
    );
  } catch {
    return Response.json(
      { erro: "falha_tick", codigo: "500" },
      { status: 500, headers: semCache },
    );
  }
}
