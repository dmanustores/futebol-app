import { after } from "next/server";
import { substituirJogadorPartidaSchema } from "@/src/schemas/partidas";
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

export async function POST(
  request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  try {
    const { jogoId } = await context.params;
    const db = getDb();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonErro("json_invalido", 400);
    }

    const parsed = substituirJogadorPartidaSchema.safeParse(body);
    if (!parsed.success) {
      return jsonErro(
        parsed.error.issues[0]?.message ?? "dados_invalidos",
        400,
        "validacao",
      );
    }

    const [jogoRes, sessaoRes] = await Promise.all([
      db
        .from("jogos")
        .select("id, grupo_id, status, partidas_encerradas_em")
        .eq("id", jogoId)
        .maybeSingle(),
      exigirSessao(),
    ]);

    if (!sessaoRes.ok) return sessaoRes.resposta;
    const { data: jogo, error: erroJogo } = jogoRes;
    if (erroJogo) return jsonErro("falha_banco", 500);
    if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

    const [membroOperador, permissoesGrupo] = await Promise.all([
      obterMembroDoGrupo(jogo.grupo_id, sessaoRes.dados.id),
      obterPermissoesDoGrupo(jogo.grupo_id),
    ]);

    const auth = verificarPermissaoAcaoMembro(
      sessaoRes.dados,
      membroOperador,
      permissoesGrupo,
      "part.operar",
    );
    if (!auth.ok) return auth.resposta;

    if (jogo.partidas_encerradas_em) {
      return jsonErro(
        "As partidas do dia já foram encerradas.",
        409,
        "dia_encerrado",
      );
    }

    const [partidaAtivaRes, sorteioRes] = await Promise.all([
      db
        .from("partidas")
        .select("id")
        .eq("jogo_id", jogoId)
        .neq("status", "encerrada")
        .limit(1)
        .maybeSingle(),
      db
        .from("sorteios")
        .select("id")
        .eq("jogo_id", jogoId)
        .in("status", ["confirmado", "desatualizado"])
        .order("versao", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (partidaAtivaRes.data) {
      return jsonErro(
        "Finalize ou cancele a partida em andamento antes de substituir um jogador.",
        409,
        "partida_em_andamento",
      );
    }

    const sorteio = sorteioRes.data;
    if (!sorteio) {
      return jsonErro(
        "Nenhum sorteio confirmado encontrado para este jogo.",
        409,
        "sem_sorteio",
      );
    }

    const { time, inscricao_sair_id, modo_entrada, membro_entrar_id, convidado_nome } =
      parsed.data;

    const { data: alocSaida, error: erroAlocSaida } = await db
      .from("sorteio_alocacoes")
      .select("id, inscricao_id, time, papel")
      .eq("sorteio_id", sorteio.id)
      .eq("inscricao_id", inscricao_sair_id)
      .eq("time", time)
      .maybeSingle();

    if (erroAlocSaida) return jsonErro("falha_banco", 500);
    if (!alocSaida) {
      return jsonErro(
        "Jogador selecionado não pertence mais a este time.",
        404,
        "jogador_nao_encontrado",
      );
    }

    const papelSaida =
      alocSaida.papel === "goleiro" ? ("goleiro" as const) : ("linha" as const);

    let inscricaoEntrarId = "";
    let apelidoEntrar = "";

    const { data: maxOrdemRow } = await db
      .from("inscricoes")
      .select("ordem")
      .eq("jogo_id", jogoId)
      .order("ordem", { ascending: false })
      .limit(1)
      .maybeSingle();
    const proximaOrdem = (Number(maxOrdemRow?.ordem) || 0) + 1;

    if (modo_entrada === "membro" && membro_entrar_id) {
      const { data: membroAlvo } = await db
        .from("membros")
        .select("id, apelido, status")
        .eq("id", membro_entrar_id)
        .eq("grupo_id", jogo.grupo_id)
        .eq("status", "ativo")
        .maybeSingle();

      if (!membroAlvo) {
        return jsonErro("Membro não encontrado ou inativo.", 404, "membro_invalido");
      }

      apelidoEntrar = (membroAlvo.apelido as string) || "Membro";

      const { data: inscExistente } = await db
        .from("inscricoes")
        .select("id, tipo")
        .eq("jogo_id", jogoId)
        .eq("membro_id", membroAlvo.id)
        .eq("situacao", "ativa")
        .maybeSingle();

      if (inscExistente) {
        const { data: alocExistente } = await db
          .from("sorteio_alocacoes")
          .select("id, time")
          .eq("sorteio_id", sorteio.id)
          .eq("inscricao_id", inscExistente.id)
          .maybeSingle();

        if (alocExistente) {
          return jsonErro(
            `${apelidoEntrar} já está escalado no Time ${alocExistente.time}.`,
            409,
            "membro_ja_alocado",
          );
        }

        if (inscExistente.tipo !== "titular") {
          await db
            .from("inscricoes")
            .update({ tipo: "titular" })
            .eq("id", inscExistente.id);
        }
        inscricaoEntrarId = inscExistente.id as string;
      } else {
        const { data: novaInsc, error: erroNovaInsc } = await db
          .from("inscricoes")
          .insert({
            jogo_id: jogoId,
            membro_id: membroAlvo.id,
            tipo: "titular",
            ordem: proximaOrdem,
            posicao: papelSaida,
            situacao: "ativa",
            forma_pagamento: "dinheiro",
            status_pagamento: "local",
            tipo_cobranca_aplicada: "avulso",
          })
          .select("id")
          .single();

        if (erroNovaInsc || !novaInsc) {
          return jsonErro("Não foi possível registrar o substituto.", 500, "falha_banco");
        }
        inscricaoEntrarId = novaInsc.id as string;
      }
    } else if (modo_entrada === "convidado" && convidado_nome) {
      apelidoEntrar = convidado_nome.trim();
      let convidadoPorId = membroOperador?.id ?? null;
      if (!convidadoPorId) {
        const { data: fallbackMembro } = await db
          .from("membros")
          .select("id")
          .eq("grupo_id", jogo.grupo_id)
          .eq("status", "ativo")
          .order("papel_adm", { ascending: false })
          .limit(1)
          .maybeSingle();
        convidadoPorId = (fallbackMembro?.id as string | undefined) ?? null;
      }
      if (!convidadoPorId) {
        return jsonErro(
          "Não há membro ativo no grupo para vincular o convidado.",
          409,
          "sem_membro_vinculo",
        );
      }
      const { data: novaInsc, error: erroNovaInsc } = await db
        .from("inscricoes")
        .insert({
          jogo_id: jogoId,
          membro_id: null,
          tipo: "titular",
          ordem: proximaOrdem,
          posicao: papelSaida,
          situacao: "ativa",
          forma_pagamento: "dinheiro",
          status_pagamento: "local",
          eh_convidado: true,
          convidado_nome: apelidoEntrar,
          convidado_por_membro_id: convidadoPorId,
          convidado_estrelas: 3,
          tipo_cobranca_aplicada: "avulso",
        })
        .select("id")
        .single();

      if (erroNovaInsc || !novaInsc) {
        return jsonErro("Não foi possível adicionar o convidado.", 500, "falha_banco");
      }
      inscricaoEntrarId = novaInsc.id as string;
    }

    const { error: erroUpdateAloc } = await db
      .from("sorteio_alocacoes")
      .update({ inscricao_id: inscricaoEntrarId })
      .eq("id", alocSaida.id);

    if (erroUpdateAloc) {
      return jsonErro("Não foi possível concluir a substituição no time.", 500, "falha_banco");
    }

    after(async () => {
      await registrarLog({
        grupoId: jogo.grupo_id,
        usuarioId: auth.dados.usuario.id,
        acao: "substituicao_pre_partida",
        entidade: "sorteio_alocacoes",
        entidadeId: alocSaida.id as string,
        antes: {
          time,
          inscricao_id: inscricao_sair_id,
          papel: papelSaida,
        },
        depois: {
          time,
          inscricao_id: inscricaoEntrarId,
          modo_entrada,
          apelido: apelidoEntrar,
        },
      });
    });

    return jsonOk({
      ok: true,
      time,
      inscricao_saiu_id: inscricao_sair_id,
      inscricao_entrou_id: inscricaoEntrarId,
      apelido_entrou: apelidoEntrar,
    });
  } catch (err) {
    return jsonErro("erro_interno", 500, "erro_interno", err);
  }
}
