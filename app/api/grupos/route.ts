import { connection } from "next/server";
import { TRIAL_DIAS_PADRAO } from "@/src/domain/planos";
import {
  criarGrupoComConfigSchema,
  criarGrupoRapidoSchema,
  extrairConfigGrupo,
} from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import {
  gerarCodigoConvite,
  gerarSenhaTemporaria,
  hashSenha,
} from "@/src/server/auth/senha";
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

async function gerarCodigoConviteUnico(nome: string): Promise<string> {
  const db = getDb();
  const base = gerarCodigoConvite(nome);
  let candidato = base;
  for (let tentativa = 2; tentativa <= 10; tentativa++) {
    const { data: existente } = await db
      .from("grupos")
      .select("id")
      .eq("codigo_convite", candidato)
      .maybeSingle();
    if (!existente) return candidato;
    candidato = `${base}-${tentativa}`;
  }
  return gerarCodigoConvite(nome, true);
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

  const ehCriacaoRapida =
    body &&
    typeof body === "object" &&
    !Array.isArray(body) &&
    ("responsavel_nome" in body || "responsavel_telefone" in body);

  if (ehCriacaoRapida) {
    const parsed = criarGrupoRapidoSchema.safeParse(body);
    if (!parsed.success) {
      return jsonErro(
        parsed.error.issues[0]?.message ?? "dados_invalidos",
        400,
        "validacao",
      );
    }

    const { nome, responsavel_nome, responsavel_telefone, plano, fuso } =
      parsed.data;

    try {
      const { disponivel, nomeExistente } =
        await verificarNomeGrupoDisponivel(nome);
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

    const db = getDb();
    const codigoConvite = await gerarCodigoConviteUnico(nome);
    const trialAte = new Date(
      Date.now() + TRIAL_DIAS_PADRAO * 24 * 60 * 60 * 1000,
    ).toISOString();

    const { data: grupo, error } = await db
      .from("grupos")
      .insert({
        nome,
        fuso,
        codigo_convite: codigoConvite,
        config: {
          plano,
          responsavel_nome,
          responsavel_telefone,
        },
        plano,
        plano_status: "trial",
        trial_ate: trialAte,
      })
      .select("id, nome, codigo_convite, fuso, config, criado_em")
      .single();

    if (error || !grupo) {
      return jsonErro("Não foi possível criar o grupo.", 500, "falha_banco");
    }

    let usuarioIdResponsavel: string | null = null;
    let usuarioNovo = false;
    let senhaTemporaria: string | null = null;

    const { data: usuarioExistente } = await db
      .from("usuarios")
      .select("id, nome")
      .eq("telefone", responsavel_telefone)
      .maybeSingle();

    if (usuarioExistente) {
      usuarioIdResponsavel = usuarioExistente.id;
    } else {
      senhaTemporaria = gerarSenhaTemporaria();
      const senhaHash = await hashSenha(senhaTemporaria);
      const expiraEm = new Date(
        Date.now() + 72 * 60 * 60 * 1000,
      ).toISOString();

      const { data: novoUsuario, error: erroUsuario } = await db
        .from("usuarios")
        .insert({
          nome: responsavel_nome,
          telefone: responsavel_telefone,
          senha_hash: senhaHash,
          senha_temporaria: true,
          senha_temporaria_expira_em: expiraEm,
          status: "ativo",
          is_superadmin: false,
        })
        .select("id")
        .single();

      if (erroUsuario || !novoUsuario) {
        return jsonErro(
          "Grupo criado, mas não foi possível cadastrar o responsável.",
          500,
          "falha_usuario",
        );
      }

      usuarioIdResponsavel = novoUsuario.id;
      usuarioNovo = true;
    }

    const apelidoAdm =
      responsavel_nome.trim().split(/\s+/)[0]?.slice(0, 40) ||
      responsavel_nome.slice(0, 40);

    await db.from("membros").upsert(
      {
        grupo_id: grupo.id,
        usuario_id: usuarioIdResponsavel,
        apelido: apelidoAdm,
        posicao: "linha",
        estrelas: 3,
        papel_adm: true,
        papel_fiscal: false,
        status: "ativo",
      },
      { onConflict: "grupo_id,usuario_id" },
    );

    const configNormalizada = extrairConfigGrupo(grupo.config);

    await registrarLog({
      grupoId: grupo.id,
      usuarioId: res.dados.id,
      acao: "grupo_criado",
      entidade: "grupos",
      entidadeId: grupo.id,
      depois: {
        nome: grupo.nome,
        plano,
        responsavel_nome,
        responsavel_telefone,
        usuario_novo: usuarioNovo,
      },
    });

    return jsonOk(
      {
        ok: true,
        grupo: { ...grupo, config: configNormalizada },
        responsavel: {
          nome: responsavel_nome,
          telefone: responsavel_telefone,
          usuarioNovo,
          senhaTemporaria,
        },
      },
      201,
    );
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
    const { disponivel, nomeExistente } =
      await verificarNomeGrupoDisponivel(nome);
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

  const codigoConvite = await gerarCodigoConviteUnico(nome);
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
