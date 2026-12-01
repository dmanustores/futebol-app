import { gerarSorteioAutomatico } from "@/src/domain/sorteio/gerar";
import { extrairConfigSorteio } from "@/src/domain/sorteio/tipos";
import { getDb } from "@/src/server/db";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";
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

  const { data: jogo, error } = await db
    .from("jogos")
    .select("id, grupo_id, data_hora, status, grupos!inner(config)")
    .eq("id", jogoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const auth = await exigirPermissaoGrupo(jogo.grupo_id, "fiscal");
  if (!auth.ok) return auth.resposta;

  await executarTickGrupo(jogo.grupo_id);

  const titulares = await obterTitularesParaSorteio(jogoId);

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
  const refs = await obterReferenciasRepeticao(jogo.grupo_id, jogoId);

  const resultado = gerarSorteioAutomatico(titulares, refs.anterior, configSorteio);
  if (!resultado.ok) {
    return jsonErro(resultado.erro, 409, resultado.codigo);
  }

  // Próxima versão de sorteio do jogo
  const { data: ultimo } = await db
    .from("sorteios")
    .select("versao")
    .eq("jogo_id", jogoId)
    .order("versao", { ascending: false })
    .limit(1)
    .maybeSingle();

  const versao = (ultimo?.versao ?? 0) + 1;

  const { data: sorteio, error: erroInsert } = await db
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
    return jsonErro("Falha ao salvar as alocações dos times.", 500, "falha_banco");
  }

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

  const avaliacao = await avaliarSorteioCompleto(sorteio.id);
  return jsonOk({ ok: true, ...avaliacao }, 201);
}
