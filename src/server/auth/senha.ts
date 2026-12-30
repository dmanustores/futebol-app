import "server-only";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";

const CUSTO_BCRYPT = 10;

export async function hashSenha(senha: string): Promise<string> {
  return bcrypt.hash(senha, CUSTO_BCRYPT);
}

export async function verificarSenha(
  senha: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(senha, hash);
}

const ALFABETO_LEGIVEL = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

/** Gera uma senha temporária de 8 caracteres fáceis de digitar. */
export function gerarSenhaTemporaria(tamanho = 8): string {
  const bytes = randomBytes(tamanho);
  let out = "";
  for (let i = 0; i < tamanho; i++) {
    out += ALFABETO_LEGIVEL[bytes[i] % ALFABETO_LEGIVEL.length];
  }
  return out;
}

const ALFABETO_CONVITE = "abcdefghjkmnpqrstuvwxyz23456789";

export function slugificarNomeGrupo(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32)
    .replace(/-+$/g, "");
}

/**
 * Gera código de convite amigável para URL (`/convite/<slug>`).
 * Por padrão usa apenas o slug do nome do grupo; quando `comSufixoAleatorio` for true
 * (ex.: ao renovar manualmente o link), adiciona sufixo curto de 4 chars.
 */
export function gerarCodigoConvite(
  nomeGrupo?: string,
  comSufixoAleatorio = false,
): string {
  const slug = nomeGrupo ? slugificarNomeGrupo(nomeGrupo) : "";
  if (slug && !comSufixoAleatorio) {
    return slug;
  }
  const tamanho = slug ? 4 : 10;
  const bytes = randomBytes(tamanho);
  let sufixo = "";
  for (let i = 0; i < tamanho; i++) {
    sufixo += ALFABETO_CONVITE[bytes[i] % ALFABETO_CONVITE.length];
  }
  return slug ? `${slug}-${sufixo}` : sufixo;
}
