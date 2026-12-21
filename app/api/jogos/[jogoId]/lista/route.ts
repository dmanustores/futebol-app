import { connection } from "next/server";
import {
  resolverStatusFinanceiroDesistente,
  selecionarDesistentesLista,
} from "@/src/domain/desistencias";
import { ordenarFilaSuplentes } from "@/src/domain/inscricao";
import { calcularLimitesListaGrupo } from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import {
  obterHorariosSaidaInscricoes,
  obterStatusFinanceiroDesistentes,
} from "@/src/server/desistencias";
import {
  construirContextoPermissaoGrupo,
  exigirSessao,
  jsonErro,
  jsonOk,
  obterMembroDoGrupo,
  obterPermissoesDoGrupo,
  verificarPermissaoMembro,
} from "@/src/server/guards";
import {
  temPermissaoGestao,
  temVisibilidadeJogador,
} from "@/src/domain/permissoes";
import { executarTickGrupo } from "@/src/server/tick";

/**
 * GET /api/jogos/[jogoId]/lista
 * Retorna titulares (1..15), suplentes (16..20) e não pagos.
 * Nunca expõe estrelas (mesmo para ADM/fiscal, esta tela é a lista pública do grupo).
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  try {
    await connection();
  const { jogoId } = await context.params;
  const db = getDb();

  const [jogoRes, sessaoRes] = await Promise.all([
    db
      .from("jogos")
      .select("id, grupo_id, data_hora, valor, status, aberto_em")
      .eq("id", jogoId)
      .maybeSingle(),
    exigirSessao(),
  ]);

  if (!sessaoRes.ok) return sessaoRes.resposta;
  const { data: jogo, error } = jogoRes;
  if (error) return jsonErro("falha_banco", 500, undefined, error);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const [membro, permissoesGrupo, tick] = await Promise.all([
    obterMembroDoGrupo(jogo.grupo_id, sessaoRes.dados.id),
    obterPermissoesDoGrupo(jogo.grupo_id),
    executarTickGrupo(jogo.grupo_id),
  ]);

  const auth = verificarPermissaoMembro(sessaoRes.dados, membro, "membro");
  if (!auth.ok) return auth.resposta;

  const ctxPerm = construirContextoPermissaoGrupo(
    auth.dados.usuario,
    auth.dados.membro,
    permissoesGrupo,
  );
  const podeRemoverAdm = temPermissaoGestao(ctxPerm, "lista.inscritos");
  const podeVerPixValor = temVisibilidadeJogador(ctxPerm, "jog.pix_valor");
  const podeVerStatusPgtoLista = temVisibilidadeJogador(
    ctxPerm,
    "jog.status_pgto_lista",
  );
  const podeCompartilharWpp = temVisibilidadeJogador(
    ctxPerm,
    "jog.compartilhar_wpp",
  );

  // Reaproveita o jogo atualizado do tick sem fazer nova consulta quando for o mesmo jogo
  const jogoAtualizado =
    tick.jogo && tick.jogo.id === jogoId
      ? {
          id: tick.jogo.id,
          grupo_id: tick.jogo.grupo_id,
          data_hora: tick.jogo.data_hora,
          valor: tick.jogo.valor,
          status: tick.jogo.status,
          aberto_em: tick.jogo.aberto_em,
        }
      : (
          await db
            .from("jogos")
            .select("id, grupo_id, data_hora, valor, status, aberto_em")
            .eq("id", jogoId)
            .single()
        ).data;

  const { data: inscricoes, error: erroLista } = await db
    .from("inscricoes")
    .select(
      "id, membro_id, eh_convidado, convidado_nome, convidado_por_membro_id, credito_utilizado_id, tipo, ordem, posicao, situacao, forma_pagamento, status_pagamento, prazo_pagamento, promovido_em, com_advertencia, criado_em, membro:membros!inscricoes_membro_id_fkey(apelido, usuarios(nome)), convidado_por:membros!inscricoes_convidado_por_membro_id_fkey(apelido)",
    )
    .eq("jogo_id", jogoId)
    .in("situacao", [
      "ativa",
      "removida_nao_pago",
      "cancelada",
      "removida_adm",
    ])
    .order("ordem", { ascending: true });

  if (erroLista) return jsonErro("falha_banco", 500, undefined, erroLista);

  const formatar = (item: (typeof inscricoes)[number]) => {
    const m = Array.isArray(item.membro) ? item.membro[0] : item.membro;
    const u = m?.usuarios
      ? Array.isArray(m.usuarios)
        ? m.usuarios[0]
        : m.usuarios
      : null;
    const convPor = Array.isArray(item.convidado_por)
      ? item.convidado_por[0]
      : item.convidado_por;
    const ehConvidado = Boolean(item.eh_convidado);
    const apelido = ehConvidado
      ? (item.convidado_nome ?? "Convidado")
      : (m?.apelido ?? "Jogador");
    return {
      id: item.id,
      membro_id: item.membro_id,
      eh_convidado: ehConvidado,
      convidado_por_membro_id: item.convidado_por_membro_id ?? null,
      convidado_por_apelido: convPor?.apelido ?? null,
      pago_com_credito: Boolean(item.credito_utilizado_id),
      tipo: item.tipo,
      ordem: item.ordem,
      posicao: item.posicao,
      situacao: item.situacao,
      forma_pagamento: item.forma_pagamento,
      status_pagamento: item.status_pagamento,
      prazo_pagamento: item.prazo_pagamento,
      promovido_em: item.promovido_em,
      com_advertencia: Boolean(item.com_advertencia),
      apelido,
      nome: ehConvidado ? apelido : (u?.nome ?? apelido),
    };
  };

  const meuMembroId = auth.dados.membro?.id ?? null;
  const sanitizarItemLista = <
    T extends {
      membro_id: string;
      eh_convidado: boolean;
      forma_pagamento: string | null;
      status_pagamento: string | null;
      prazo_pagamento: string | null;
    },
  >(
    item: T,
  ) => {
    const ehProprio =
      Boolean(meuMembroId) && !item.eh_convidado && item.membro_id === meuMembroId;
    if (podeVerStatusPgtoLista || ehProprio) return item;
    return {
      ...item,
      forma_pagamento: null,
      status_pagamento: null,
      prazo_pagamento: null,
      pix_estornado: false,
      credito_gerado: false,
      credito_status: null,
    };
  };

  const todas = (inscricoes ?? []).map(formatar);
  const titulares = todas
    .filter((i) => i.situacao === "ativa" && i.tipo === "titular")
    .map((item, idx) => sanitizarItemLista({ ...item, ordem: idx + 1 }));
  const suplentes = ordenarFilaSuplentes(
    todas.filter((i) => i.situacao === "ativa" && i.tipo === "suplente"),
  ).map((item, idx) => sanitizarItemLista({ ...item, ordem: idx + 1 }));
  const naoPagos = todas
    .filter((i) => i.situacao === "removida_nao_pago")
    .map(sanitizarItemLista);
  const idsSaida = todas
    .filter((i) => i.situacao === "cancelada" || i.situacao === "removida_adm")
    .map((i) => i.id);
  const [horariosSaida, statusFinDesistentes] = await Promise.all([
    obterHorariosSaidaInscricoes(idsSaida),
    obterStatusFinanceiroDesistentes(idsSaida),
  ]);
  const desistentes = selecionarDesistentesLista(
    todas.map((i, idx) => ({
      ...i,
      criado_em: inscricoes?.[idx]?.criado_em ?? null,
    })),
    horariosSaida,
  )
    .map((d) => ({
      ...d,
      ...resolverStatusFinanceiroDesistente(d, statusFinDesistentes.get(d.id)),
    }))
    .map(sanitizarItemLista);

  const ativasNormalizadas = [...titulares, ...suplentes];
  const minhaInscricao = meuMembroId
    ? (ativasNormalizadas.find(
        (i) => !i.eh_convidado && i.membro_id === meuMembroId,
      ) ?? null)
    : null;

  const limites = calcularLimitesListaGrupo(tick.grupo?.config);

  return jsonOk({
    jogo: {
      ...(jogoAtualizado ?? jogo),
      valor: podeVerPixValor ? Number((jogoAtualizado ?? jogo).valor) : 0,
    },
    limites,
    titulares,
    suplentes,
    naoPagos,
    desistentes,
    minhaInscricao,
    permissoes: {
      podeRemoverAdm,
      podeVerPixValor,
      podeVerStatusPgtoLista,
      podeCompartilharWpp,
    },
  });
  } catch (err) {
    return jsonErro("erro_interno", 500, "erro_interno", err);
  }
}
