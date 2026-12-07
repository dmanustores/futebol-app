import { connection } from "next/server";
import { calcularRodadaAtual } from "@/src/domain/cronograma";
import { filtrarAvisosMural } from "@/src/domain/mural";
import { getDb } from "@/src/server/db";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";
import {
  caminhoDestinoAviso,
  gerarLinkWhatsapp,
  obterBaseUrlRequisicao,
} from "@/src/server/notificacoes";

export async function GET(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;

  const auth = await exigirPermissaoGrupo(grupoId, "membro");
  if (!auth.ok) return auth.resposta;

  const db = getDb();
  const agora = new Date();

  const [avisosRes, grupoRes] = await Promise.all([
    db
      .from("avisos")
      .select("id, tipo, texto, criado_em")
      .eq("grupo_id", grupoId)
      .order("criado_em", { ascending: false })
      .limit(30),
    db
      .from("grupos")
      .select("fuso, config")
      .eq("id", grupoId)
      .maybeSingle(),
  ]);

  if (avisosRes.error) return jsonErro("falha_banco", 500);

  const fuso = grupoRes.data?.fuso || "America/Sao_Paulo";
  const rodada = calcularRodadaAtual(agora, grupoRes.data?.config, fuso);

  const { data: jogoAtual } = await db
    .from("jogos")
    .select("status")
    .eq("grupo_id", grupoId)
    .eq("data_hora", rodada.dataHoraJogo.toISOString())
    .maybeSingle();

  const avisosFiltrados = filtrarAvisosMural(avisosRes.data ?? [], {
    agora,
    fuso,
    rodada,
    statusJogoAtual: jogoAtual?.status ?? null,
  });

  const baseUrl = obterBaseUrlRequisicao(request);

  return jsonOk({
    avisos: avisosFiltrados.map((a) => {
      const caminhoDestino = caminhoDestinoAviso(a.tipo, grupoId);
      const urlDestino = baseUrl ? `${baseUrl}${caminhoDestino}` : undefined;
      return {
        ...a,
        caminhoDestino,
        whatsappUrl: gerarLinkWhatsapp(a.texto, urlDestino),
      };
    }),
  });
}
