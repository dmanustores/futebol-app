import { connection } from "next/server";
import { getDb } from "@/src/server/db";
import { exigirSuperadmin, jsonErro, jsonOk } from "@/src/server/guards";

export async function GET(request: Request) {
  await connection();
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim();

  const db = getDb();
  let query = db
    .from("usuarios")
    .select(
      "id, nome, telefone, email, status, is_superadmin, senha_temporaria, criado_em, membros(id, grupo_id, apelido, status, papel_adm, papel_fiscal, grupos(nome))",
    )
    .order("criado_em", { ascending: false })
    .limit(100);

  if (q) {
    const limpo = q.replace(/[%_,]/g, "");
    query = query.or(`nome.ilike.%${limpo}%,telefone.ilike.%${limpo}%`);
  }

  const { data, error } = await query;
  if (error) return jsonErro("falha_banco", 500);

  return jsonOk({ usuarios: data ?? [] });
}
