import { encerrarSessao } from "@/src/server/auth/sessao";
import { jsonOk } from "@/src/server/guards";

export async function POST() {
  await encerrarSessao();
  return jsonOk({ ok: true });
}
