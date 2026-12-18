import { connection } from "next/server";
import { calcularRodadaAtual } from "@/src/domain/cronograma";
import { filtrarAvisosMural } from "@/src/domain/mural";
import { temVisibilidadeJogador } from "@/src/domain/permissoes";
import { getDb } from "@/src/server/db";
import { exigirVisibilidadeJogador, jsonErro, jsonOk } from "@/src/server/guards";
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

  const auth = await exigirVisibilidadeJogador(grupoId, "jog.mural_carta");
  if (!auth.ok) return auth.resposta;

  const podeCompartilharWpp = temVisibilidadeJogador(
    auth.dados.ctxPerm,
    "jog.compartilhar_wpp",
  );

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

  const [jogoAtualRes, ultimoEncerradoRes] = await Promise.all([
    db
      .from("jogos")
      .select("status")
      .eq("grupo_id", grupoId)
      .eq("data_hora", rodada.dataHoraJogo.toISOString())
      .maybeSingle(),
    db
      .from("jogos")
      .select("data_hora")
      .eq("grupo_id", grupoId)
      .in("status", ["encerrado", "cancelado"])
      .lt("data_hora", rodada.dataHoraJogo.toISOString())
      .order("data_hora", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const avisosFiltrados = filtrarAvisosMural(avisosRes.data ?? [], {
    agora,
    fuso,
    rodada,
    statusJogoAtual: jogoAtualRes.data?.status ?? null,
    ultimoJogoEncerradoDataHora: ultimoEncerradoRes.data?.data_hora ?? null,
  });

  const baseUrl = obterBaseUrlRequisicao(request);

  return jsonOk({
    podeCompartilharWpp,
    avisos: avisosFiltrados.map((a) => {
      const caminhoDestino = caminhoDestinoAviso(a.tipo, grupoId);
      const urlDestino = baseUrl ? `${baseUrl}${caminhoDestino}` : undefined;
      return {
        ...a,
        caminhoDestino,
        whatsappUrl: podeCompartilharWpp
          ? gerarLinkWhatsapp(a.texto, urlDestino)
          : null,
      };
    }),
  });
}
