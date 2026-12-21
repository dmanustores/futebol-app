import { loginSchema } from "@/src/schemas/auth";
import { getDb } from "@/src/server/db";
import { verificarSenha } from "@/src/server/auth/senha";
import { criarSessao } from "@/src/server/auth/sessao";
import {
  extrairIpRequisicao,
  registrarAtividadeSuspeita,
} from "@/src/server/auth/ip-rate-limit";
import { verificarRateLimitPersistente } from "@/src/server/auth/rate-limit-persistente";
import {
  registrarTentativaLogin,
  verificarBloqueioLogin,
} from "@/src/server/auth/rate-limit";
import { jsonErro, jsonOk } from "@/src/server/guards";

export async function POST(request: Request) {
  const ip = extrairIpRequisicao(request);
  const rlIp = await verificarRateLimitPersistente({
    chave: `login:ip:${ip}`,
    maxRequisicoes: 20,
    janelaMs: 15 * 60 * 1000,
  });
  if (!rlIp.permitido) {
    registrarAtividadeSuspeita("login_rate_limit_ip", { ip });
    return jsonErro(
      "Muitas tentativas de login a partir deste dispositivo. Aguarde alguns minutos.",
      429,
      "muitas_tentativas",
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const { telefone, senha } = parsed.data;

  // 1. Verifica bloqueio por tentativas (5 erros em 15 minutos)
  const limite = await verificarBloqueioLogin(telefone);
  if (limite.bloqueado) {
    registrarAtividadeSuspeita("login_bloqueado_telefone", { ip, telefone });
    return jsonErro(
      `Muitas tentativas incorretas. Tente novamente em ${limite.minutosRestantes} minuto(s).`,
      429,
      "muitas_tentativas",
    );
  }

  // 2. Busca usuário
  const { data: usuario, error } = await getDb()
    .from("usuarios")
    .select(
      "id, telefone, nome, email, senha_hash, senha_temporaria, senha_temporaria_expira_em, status, is_superadmin",
    )
    .eq("telefone", telefone)
    .maybeSingle();

  if (error) {
    return jsonErro("falha_banco", 500);
  }

  if (!usuario) {
    await registrarTentativaLogin(telefone, false);
    return jsonErro("Telefone ou senha incorretos.", 401, "credenciais_invalidas");
  }

  if (usuario.status !== "ativo") {
    return jsonErro("Esta conta está bloqueada.", 403, "conta_bloqueada");
  }

  const senhaOk = await verificarSenha(senha, usuario.senha_hash);
  if (!senhaOk) {
    await registrarTentativaLogin(telefone, false);
    return jsonErro("Telefone ou senha incorretos.", 401, "credenciais_invalidas");
  }

  if (
    usuario.senha_temporaria &&
    usuario.senha_temporaria_expira_em &&
    new Date(usuario.senha_temporaria_expira_em).getTime() < Date.now()
  ) {
    return jsonErro(
      "Sua senha temporária expirou (validade de 24h). Solicite uma nova senha ao ADM do grupo.",
      401,
      "senha_temporaria_expirada",
    );
  }

  // 3. Verifica se tem pelo menos um grupo ativo ou é superadmin
  if (!usuario.is_superadmin) {
    const { data: membros } = await getDb()
      .from("membros")
      .select("status")
      .eq("usuario_id", usuario.id);

    const temAtivo = (membros ?? []).some((m) => m.status === "ativo");
    const temPendente = (membros ?? []).some((m) => m.status === "pendente");

    if (!temAtivo) {
      if (temPendente) {
        return jsonErro(
          "Seu cadastro ainda está aguardando aprovação do ADM do grupo.",
          403,
          "cadastro_pendente",
        );
      }
      return jsonErro(
        "Você não possui acesso ativo em nenhum grupo.",
        403,
        "sem_grupo_ativo",
      );
    }
  }

  // 4. Registra sucesso e cria sessão (cookie httpOnly de 30 dias)
  await registrarTentativaLogin(telefone, true);
  await criarSessao(usuario.id);

  return jsonOk({
    ok: true,
    usuario: {
      id: usuario.id,
      nome: usuario.nome,
      telefone: usuario.telefone,
      email: usuario.email,
      is_superadmin: usuario.is_superadmin,
      senha_temporaria: usuario.senha_temporaria,
    },
  });
}
