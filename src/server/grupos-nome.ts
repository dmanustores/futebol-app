import "server-only";
import { getDb } from "@/src/server/db";

function normalizarNomeComparacao(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export async function verificarNomeGrupoDisponivel(
  nome: string,
  ignorarGrupoId?: string,
): Promise<{ disponivel: boolean; nomeExistente?: string }> {
  const alvo = normalizarNomeComparacao(nome);
  if (!alvo) return { disponivel: false };

  const { data, error } = await getDb()
    .from("grupos")
    .select("id, nome");

  if (error || !data) {
    throw new Error("falha_banco");
  }

  for (const g of data) {
    if (ignorarGrupoId && g.id === ignorarGrupoId) continue;
    if (normalizarNomeComparacao(String(g.nome ?? "")) === alvo) {
      return { disponivel: false, nomeExistente: String(g.nome) };
    }
  }

  return { disponivel: true };
}
