import { connection } from "next/server";
import { calcularResumoFinanceiro } from "@/src/domain/pagamento";
import { getDb } from "@/src/server/db";
import {
  construirContextoPermissaoGrupo,
  exigirSessao,
  jsonErro,
  jsonOk,
  obterMembroDoGrupo,
  obterPermissoesDoGrupo,
  verificarPermissaoAcaoMembro,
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

  const auth = verificarPermissaoAcaoMembro(
    sessaoRes.dados,
    membro,
    permissoesGrupo,
    "tela.financeiro",
  );
  if (!auth.ok) return auth.resposta;

  const [inscricoesRes, pagamentosRes, creditosRes] = await Promise.all([
    db
      .from("inscricoes")
      .select("id, tipo, situacao, status_pagamento")
      .eq("jogo_id", jogoId),
    db
      .from("pagamentos")
      .select(
        "id, inscricao_id, valor, origem, valor_bruto_mp, taxa_mp, valor_liquido_mp, codigo_transacao, data_hora_pix, comprovante_path, pagador_comprovante, alerta_adm, pix_conjunto_lote_id, pix_conjunto_ressalva, contestado, motivo_contestacao, estornado, motivo_estorno, criado_em, inscricoes!inner(jogo_id, situacao, status_pagamento, eh_convidado, convidado_nome, membro:membros!inscricoes_membro_id_fkey(apelido, usuarios(nome)))",
      )
      .eq("inscricoes.jogo_id", jogoId)
      .order("criado_em", { ascending: false }),
    db
      .from("creditos_membros")
      .select("origem_inscricao_id, status")
      .eq("origem_jogo_id", jogoId)
      .neq("status", "estornado"),
  ]);

  const inscricoes = inscricoesRes.data;
  const pagamentosRows = pagamentosRes.data ?? [];
  const creditoPorInscricao = new Map<string, "disponivel" | "utilizado">();
  for (const c of creditosRes.data ?? []) {
    if (
      c.origem_inscricao_id &&
      (c.status === "disponivel" || c.status === "utilizado")
    ) {
      creditoPorInscricao.set(c.origem_inscricao_id, c.status);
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

    const creditoStatus = p.estornado
      ? (creditoPorInscricao.get(p.inscricao_id) ?? null)
      : null;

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

  const ctxPerm = construirContextoPermissaoGrupo(
    auth.dados.usuario,
    auth.dados.membro,
    permissoesGrupo,
  );
  const podeAprovarPix = temPermissaoGestao(ctxPerm, "fin.aprovar_pix");
  const podeContestarEstornar = temPermissaoGestao(
    ctxPerm,
    "fin.contestar_estornar",
  );
  const podeGerenciarCaixa = temPermissaoGestao(ctxPerm, "fin.caixa");
  const podeGerenciarAdm = podeAprovarPix || podeContestarEstornar;

  return jsonOk({
    jogo: {
      ...jogo,
      valor: Number(jogo.valor),
    },
    resumo,
    pagamentos,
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
