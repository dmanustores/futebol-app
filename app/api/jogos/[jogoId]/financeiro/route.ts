import { connection } from "next/server";
import { selecionarDesistentesLista } from "@/src/domain/desistencias";
import {
  calcularResumoFinanceiro,
  obterMembroDestinoCredito,
} from "@/src/domain/pagamento";
import { getDb } from "@/src/server/db";
import { obterHorariosSaidaInscricoes } from "@/src/server/desistencias";
import {
  construirContextoPermissaoGrupo,
  exigirSessao,
  jsonErro,
  jsonOk,
  obterMembroDoGrupo,
  obterPermissoesDoGrupo,
} from "@/src/server/guards";
import { temPermissaoGestao } from "@/src/domain/permissoes";
import { criarUrlsVisualizacaoComprovantes } from "@/src/server/storage";
import { executarTickGrupo } from "@/src/server/tick";

/**
 * GET /api/jogos/[jogoId]/financeiro
 * Somente Fiscal, ADM ou superadmin.
 * Retorna resumo financeiro e lista de pagamentos com URL assinada (5 min)
 * quando o comprovante ainda não foi limpo na quarta-feira às 23:59.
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
      .select("id, grupo_id, data_hora, valor, status")
      .eq("id", jogoId)
      .maybeSingle(),
    exigirSessao(),
  ]);

  if (!sessaoRes.ok) return sessaoRes.resposta;
  const { data: jogo, error } = jogoRes;
  if (error) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const [membro, permissoesGrupo] = await Promise.all([
    obterMembroDoGrupo(jogo.grupo_id, sessaoRes.dados.id),
    obterPermissoesDoGrupo(jogo.grupo_id),
    executarTickGrupo(jogo.grupo_id),
  ]);

  const ctxPerm = construirContextoPermissaoGrupo(
    sessaoRes.dados,
    membro,
    permissoesGrupo,
  );
  const podeTelaFinanceiro = temPermissaoGestao(ctxPerm, "tela.financeiro");
  const podeAprovarPix = temPermissaoGestao(ctxPerm, "fin.aprovar_pix");
  const podeContestarEstornar = temPermissaoGestao(
    ctxPerm,
    "fin.contestar_estornar",
  );
  if (!podeTelaFinanceiro && !podeAprovarPix && !podeContestarEstornar) {
    return jsonErro("sem_permissao", 403);
  }

  const [inscricoesRes, pagamentosRes, creditosRes] = await Promise.all([
    db
      .from("inscricoes")
      .select(
        "id, membro_id, eh_convidado, convidado_nome, tipo, situacao, forma_pagamento, status_pagamento, credito_utilizado_id, criado_em, membro:membros!inscricoes_membro_id_fkey(apelido, usuarios(nome))",
      )
      .eq("jogo_id", jogoId),
    db
      .from("pagamentos")
      .select(
        "id, inscricao_id, valor, origem, valor_bruto_mp, taxa_mp, valor_liquido_mp, codigo_transacao, data_hora_pix, comprovante_path, pagador_comprovante, alerta_adm, pix_conjunto_lote_id, pix_conjunto_ressalva, contestado, motivo_contestacao, estornado, motivo_estorno, criado_em, inscricoes!inner(jogo_id, membro_id, convidado_por_membro_id, credito_utilizado_id, situacao, status_pagamento, eh_convidado, convidado_nome, membro:membros!inscricoes_membro_id_fkey(apelido, usuarios(nome)))",
      )
      .eq("inscricoes.jogo_id", jogoId)
      .order("criado_em", { ascending: false }),
    db
      .from("creditos_membros")
      .select("origem_inscricao_id, status, criado_em")
      .eq("origem_jogo_id", jogoId)
      .neq("status", "estornado"),
  ]);

  const inscricoes = inscricoesRes.data;
  const pagamentosRows = pagamentosRes.data ?? [];
  const creditoPorInscricao = new Map<
    string,
    { status: "disponivel" | "utilizado"; criado_em: string | null }
  >();
  for (const c of creditosRes.data ?? []) {
    if (
      c.origem_inscricao_id &&
      (c.status === "disponivel" || c.status === "utilizado")
    ) {
      creditoPorInscricao.set(c.origem_inscricao_id, {
        status: c.status,
        criado_em: (c.criado_em as string | null) ?? null,
      });
    }
  }

  const urlsPorPath = await criarUrlsVisualizacaoComprovantes(
    pagamentosRows
      .map((p) => p.comprovante_path as string | null)
      .filter((path): path is string => Boolean(path)),
  );

  const pagamentos = pagamentosRows.map((p) => {
    const insc = Array.isArray(p.inscricoes) ? p.inscricoes[0] : p.inscricoes;
    const m = insc?.membro
      ? Array.isArray(insc.membro)
        ? insc.membro[0]
        : insc.membro
      : null;
    const u = m?.usuarios
      ? Array.isArray(m.usuarios)
        ? m.usuarios[0]
        : m.usuarios
      : null;
    const apelidoPag = insc?.eh_convidado
      ? `${insc.convidado_nome ?? "Convidado"} (convidado)`
      : (m?.apelido ?? "Jogador");
    const nomePag = insc?.eh_convidado
      ? apelidoPag
      : (u?.nome ?? apelidoPag);

    const comprovanteUrl = p.comprovante_path
      ? (urlsPorPath.get(p.comprovante_path) ?? null)
      : null;

    const creditoInfo = p.estornado
      ? (creditoPorInscricao.get(p.inscricao_id) ?? null)
      : null;
    const creditoStatus = creditoInfo?.status ?? null;
    const creditoCriadoEm = creditoInfo?.criado_em ?? null;
    const podeGerarCredito =
      Boolean(insc && !insc.credito_utilizado_id && obterMembroDestinoCredito(insc));

    return {
      id: p.id,
      inscricao_id: p.inscricao_id,
      valor: Number(p.valor),
      origem: p.origem === "mercadopago" ? "mercadopago" : "manual",
      valor_bruto_mp:
        p.valor_bruto_mp !== null && p.valor_bruto_mp !== undefined
          ? Number(p.valor_bruto_mp)
          : null,
      taxa_mp: Number(p.taxa_mp ?? 0),
      valor_liquido_mp:
        p.valor_liquido_mp !== null && p.valor_liquido_mp !== undefined
          ? Number(p.valor_liquido_mp)
          : null,
      codigo_transacao: p.codigo_transacao,
      data_hora_pix: p.data_hora_pix,
      arquivo_disponivel: Boolean(p.comprovante_path),
      comprovante_url: comprovanteUrl,
      pagador_comprovante: p.pagador_comprovante ?? null,
      alerta_adm: p.alerta_adm ?? null,
      pix_conjunto_lote_id: p.pix_conjunto_lote_id ?? null,
      pix_conjunto_ressalva: Boolean(p.pix_conjunto_ressalva),
      contestado: Boolean(p.contestado),
      motivo_contestacao: p.motivo_contestacao,
      estornado: Boolean(p.estornado),
      motivo_estorno: p.motivo_estorno,
      credito_gerado: Boolean(creditoStatus),
      credito_status: creditoStatus,
      credito_criado_em: creditoCriadoEm,
      pode_gerar_credito: podeGerarCredito,
      criado_em: p.criado_em,
      apelido: apelidoPag,
      nome: nomePag,
      situacao_inscricao: insc.situacao,
      status_pagamento: insc.status_pagamento,
    };
  });

  const resumo = calcularResumoFinanceiro(
    inscricoes ?? [],
    pagamentos.map((p) => ({
      valor: p.valor,
      contestado: p.contestado,
      estornado: p.estornado,
    })),
    Number(jogo.valor),
  );

  const idsSaida = (inscricoes ?? [])
    .filter((i) => i.situacao === "cancelada" || i.situacao === "removida_adm")
    .map((i) => i.id as string);
  const horariosSaida = await obterHorariosSaidaInscricoes(idsSaida);

  const pagPorInscricao = new Map<
    string,
    { ativo: boolean; estornado: boolean; valor: number }
  >();
  for (const p of pagamentos) {
    const atual = pagPorInscricao.get(p.inscricao_id) ?? {
      ativo: false,
      estornado: false,
      valor: 0,
    };
    if (p.estornado) {
      atual.estornado = true;
      atual.valor = atual.valor || p.valor;
    } else if (!p.contestado) {
      atual.ativo = true;
      atual.valor = p.valor;
    }
    pagPorInscricao.set(p.inscricao_id, atual);
  }

  const desistentes = selecionarDesistentesLista(
    (inscricoes ?? []).map((i) => ({
      id: i.id as string,
      membro_id: (i.membro_id as string | null) ?? null,
      eh_convidado: Boolean(i.eh_convidado),
      convidado_nome: (i.convidado_nome as string | null) ?? null,
      tipo: i.tipo as string,
      situacao: i.situacao as string,
      forma_pagamento: i.forma_pagamento as string,
      status_pagamento: i.status_pagamento as string,
      criado_em: (i.criado_em as string | null) ?? null,
      membro: i.membro,
    })),
    horariosSaida,
  ).map((d) => {
    const m = Array.isArray(d.membro) ? d.membro[0] : d.membro;
    const apelido = d.eh_convidado
      ? `${d.convidado_nome ?? "Convidado"} (convidado)`
      : (m?.apelido ?? "Jogador");
    const infoPag = pagPorInscricao.get(d.id);
    const creditoStatus = creditoPorInscricao.get(d.id) ?? null;
    return {
      inscricao_id: d.id,
      apelido,
      eh_convidado: d.eh_convidado,
      tipo: d.tipo as "titular" | "suplente",
      situacao: d.situacao as "cancelada" | "removida_adm",
      forma_pagamento: d.forma_pagamento,
      status_pagamento: d.status_pagamento,
      saiu_em: d.saiu_em,
      tem_pix_ativo: Boolean(infoPag?.ativo),
      tem_pix_estornado: Boolean(infoPag?.estornado),
      credito_gerado: Boolean(creditoStatus),
      credito_status: creditoStatus,
      valor_pix: infoPag?.valor ?? null,
    };
  });

  const titulares = (inscricoes ?? [])
    .filter((i) => i.situacao === "ativa" && i.tipo === "titular")
    .map((i) => {
      const m = Array.isArray(i.membro) ? i.membro[0] : i.membro;
      const apelido = i.eh_convidado
        ? `${(i.convidado_nome as string | null) ?? "Convidado"} (convidado)`
        : (m?.apelido ?? "Jogador");
      const infoPag = pagPorInscricao.get(i.id as string);
      return {
        inscricao_id: i.id as string,
        apelido,
        eh_convidado: Boolean(i.eh_convidado),
        forma_pagamento: i.forma_pagamento as string,
        status_pagamento: i.status_pagamento as string,
        usou_credito: Boolean(i.credito_utilizado_id),
        tem_pix_ativo: Boolean(infoPag?.ativo),
      };
    });

  const podeGerenciarCaixa = temPermissaoGestao(ctxPerm, "fin.caixa");
  const podeGerenciarAdm = podeAprovarPix || podeContestarEstornar;

  return jsonOk({
    jogo: {
      ...jogo,
      valor: Number(jogo.valor),
    },
    resumo,
    pagamentos,
    titulares,
    desistentes,
    permissoes: {
      podeGerenciarAdm,
      podeAprovarPix,
      podeContestarEstornar,
      podeGerenciarCaixa,
    },
  });
  } catch (err) {
    return jsonErro("erro_interno", 500, "erro_interno", err);
  }
}
