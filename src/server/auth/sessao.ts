import "server-only";
import { cache } from "react";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { getDb } from "@/src/server/db";

export const NOME_COOKIE_SESSAO = "futebol_sessao";
export const NOME_COOKIE_MODO = "futebol_modo";
const DURACAO_SESSAO_SEGUNDOS = 30 * 24 * 60 * 60; // 30 dias

export type ModoVisualizacao = "superadmin" | "jogador";

/**
 * Retorna true quando uma conta Superadmin está explicitamente no modo "jogador".
 * Nesse modo, ela não deve herdar nenhum privilégio de Superadmin, ADM ou Fiscal.
 */
export function ehModoJogadorSimulado(
  usuario: Pick<UsuarioSessao, "is_superadmin_real" | "modo_visualizacao">,
): boolean {
  return usuario.is_superadmin_real && usuario.modo_visualizacao === "jogador";
}

export interface UsuarioSessao {
  id: string;
  telefone: string;
  nome: string;
  email: string | null;
  senha_temporaria: boolean;
  status: "ativo" | "bloqueado";
  /** Superadmin efetivo na requisição atual (false quando em modo jogador). */
  is_superadmin: boolean;
  /** Flag real do banco de dados, independente do modo de visualização. */
  is_superadmin_real: boolean;
  modo_visualizacao: ModoVisualizacao;
  criado_em: string;
}

export interface SessaoAtiva {
  sessaoId: string;
  usuario: UsuarioSessao;
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Cria uma sessão no banco (30 dias) e grava o cookie httpOnly. */
export async function criarSessao(usuarioId: string): Promise<void> {
  const token = randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);
  const expiraEm = new Date(Date.now() + DURACAO_SESSAO_SEGUNDOS * 1000);

  const { error } = await getDb().from("sessoes").insert({
    usuario_id: usuarioId,
    token_hash: tokenHash,
    expira_em: expiraEm.toISOString(),
  });

  if (error) {
    throw new Error(`Falha ao criar sessão: ${error.message}`);
  }

  const cookieStore = await cookies();
  cookieStore.set(NOME_COOKIE_SESSAO, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DURACAO_SESSAO_SEGUNDOS,
  });
}

/** Remove a sessão atual do banco e limpa o cookie. */
export async function encerrarSessao(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(NOME_COOKIE_SESSAO)?.value;

  if (token) {
    const tokenHash = hashToken(token);
    await getDb().from("sessoes").delete().eq("token_hash", tokenHash);
  }

  cookieStore.delete(NOME_COOKIE_SESSAO);
  cookieStore.delete(NOME_COOKIE_MODO);
}

/** Alterna o modo de visualização (apenas para contas superadmin). */
export async function definirModoVisualizacao(
  modo: ModoVisualizacao,
): Promise<void> {
  const cookieStore = await cookies();
  if (modo === "jogador") {
    cookieStore.set(NOME_COOKIE_MODO, "jogador", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: DURACAO_SESSAO_SEGUNDOS,
    });
  } else {
    cookieStore.delete(NOME_COOKIE_MODO);
  }
}

/** Revoga todas as sessões de um usuário (ex.: ao gerar senha temporária). */
export async function revogarSessoesUsuario(usuarioId: string): Promise<void> {
  await getDb().from("sessoes").delete().eq("usuario_id", usuarioId);
}

const buscarSessaoPorTokenHash = cache(async (tokenHash: string) => {
  const agora = new Date().toISOString();
  const { data: sessao, error } = await getDb()
    .from("sessoes")
    .select(
      "id, expira_em, usuarios!inner(id, telefone, nome, email, senha_temporaria, status, is_superadmin, criado_em)",
    )
    .eq("token_hash", tokenHash)
    .gt("expira_em", agora)
    .maybeSingle();

  if (error || !sessao) return null;
  return sessao;
});

/** Lê o cookie e retorna a sessão ativa com os dados do usuário, ou null. */
export async function obterSessao(): Promise<SessaoAtiva | null> {
  await connection();
  const cookieStore = await cookies();
  const token = cookieStore.get(NOME_COOKIE_SESSAO)?.value;
  if (!token) return null;

  const tokenHash = hashToken(token);
  const sessao = await buscarSessaoPorTokenHash(tokenHash);
  if (!sessao) return null;

  const usuarioBruto = Array.isArray(sessao.usuarios)
    ? sessao.usuarios[0]
    : sessao.usuarios;

  if (!usuarioBruto || usuarioBruto.status !== "ativo") {
    return null;
  }

  const isSuperadminReal = Boolean(usuarioBruto.is_superadmin);
  const cookieModo = cookieStore.get(NOME_COOKIE_MODO)?.value;
  const modoVisualizacao: ModoVisualizacao =
    isSuperadminReal && cookieModo !== "jogador" ? "superadmin" : "jogador";

  return {
    sessaoId: sessao.id,
    usuario: {
      ...(usuarioBruto as Omit<
        UsuarioSessao,
        "is_superadmin" | "is_superadmin_real" | "modo_visualizacao"
      >),
      is_superadmin: isSuperadminReal && modoVisualizacao === "superadmin",
      is_superadmin_real: isSuperadminReal,
      modo_visualizacao: modoVisualizacao,
    },
  };
}

/**
 * Leitura leve de usuário apenas para telemetria/radar dentro de `after()` ou rotas sem `connection()`.
 * Nunca lança exceção nem bloqueia fluxo principal.
 */
export async function obterUsuarioIdSessaoSilencioso(): Promise<string | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(NOME_COOKIE_SESSAO)?.value;
    if (!token) return null;

    const tokenHash = hashToken(token);
    const sessao = await buscarSessaoPorTokenHash(tokenHash);
    if (!sessao) return null;

    const usuarioBruto = Array.isArray(sessao.usuarios)
      ? sessao.usuarios[0]
      : sessao.usuarios;

    return (usuarioBruto as { id?: string } | null)?.id ?? null;
  } catch {
    return null;
  }
}
