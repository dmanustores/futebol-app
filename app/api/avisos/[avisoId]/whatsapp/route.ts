import { connection } from "next/server";
import { getDb } from "@/src/server/db";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";
import {
  caminhoDestinoAviso,
  gerarLinkWhatsapp,
  montarTextoWhatsappComLink,
  obterBaseUrlRequisicao,
} from "@/src/server/notificacoes";

export async function GET(
  request: Request,
  context: { params: Promise<{ avisoId: string }> },
) {
  await connection();
  const { avisoId } = await context.params;

  const { data: aviso, error } = await getDb()
    .from("avisos")
    .select("id, grupo_id, tipo, texto")
    .eq("id", avisoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!aviso) return jsonErro("aviso_nao_encontrado", 404);

  const auth = await exigirPermissaoGrupo(aviso.grupo_id, "membro");
  if (!auth.ok) return auth.resposta;

  const baseUrl = obterBaseUrlRequisicao(request);
  const caminhoDestino = caminhoDestinoAviso(aviso.tipo, aviso.grupo_id);
  const urlDestino = baseUrl ? `${baseUrl}${caminhoDestino}` : undefined;

  return jsonOk({
    texto: montarTextoWhatsappComLink(aviso.texto, urlDestino),
    url: gerarLinkWhatsapp(aviso.texto, urlDestino),
  });
}
