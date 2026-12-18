import { connection } from "next/server";
import { temVisibilidadeJogador } from "@/src/domain/permissoes";
import { getDb } from "@/src/server/db";
import { exigirVisibilidadeJogador, jsonErro, jsonOk } from "@/src/server/guards";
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

  const auth = await exigirVisibilidadeJogador(aviso.grupo_id, "jog.mural_carta");
  if (!auth.ok) return auth.resposta;
  if (!temVisibilidadeJogador(auth.dados.ctxPerm, "jog.compartilhar_wpp")) {
    return jsonErro("Recurso desabilitado nas configurações do grupo.", 403, "oculto_grupo");
  }

  const baseUrl = obterBaseUrlRequisicao(request);
  const caminhoDestino = caminhoDestinoAviso(aviso.tipo, aviso.grupo_id);
  const urlDestino = baseUrl ? `${baseUrl}${caminhoDestino}` : undefined;

  return jsonOk({
    texto: montarTextoWhatsappComLink(aviso.texto, urlDestino),
    url: gerarLinkWhatsapp(aviso.texto, urlDestino),
  });
}
