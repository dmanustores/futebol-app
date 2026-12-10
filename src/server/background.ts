import "server-only";
import { after } from "next/server";

/**
 * Agenda uma tarefa não-bloqueante via `after()` do Next.js para rodar após
 * a resposta HTTP ser enviada. Fora do contexto de requisição (ex.: scripts/testes),
 * executa em fallback com tratamento de erro.
 */
export async function executarEmBackground(
  rotulo: string,
  fn: () => Promise<void>,
): Promise<void> {
  try {
    after(async () => {
      try {
        await fn();
      } catch (err) {
        console.error(`[${rotulo}] Falha em tarefa background:`, err);
      }
    });
  } catch {
    try {
      await fn();
    } catch (err) {
      console.error(`[${rotulo}] Falha em tarefa síncrona (fallback):`, err);
    }
  }
}
