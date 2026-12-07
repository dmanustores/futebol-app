import { connection } from "next/server";
import {
  criarGrupoComConfigSchema,
  extrairConfigGrupo,
} from "@/src/schemas/grupos";
import { ehModoJogadorSimulado } from "@/src/server/auth/sessao";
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
      .select("id, nome, codigo_convite, fuso, config, criado_em")
      .order("criado_em", { ascending: false });

    if (error) return jsonErro("falha_banco", 500);
    return jsonOk({
      grupos: (data ?? []).map((g) => ({
        ...g,
        config: extrairConfigGrupo(g.config),
        papel_adm: true,
        papel_fiscal: false,
      })),
    });
  }

  const { data, error } = await db
    .from("membros")
    .select(
      "papel_adm, papel_fiscal, apelido, posicao, grupos!inner(id, nome, codigo_convite, fuso, config, criado_em)",
    )
    .eq("usuario_id", usuario.id)
    .eq("status", "ativo");

  if (error) return jsonErro("falha_banco", 500);

  const modoJogadorForcado = ehModoJogadorSimulado(usuario);

  return jsonOk({
    grupos: (data ?? []).map((item) => {
      const g = Array.isArray(item.grupos) ? item.grupos[0] : item.grupos;
      const papelAdm = modoJogadorForcado ? false : item.papel_adm;
      const papelFiscal = modoJogadorForcado
        ? false
        : papelAdm
          ? false
          : item.papel_fiscal;
      return {
        id: g.id,
        nome: g.nome,
        fuso: g.fuso,
        criado_em: g.criado_em,
        config: extrairConfigGrupo(g.config),
        codigo_convite: papelAdm ? g.codigo_convite : undefined,
        papel_adm: papelAdm,
        papel_fiscal: papelFiscal,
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

  const parsed = criarGrupoComConfigSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const {
    nome,
    fuso,
    chave_pix,
    dia_jogo,
    hora_jogo,
    hora_sorteio,
    local_nome,
    local_url,
    local_lat,
    local_lng,
  } = parsed.data;
  const codigoConvite = gerarCodigoConvite();
  const configInicial = {
    chave_pix,
    dia_jogo,
    hora_jogo,
    hora_sorteio,
    local_nome,
    local_url,
    local_lat,
    local_lng,
  };

  const { data: grupo, error } = await getDb()
    .from("grupos")
    .insert({
      nome,
      fuso,
      codigo_convite: codigoConvite,
      config: configInicial,
    })
    .select("id, nome, codigo_convite, fuso, config, criado_em")
    .single();

  if (error || !grupo) {
    return jsonErro("Não foi possível criar o grupo.", 500, "falha_banco");
  }

  const configNormalizada = extrairConfigGrupo(grupo.config);

  await registrarLog({
    grupoId: grupo.id,
    usuarioId: res.dados.id,
    acao: "grupo_criado",
    entidade: "grupos",
    entidadeId: grupo.id,
    depois: { nome: grupo.nome, fuso: grupo.fuso, ...configNormalizada },
  });

  return jsonOk({ ok: true, grupo: { ...grupo, config: configNormalizada } }, 201);
}
