import "server-only";
import { getDb } from "@/src/server/db";

const JANELA_MINUTOS = 15;
const MAX_ERROS = 5;

export interface StatusRateLimit {
  bloqueado: boolean;
  minutosRestantes: number;
}

/**
 * Regra do PRD (11.2): 5 erros em 15 minutos bloqueiam novas tentativas por 15 minutos.
 */
export async function verificarBloqueioLogin(
  telefone: string,
): Promise<StatusRateLimit> {
  const limite = new Date(Date.now() - JANELA_MINUTOS * 60 * 1000).toISOString();

  const { data, error } = await getDb()
    .from("login_tentativas")
    .select("sucesso, criado_em")
    .eq("telefone", telefone)
    .gte("criado_em", limite)
    .order("criado_em", { ascending: false })
    .limit(20);

  if (error || !data) {
    return { bloqueado: false, minutosRestantes: 0 };
  }

  // Conta falhas consecutivas mais recentes (para de contar no último login bem-sucedido).
  const falhasConsecutivas: string[] = [];
  for (const item of data) {
    if (item.sucesso) break;
    falhasConsecutivas.push(item.criado_em);
  }

  if (falhasConsecutivas.length < MAX_ERROS) {
    return { bloqueado: false, minutosRestantes: 0 };
  }

  const quintaFalhaMaisRecente = new Date(
    falhasConsecutivas[MAX_ERROS - 1],
  ).getTime();
  const liberaEm = quintaFalhaMaisRecente + JANELA_MINUTOS * 60 * 1000;
  const restanteMs = Math.max(0, liberaEm - Date.now());

  return {
    bloqueado: restanteMs > 0,
    minutosRestantes: Math.max(1, Math.ceil(restanteMs / 60000)),
  };
}

export async function registrarTentativaLogin(
  telefone: string,
  sucesso: boolean,
): Promise<void> {
  await getDb().from("login_tentativas").insert({
    telefone,
    sucesso,
  });
}

/**
 * Zera a contagem de falhas consecutivas ao resetar a senha manualmente,
 * evitando que o usuário continue bloqueado após receber senha temporária.
 */
export async function desbloquearTentativasLogin(
  telefone: string,
): Promise<void> {
  await registrarTentativaLogin(telefone, true);
}
