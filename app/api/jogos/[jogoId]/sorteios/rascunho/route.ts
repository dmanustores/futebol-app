import { after } from "next/server";
import { sanitizarAvaliacaoPorPermissao } from "@/src/domain/sorteio/tipos";
import { calcularLimitesListaGrupo } from "@/src/schemas/grupos";
import { criarRascunhoSorteioSchema } from "@/src/schemas/sorteio";
import { getDb } from "@/src/server/db";
import {
  exigirSessao,
  jsonErro,
  jsonOk,
  obterMembroDoGrupo,
  obterPermissoesDoGrupo,
  verificarPermissaoAcaoMembro,
} from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import {
  avaliarSorteioCompleto,
  exigirNenhumaPartidaIniciada,
  montarResumoTimesParaLog,
  obterTitularesParaSorteio,
} from "@/src/server/sorteio";
import { executarTickGrupo } from "@/src/server/tick";

export async function POST(
  request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  const { jogoId } = await context.params;

  let body: unknown = {};
  try {
    const text = await request.text();
    if (text) body = JSON.parse(text);
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = criarRascunhoSorteioSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro("dados_invalidos", 400, "validacao");
  }

  const db = getDb();
  const [jogoRes, sessaoRes] = await Promise.all([
    db
      .from("jogos")
      .select("id, grupo_id, status, grupos!inner(config)")
      .eq("id", jogoId)
      .maybeSingle(),
    exigirSessao(),
  ]);

  if (!sessaoRes.ok) return sessaoRes.resposta;
  const { data: jogo, error } = jogoRes;
  if (error) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const [membro, permissoesGrupo, travaPartida] = await Promise.all([
    obterMembroDoGrupo(jogo.grupo_id, sessaoRes.dados.id),
    obterPermissoesDoGrupo(jogo.grupo_id),
    exigirNenhumaPartidaIniciada(jogoId),
    executarTickGrupo(jogo.grupo_id),
  ]);

  const auth = verificarPermissaoAcaoMembro(
    sessaoRes.dados,
    membro,
    permissoesGrupo,
    "sorteio.gerenciar",
  );
  if (!auth.ok) return auth.resposta;
  if (!travaPartida.ok) return travaPartida.resposta;

  const todosTitulares = await obterTitularesParaSorteio(jogoId);
  const excluidos = new Set(parsed.data.excluirInscricaoIds ?? []);
  const titulares =
    excluidos.size > 0
      ? todosTitulares.filter((t) => !excluidos.has(t.inscricaoId))
      : todosTitulares;

  const grupo = Array.isArray(jogo.grupos) ? jogo.grupos[0] : jogo.grupos;
  const limites = calcularLimitesListaGrupo(grupo?.config);

  if (titulares.length === 0) {
    return jsonErro(
      "Selecione pelo menos 1 participante para iniciar a montagem manual.",
      409,
      "titulares_insuficientes",
    );
  }

  const incompleto =
    titulares.length < limites.vagasTitulares ||
    Boolean(parsed.data.permitirIncompleto);

  if (titulares.length < limites.vagasTitulares && !parsed.data.permitirIncompleto) {
    return jsonErro(
      `Há ${titulares.length}/${limites.vagasTitulares} participante(s) selecionado(s). Confirme a montagem manual com lista incompleta para continuar.`,
      409,
      "titulares_insuficientes",
    );
  }

  const irregulares = titulares.filter(
    (t) => t.status_pagamento !== "pago" && t.status_pagamento !== "local",
  );
  if (irregulares.length > 0) {
    return jsonErro(
      `Há ${irregulares.length} titular(es) com pagamento pendente ou contestado.`,
      409,
      "pagamento_irregular",
    );
  }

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
      tipo: "manual",
      status: "rascunho",
      permitir_incompleto: incompleto,
      criado_por: auth.dados.usuario.id,
    })
    .select("id")
    .single();

  if (erroInsert || !sorteio) {
    return jsonErro("Não foi possível criar o rascunho.", 500, "falha_banco");
  }

  let copiouDe: string | null = null;
  if (parsed.data.copiarDeSorteioId) {
    const { data: origem } = await db
      .from("sorteios")
      .select("id")
      .eq("id", parsed.data.copiarDeSorteioId)
      .eq("jogo_id", jogoId)
      .maybeSingle();

    if (origem) {
      const { data: alocOrigem } = await db
        .from("sorteio_alocacoes")
        .select("inscricao_id, time, papel")
        .eq("sorteio_id", origem.id);

      const mapaTitulares = new Set(titulares.map((t) => t.inscricaoId));
      const alocValidas = (alocOrigem ?? []).filter((a) =>
        mapaTitulares.has(a.inscricao_id),
      );
      if (alocValidas.length > 0) {
        await db.from("sorteio_alocacoes").insert(
          alocValidas.map((a) => ({
            sorteio_id: sorteio.id,
            inscricao_id: a.inscricao_id,
            time: a.time,
            papel: a.papel,
          })),
        );
        copiouDe = origem.id;
      }
    }
  }

  const avaliacao = await avaliarSorteioCompleto(sorteio.id);

  after(async () => {
    await registrarLog({
      grupoId: jogo.grupo_id,
      usuarioId: auth.dados.usuario.id,
      acao: "sorteio_rascunho_criado",
      entidade: "sorteios",
      entidadeId: sorteio.id,
      depois: {
        versao,
        permitir_incompleto: incompleto,
        copiado_de_sorteio_id: copiouDe,
        ...(avaliacao ? { times: montarResumoTimesParaLog(avaliacao.alocacoes) } : {}),
      },
    });
  });

  const podeVerEstrelas = verificarPermissaoAcaoMembro(
    sessaoRes.dados,
    membro,
    permissoesGrupo,
    "sort.ver_estrelas",
  ).ok;

  return jsonOk(
    {
      ok: true,
      ...(avaliacao
        ? sanitizarAvaliacaoPorPermissao(avaliacao, podeVerEstrelas)
        : {}),
    },
    201,
  );
}
