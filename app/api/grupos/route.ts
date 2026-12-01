import { connection } from "next/server";
import { criarGrupoSchema } from "@/src/schemas/auth";
import { getDb } from "@/src/server/db";
import { gerarCodigoConvite } from "@/src/server/auth/senha";
import {
  exigirSessao,
  exigirSuperadmin,
  jsonErro,
  jsonOk,
} from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/** GET /api/grupos: lista os grupos ativos do usuário (ou todos se superadmin). */
export async function GET() {
  await connection();
  const res = await exigirSessao();
  if (!res.ok) return res.resposta;

  const usuario = res.dados;
  const db = getDb();

  if (usuario.is_superadmin) {
    const { data, error } = await db
      .from("grupos")
      .select("id, nome, codigo_convite, fuso, criado_em")
      .order("criado_em", { ascending: false });

    if (error) return jsonErro("falha_banco", 500);
    return jsonOk({
      grupos: (data ?? []).map((g) => ({
        ...g,
        papel_adm: true,
        papel_fiscal: true,
      })),
    });
  }

  const { data, error } = await db
    .from("membros")
    .select(
      "papel_adm, papel_fiscal, apelido, posicao, grupos!inner(id, nome, codigo_convite, fuso, criado_em)",
    )
    .eq("usuario_id", usuario.id)
    .eq("status", "ativo");

  if (error) return jsonErro("falha_banco", 500);

  return jsonOk({
    grupos: (data ?? []).map((item) => {
      const g = Array.isArray(item.grupos) ? item.grupos[0] : item.grupos;
      return {
        id: g.id,
        nome: g.nome,
        fuso: g.fuso,
        criado_em: g.criado_em,
        codigo_convite: item.papel_adm ? g.codigo_convite : undefined,
        papel_adm: item.papel_adm,
        papel_fiscal: item.papel_fiscal,
        apelido: item.apelido,
        posicao: item.posicao,
      };
    }),
  });
}

/** POST /api/grupos: cria um novo grupo (somente superadmin). */
export async function POST(request: Request) {
  const res = await exigirSuperadmin();
  if (!res.ok) return res.resposta;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = criarGrupoSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const { nome, fuso } = parsed.data;
  const codigoConvite = gerarCodigoConvite();

  const { data: grupo, error } = await getDb()
    .from("grupos")
    .insert({
      nome,
      fuso,
      codigo_convite: codigoConvite,
    })
    .select("id, nome, codigo_convite, fuso, criado_em")
    .single();

  if (error || !grupo) {
    return jsonErro("Não foi possível criar o grupo.", 500, "falha_banco");
  }

  await registrarLog({
    grupoId: grupo.id,
    usuarioId: res.dados.id,
    acao: "grupo_criado",
    entidade: "grupos",
    entidadeId: grupo.id,
    depois: { nome: grupo.nome, fuso: grupo.fuso },
  });

  return jsonOk({ ok: true, grupo }, 201);
}
