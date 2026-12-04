import { after } from "next/server";
import { gerarSorteioAutomatico } from "@/src/domain/sorteio/gerar";
import { extrairConfigSorteio } from "@/src/domain/sorteio/tipos";
import { getDb } from "@/src/server/db";
import {
  exigirSessao,
  jsonErro,
  jsonOk,
  obterMembroDoGrupo,
  verificarPermissaoMembro,
} from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import {
  avaliarSorteioCompleto,
  obterReferenciasRepeticao,
  obterTitularesParaSorteio,
} from "@/src/server/sorteio";
import { executarTickGrupo } from "@/src/server/tick";

export async function POST(
  _request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  const { jogoId } = await context.params;
  const db = getDb();

  const [jogoRes, sessaoRes] = await Promise.all([
    db
      .from("jogos")
      .select("id, grupo_id, data_hora, status, grupos!inner(config)")
      .eq("id", jogoId)
      .maybeSingle(),
    exigirSessao(),
  ]);

  if (!sessaoRes.ok) return sessaoRes.resposta;
  const { data: jogo, error } = jogoRes;
  if (error) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const [membro] = await Promise.all([
    obterMembroDoGrupo(jogo.grupo_id, sessaoRes.dados.id),
    executarTickGrupo(jogo.grupo_id),
  ]);

  const auth = verificarPermissaoMembro(sessaoRes.dados, membro, "fiscal");
  if (!auth.ok) return auth.resposta;

  const [titulares, refs] = await Promise.all([
    obterTitularesParaSorteio(jogoId),
    obterReferenciasRepeticao(jogo.grupo_id, jogoId),
  ]);

  // PRD 9.1: todos os titulares com Pix pago ou pagamento no local (contestado/pendente bloqueia)
  const irregulares = titulares.filter(
    (t) => t.status_pagamento !== "pago" && t.status_pagamento !== "local",
  );
  if (irregulares.length > 0) {
    return jsonErro(
      `Há ${irregulares.length} titular(es) com pagamento pendente ou contestado. Regularize antes de sortear.`,
      409,
      "pagamento_irregular",
    );
  }

  const grupo = Array.isArray(jogo.grupos) ? jogo.grupos[0] : jogo.grupos;
  const configSorteio = extrairConfigSorteio(grupo?.config);

  const resultado = gerarSorteioAutomatico(titulares, refs.anterior, configSorteio);
  if (!resultado.ok) {
    return jsonErro(resultado.erro, 409, resultado.codigo);
  }

  // Próxima versão de sorteio do jogo (com retry caso haja concorrência na versão)
  let versao = 1;
  let sorteio: { id: string } | null = null;
  let erroInsert: { code?: string } | null = null;

  for (let tentativa = 0; tentativa < 3; tentativa += 1) {
    const { data: ultimo } = await db
      .from("sorteios")
      .select("versao")
      .eq("jogo_id", jogoId)
      .order("versao", { ascending: false })
      .limit(1)
      .maybeSingle();

    versao = (ultimo?.versao ?? 0) + 1;

    const resInsert = await db
      .from("sorteios")
      .insert({
        jogo_id: jogoId,
        versao,
        tipo: "automatico",
        status: "rascunho",
        permitir_incompleto: false,
        indice_repeticao: resultado.indiceRepeticao,
        penalidade_total: resultado.penalidadeTotal,
        criado_por: auth.dados.usuario.id,
      })
      .select("id")
      .single();

    if (!resInsert.error && resInsert.data) {
      sorteio = resInsert.data;
      erroInsert = null;
      break;
    }

    erroInsert = resInsert.error;
    if (resInsert.error?.code !== "23505") {
      break;
    }
  }

  if (erroInsert || !sorteio) {
    return jsonErro("Não foi possível salvar o sorteio.", 500, "falha_banco");
  }

  const { error: erroAloc } = await db.from("sorteio_alocacoes").insert(
    resultado.alocacoes.map((a) => ({
      sorteio_id: sorteio.id,
      inscricao_id: a.inscricaoId,
      time: a.time,
      papel: a.papel,
    })),
  );

  if (erroAloc) {
    await db.from("sorteios").delete().eq("id", sorteio.id);
    return jsonErro("Falha ao salvar as alocações dos times.", 500, "falha_banco");
  }

  after(async () => {
    await registrarLog({
      grupoId: jogo.grupo_id,
      usuarioId: auth.dados.usuario.id,
      acao: "sorteio_automatico_gerado",
      entidade: "sorteios",
      entidadeId: sorteio.id,
      depois: {
        versao,
        penalidade_total: resultado.penalidadeTotal,
        indice_repeticao: resultado.indiceRepeticao,
      },
    });
  });

  const avaliacao = await avaliarSorteioCompleto(sorteio.id);
  return jsonOk({ ok: true, ...avaliacao }, 201);
}
