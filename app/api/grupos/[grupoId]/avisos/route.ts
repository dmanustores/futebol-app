import { connection } from "next/server";
import { getDb } from "@/src/server/db";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";
import { gerarLinkWhatsapp } from "@/src/server/notificacoes";

export async function GET(
  _request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;

  const auth = await exigirPermissaoGrupo(grupoId, "membro");
  if (!auth.ok) return auth.resposta;

  const { data, error } = await getDb()
    .from("avisos")
    .select("id, tipo, texto, criado_em")
    .eq("grupo_id", grupoId)
    .order("criado_em", { ascending: false })
    .limit(30);

  if (error) return jsonErro("falha_banco", 500);

  return jsonOk({
    avisos: (data ?? []).map((a) => ({
      ...a,
      whatsappUrl: gerarLinkWhatsapp(a.texto),
    })),
  });
}
