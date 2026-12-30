import { connection } from "next/server";
import { extrairConfigGrupo } from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import { exigirSuperadmin, jsonErro, jsonOk } from "@/src/server/guards";

export async function GET() {
  await connection();
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  const db = getDb();
  const [gruposRes, membrosRes] = await Promise.all([
    db
      .from("grupos")
      .select(
        "id, nome, codigo_convite, fuso, config, criado_em, bloqueado, bloqueado_motivo",
      )
      .order("criado_em", { ascending: false })
      .limit(200),
    db
      .from("membros")
      .select("grupo_id, status")
      .in("status", ["ativo", "pendente"])
      .limit(5000),
  ]);

  if (gruposRes.error) return jsonErro("falha_banco", 500);
  const grupos = gruposRes.data;
  const membros = membrosRes.data;

  const contagem = new Map<string, { ativos: number; pendentes: number }>();
  for (const m of membros ?? []) {
    const atual = contagem.get(m.grupo_id) ?? { ativos: 0, pendentes: 0 };
    if (m.status === "ativo") atual.ativos += 1;
    if (m.status === "pendente") atual.pendentes += 1;
    contagem.set(m.grupo_id, atual);
  }

  return jsonOk({
    grupos: (grupos ?? []).map((g) => ({
      ...g,
      config: extrairConfigGrupo(g.config),
      ativos: contagem.get(g.id)?.ativos ?? 0,
      pendentes: contagem.get(g.id)?.pendentes ?? 0,
    })),
  });
}
