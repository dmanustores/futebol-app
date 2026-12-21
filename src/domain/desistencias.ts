export interface InscricaoParaDesistencia {
  id: string;
  membro_id: string | null;
  eh_convidado: boolean;
  tipo: string;
  situacao: string;
  criado_em?: string | null;
}

export type DesistenteSelecionado<T extends InscricaoParaDesistencia> = T & {
  saiu_em: string | null;
};

/**
 * Seleciona inscrições que desistiram (`cancelada`) ou foram removidas pelo ADM (`removida_adm`)
 * na rodada atual, ignorando quem voltou posteriormente para a lista (`ativa`) e mantendo apenas
 * o registro mais recente por membro quando houver múltiplas desistências.
 */
export function selecionarDesistentesLista<T extends InscricaoParaDesistencia>(
  inscricoes: T[],
  saiuEmPorInscricaoId?: Map<string, string>,
): Array<DesistenteSelecionado<T>> {
  const membrosAtivos = new Set<string>();
  for (const item of inscricoes) {
    if (item.situacao === "ativa" && !item.eh_convidado && item.membro_id) {
      membrosAtivos.add(item.membro_id);
    }
  }

  const candidatos = inscricoes
    .filter((i) => i.situacao === "cancelada" || i.situacao === "removida_adm")
    .filter((i) => i.eh_convidado || !i.membro_id || !membrosAtivos.has(i.membro_id))
    .map((item) => ({
      ...item,
      saiu_em: saiuEmPorInscricaoId?.get(item.id) ?? null,
    }));

  // Mais recente primeiro (por saiu_em do log; fallback por criado_em)
  candidatos.sort((a, b) => {
    const da = a.saiu_em ?? a.criado_em ?? "";
    const db = b.saiu_em ?? b.criado_em ?? "";
    return db.localeCompare(da);
  });

  const porChave = new Map<string, DesistenteSelecionado<T>>();
  for (const item of candidatos) {
    const chave =
      !item.eh_convidado && item.membro_id
        ? `membro:${item.membro_id}`
        : `insc:${item.id}`;
    if (!porChave.has(chave)) {
      porChave.set(chave, item);
    }
  }

  return Array.from(porChave.values());
}
