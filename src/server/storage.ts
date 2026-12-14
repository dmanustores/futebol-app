import "server-only";
import { comprovanteDeveSerLimpo } from "@/src/domain/pagamento";
import { getDb } from "@/src/server/db";
import { registrarLog } from "@/src/server/logs";

export const BUCKET_COMPROVANTES = "comprovantes";
const VALIDADE_URL_VISUALIZACAO_SEGUNDOS = 1800; // 30 minutos a partir da abertura do Financeiro

export async function criarUrlUploadComprovante(path: string) {
  const { data, error } = await getDb()
    .storage.from(BUCKET_COMPROVANTES)
    .createSignedUploadUrl(path);

  if (error || !data) {
    throw new Error(error?.message || "Falha ao gerar URL de upload");
  }

  return {
    path: data.path,
    token: data.token,
    signedUrl: data.signedUrl,
  };
}

export async function criarUrlVisualizacaoComprovante(
  path: string,
): Promise<string | null> {
  const { data, error } = await getDb()
    .storage.from(BUCKET_COMPROVANTES)
    .createSignedUrl(path, VALIDADE_URL_VISUALIZACAO_SEGUNDOS);

  if (error || !data) return null;
  return data.signedUrl;
}

/**
 * Gera URLs assinadas de visualização em lote (1 única requisição à Storage API).
 */
export async function criarUrlsVisualizacaoComprovantes(
  paths: string[],
): Promise<Map<string, string>> {
  const mapa = new Map<string, string>();
  const unicos = [...new Set(paths.filter(Boolean))];
  if (unicos.length === 0) return mapa;

  const { data, error } = await getDb()
    .storage.from(BUCKET_COMPROVANTES)
    .createSignedUrls(unicos, VALIDADE_URL_VISUALIZACAO_SEGUNDOS);

  if (error || !data) return mapa;

  for (const item of data) {
    if (item.path && item.signedUrl && !item.error) {
      mapa.set(item.path, item.signedUrl);
    }
  }
  return mapa;
}

export async function baixarComprovanteStorage(
  path: string,
): Promise<Uint8Array | null> {
  const { data, error } = await getDb()
    .storage.from(BUCKET_COMPROVANTES)
    .download(path);

  if (error || !data) return null;
  const arrayBuffer = await data.arrayBuffer();
  return new Uint8Array(arrayBuffer);
}

export async function removerComprovanteStorage(path: string): Promise<void> {
  await getDb().storage.from(BUCKET_COMPROVANTES).remove([path]);
}

/**
 * Quarta-feira às 23:59 (no fuso do grupo): apaga os arquivos de comprovante do jogo
 * no Supabase Storage, limpa `comprovante_path` (mantendo código, data/hora e valor)
 * e registra no log.
 */
export async function executarLimpezaComprovantesGrupo(
  grupoId: string,
  fuso: string,
  agora = new Date(),
): Promise<number> {
  const db = getDb();

  const { data: pagamentos, error } = await db
    .from("pagamentos")
    .select(
      "id, comprovante_path, inscricoes!inner(jogo_id, jogos!inner(id, grupo_id, data_hora))",
    )
    .not("comprovante_path", "is", null)
    .eq("inscricoes.jogos.grupo_id", grupoId);

  if (error || !pagamentos || pagamentos.length === 0) {
    return 0;
  }

  const paraLimpar: Array<{ id: string; path: string }> = [];

  for (const p of pagamentos) {
    if (!p.comprovante_path) continue;
    const insc = Array.isArray(p.inscricoes) ? p.inscricoes[0] : p.inscricoes;
    const jogo = insc
      ? Array.isArray(insc.jogos)
        ? insc.jogos[0]
        : insc.jogos
      : null;
    if (!jogo?.data_hora) continue;

    if (comprovanteDeveSerLimpo(new Date(jogo.data_hora), agora, fuso)) {
      paraLimpar.push({ id: p.id, path: p.comprovante_path });
    }
  }

  if (paraLimpar.length === 0) return 0;

  // Remove arquivos no bucket privado
  const paths = paraLimpar.map((item) => item.path);
  await db.storage.from(BUCKET_COMPROVANTES).remove(paths);

  // Limpa apenas o caminho do arquivo; código, data/hora e valor continuam intactos
  const ids = paraLimpar.map((item) => item.id);
  await db
    .from("pagamentos")
    .update({ comprovante_path: null })
    .in("id", ids);

  for (const item of paraLimpar) {
    await registrarLog({
      grupoId,
      acao: "comprovante_limpo_quarta",
      entidade: "pagamentos",
      entidadeId: item.id,
      antes: { comprovante_path: item.path },
      depois: { comprovante_path: null },
    });
  }

  return paraLimpar.length;
}
