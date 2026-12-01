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

/** Gera um código de convite curto e único para URL. */
export function gerarCodigoConvite(tamanho = 10): string {
  const bytes = randomBytes(tamanho);
  let out = "";
  for (let i = 0; i < tamanho; i++) {
    out += ALFABETO_CONVITE[bytes[i] % ALFABETO_CONVITE.length];
  }
  return out;
}
