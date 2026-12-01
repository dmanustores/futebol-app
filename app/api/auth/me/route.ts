import { connection } from "next/server";
import { getDb } from "@/src/server/db";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";

export async function GET() {
  await connection();

  const res = await exigirSessao({ permitirSenhaTemporaria: true });
  if (!res.ok) return res.resposta;

  const usuario = res.dados;

  const { data: membros, error } = await getDb()
    .from("membros")
    .select(
      "id, grupo_id, apelido, posicao, papel_adm, papel_fiscal, status, grupos!inner(id, nome, codigo_convite, fuso)",
    )
    .eq("usuario_id", usuario.id);

  if (error) {
    return jsonErro("falha_banco", 500);
  }

  return jsonOk({
    usuario,
    membros: (membros ?? []).map((m) => {
      const grupo = Array.isArray(m.grupos) ? m.grupos[0] : m.grupos;
      return {
        id: m.id,
        grupo_id: m.grupo_id,
        apelido: m.apelido,
        posicao: m.posicao,
        papel_adm: m.papel_adm,
        papel_fiscal: m.papel_adm ? false : m.papel_fiscal,
        status: m.status,
        grupo: grupo
          ? {
              id: grupo.id,
              nome: grupo.nome,
              fuso: grupo.fuso,
              codigo_convite:
                m.papel_adm || usuario.is_superadmin ? grupo.codigo_convite : undefined,
            }
          : null,
      };
    }),
  });
}
