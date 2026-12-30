import { connection } from "next/server";
import { TRIAL_DIAS_PADRAO } from "@/src/domain/planos";
import {
  criarGrupoComConfigSchema,
  extrairConfigGrupo,
} from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import { gerarCodigoConvite } from "@/src/server/auth/senha";
import { verificarNomeGrupoDisponivel } from "@/src/server/grupos-nome";
import { listarGruposDoUsuario } from "@/src/server/grupos-usuario";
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

  try {
    const grupos = await listarGruposDoUsuario(res.dados);
    return jsonOk({ grupos });
  } catch {
    return jsonErro("falha_banco", 500);
  }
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
    retencao_logs_dias,
  } = parsed.data;

  try {
    const { disponivel, nomeExistente } = await verificarNomeGrupoDisponivel(nome);
    if (!disponivel) {
      return jsonErro(
        `Já existe um grupo com o nome "${nomeExistente ?? nome}". Escolha um nome diferente.`,
        409,
        "nome_grupo_duplicado",
      );
    }
  } catch {
    return jsonErro("falha_banco", 500);
  }

  const codigoConvite = gerarCodigoConvite(nome);
  const configInicial = {
    chave_pix,
    dia_jogo,
    hora_jogo,
    hora_sorteio,
    local_nome,
    local_url,
    local_lat,
    local_lng,
    retencao_logs_dias,
  };

  const trialAte = new Date(
    Date.now() + TRIAL_DIAS_PADRAO * 24 * 60 * 60 * 1000,
  ).toISOString();

  const { data: grupo, error } = await getDb()
    .from("grupos")
    .insert({
      nome,
      fuso,
      codigo_convite: codigoConvite,
      config: configInicial,
      plano: "pro",
      plano_status: "trial",
      trial_ate: trialAte,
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
