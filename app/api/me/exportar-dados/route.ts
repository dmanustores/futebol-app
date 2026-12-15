import { NextResponse } from "next/server";
import {
  montarPacoteExportacaoLgpd,
  nomeArquivoExportacaoLgpd,
} from "@/src/domain/lgpd";
import { verificarRateLimitMemoria } from "@/src/server/auth/ip-rate-limit";
import { executarEmBackground } from "@/src/server/background";
import { getDb } from "@/src/server/db";
import { exigirSessao, jsonErro } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

function extrairNomeGrupo(gruposField: unknown): string | null {
  if (!gruposField) return null;
  const obj = Array.isArray(gruposField) ? gruposField[0] : gruposField;
  if (obj && typeof obj === "object" && "nome" in obj) {
    const nome = (obj as { nome?: unknown }).nome;
    return typeof nome === "string" ? nome : null;
  }
  return null;
}

/**
 * GET /api/me/exportar-dados
 * DSAR (LGPD Art. 18, II e V): exporta em JSON estruturado os dados pessoais do titular autenticado.
 */
export async function GET() {
  const auth = await exigirSessao();
  if (!auth.ok) return auth.resposta;

  const usuario = auth.dados;

  const rl = verificarRateLimitMemoria({
    chave: `exportar-dados:${usuario.id}`,
    maxRequisicoes: 5,
    janelaMs: 15 * 60 * 1000,
  });

  if (!rl.permitido) {
    return jsonErro(
      `Você atingiu o limite temporário de exportações. Tente novamente em ${rl.tentarEmSegundos}s.`,
      429,
      "muitas_requisicoes",
    );
  }

  const db = getDb();

  let usuarioRow: Record<string, unknown> | null = null;
  const usuarioComVersaoRes = await db
    .from("usuarios")
    .select(
      "id, nome, telefone, email, status, aceitou_termo_em, termo_versao, google_id, criado_em",
    )
    .eq("id", usuario.id)
    .maybeSingle();

  if (usuarioComVersaoRes.error) {
    const fallbackUsuarioRes = await db
      .from("usuarios")
      .select(
        "id, nome, telefone, email, status, aceitou_termo_em, google_id, criado_em",
      )
      .eq("id", usuario.id)
      .maybeSingle();

    if (fallbackUsuarioRes.error || !fallbackUsuarioRes.data) {
      return jsonErro("Não foi possível carregar seus dados.", 500, "falha_banco");
    }
    usuarioRow = {
      ...fallbackUsuarioRes.data,
      termo_versao: null,
    };
  } else {
    usuarioRow = usuarioComVersaoRes.data as Record<string, unknown> | null;
  }

  if (!usuarioRow) {
    return jsonErro("Usuário não encontrado.", 404, "usuario_nao_encontrado");
  }

  const [membrosRes, pushRes, feedbacksRes] = await Promise.all([
    db
      .from("membros")
      .select(
        "id, grupo_id, apelido, posicao, status, mostrar_no_ranking, numero_camisa, criado_em, grupos(nome)",
      )
      .eq("usuario_id", usuario.id),
    db
      .from("push_subscriptions")
      .select("id", { count: "exact", head: true })
      .eq("usuario_id", usuario.id),
    db
      .from("feedbacks")
      .select("id, tipo, mensagem, status, criado_em")
      .eq("usuario_id", usuario.id)
      .order("criado_em", { ascending: false })
      .limit(100),
  ]);

  const membrosRaw = (membrosRes.data ?? []) as Array<Record<string, unknown>>;
  const membroIds = membrosRaw.map((m) => m.id as string);

  const [inscricoesRes, creditosRes, estatisticasRes] =
    membroIds.length > 0
      ? await Promise.all([
          db
            .from("inscricoes")
            .select(
              "id, jogo_id, tipo, situacao, forma_pagamento, status_pagamento, presenca, criado_em, jogos(data_hora, status, grupos(nome))",
            )
            .in("membro_id", membroIds)
            .order("criado_em", { ascending: false })
            .limit(200),
          db
            .from("creditos_membros")
            .select("id, valor, status, motivo, criado_em, utilizado_em, grupos(nome)")
            .in("membro_id", membroIds)
            .order("criado_em", { ascending: false })
            .limit(100),
          db
            .from("estatisticas_rodada")
            .select(
              "data_jogo, papel, partidas, vitorias, empates, derrotas, gols, assistencias, gols_sofridos, grupos(nome)",
            )
            .in("membro_id", membroIds)
            .order("data_jogo", { ascending: false })
            .limit(200),
        ])
      : [{ data: [] }, { data: [] }, { data: [] }];

  const inscricoesRaw = (inscricoesRes.data ?? []) as Array<Record<string, unknown>>;
  const inscricaoIds = inscricoesRaw.map((i) => i.id as string);

  const pagamentosRes =
    inscricaoIds.length > 0
      ? await db
          .from("pagamentos")
          .select(
            "id, inscricao_id, valor, codigo_transacao, data_hora_pix, contestado, estornado, criado_em",
          )
          .in("inscricao_id", inscricaoIds)
          .order("criado_em", { ascending: false })
          .limit(200)
      : { data: [] };

  const pacote = montarPacoteExportacaoLgpd({
    geradoEm: new Date().toISOString(),
    usuario: {
      id: usuarioRow.id as string,
      nome: usuarioRow.nome as string,
      telefone: usuarioRow.telefone as string,
      email: (usuarioRow.email as string | null) ?? null,
      status: usuarioRow.status as string,
      aceitou_termo_em: (usuarioRow.aceitou_termo_em as string | null) ?? null,
      termo_versao: (usuarioRow.termo_versao as string | null) ?? null,
      google_vinculado: Boolean(usuarioRow.google_id),
      criado_em: usuarioRow.criado_em as string,
    },
    vinculos: membrosRaw.map((m) => ({
      id: m.id as string,
      grupo_id: m.grupo_id as string,
      grupo_nome: extrairNomeGrupo(m.grupos),
      apelido: m.apelido as string,
      posicao: m.posicao as string,
      status: m.status as string,
      mostrar_no_ranking:
        typeof m.mostrar_no_ranking === "boolean" ? m.mostrar_no_ranking : true,
      numero_camisa:
        typeof m.numero_camisa === "number" ? m.numero_camisa : null,
      criado_em: m.criado_em as string,
    })),
    inscricoes: inscricoesRaw.map((i) => {
      const jogo = Array.isArray(i.jogos) ? i.jogos[0] : i.jogos;
      const jogoObj =
        jogo && typeof jogo === "object"
          ? (jogo as Record<string, unknown>)
          : null;

      return {
        id: i.id as string,
        jogo_id: i.jogo_id as string,
        grupo_nome: extrairNomeGrupo(jogoObj?.grupos),
        data_jogo: (jogoObj?.data_hora as string | null) ?? null,
        status_jogo: (jogoObj?.status as string | null) ?? null,
        tipo: i.tipo as string,
        situacao: i.situacao as string,
        forma_pagamento: i.forma_pagamento as string,
        status_pagamento: i.status_pagamento as string,
        presenca: (i.presenca as string | null) ?? null,
        criado_em: i.criado_em as string,
      };
    }),
    pagamentos: ((pagamentosRes.data ?? []) as Array<Record<string, unknown>>).map(
      (p) => ({
        id: p.id as string,
        inscricao_id: p.inscricao_id as string,
        valor: Number(p.valor),
        codigo_transacao: p.codigo_transacao as string,
        data_hora_pix: p.data_hora_pix as string,
        contestado: Boolean(p.contestado),
        estornado: Boolean(p.estornado),
        criado_em: p.criado_em as string,
      }),
    ),
    creditos: ((creditosRes.data ?? []) as Array<Record<string, unknown>>).map(
      (c) => ({
        id: c.id as string,
        grupo_nome: extrairNomeGrupo(c.grupos),
        valor: Number(c.valor),
        status: c.status as string,
        motivo: c.motivo as string,
        criado_em: c.criado_em as string,
        utilizado_em: (c.utilizado_em as string | null) ?? null,
      }),
    ),
    estatisticas: ((estatisticasRes.data ?? []) as Array<Record<string, unknown>>).map(
      (e) => ({
        grupo_nome: extrairNomeGrupo(e.grupos),
        data_jogo: e.data_jogo as string,
        posicao: e.papel as string,
        partidas: Number(e.partidas),
        vitorias: Number(e.vitorias),
        empates: Number(e.empates),
        derrotas: Number(e.derrotas),
        gols: Number(e.gols),
        assistencias: Number(e.assistencias),
        gols_sofridos: Number(e.gols_sofridos),
      }),
    ),
    feedbacks: ((feedbacksRes.data ?? []) as Array<Record<string, unknown>>).map(
      (f) => ({
        id: f.id as string,
        tipo: f.tipo as string,
        mensagem: f.mensagem as string,
        status: f.status as string,
        criado_em: f.criado_em as string,
      }),
    ),
    dispositivosPushAtivos: pushRes.count ?? 0,
  });

  await executarEmBackground("DSAR", async () => {
    await registrarLog({
      usuarioId: usuario.id,
      acao: "dados_exportados_lgpd",
      entidade: "usuarios",
      entidadeId: usuario.id,
    });
  });

  return new NextResponse(JSON.stringify(pacote, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nomeArquivoExportacaoLgpd()}"`,
      "Cache-Control": "no-store",
    },
  });
}
