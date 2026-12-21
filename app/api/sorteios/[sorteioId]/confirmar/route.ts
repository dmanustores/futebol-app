import { after } from "next/server";
import { sanitizarAvaliacaoPorPermissao } from "@/src/domain/sorteio/tipos";
import { formatarDataHoraFuso } from "@/src/domain/tempo";
import { confirmarSorteioSchema } from "@/src/schemas/sorteio";
import { getDb } from "@/src/server/db";
import {
  exigirPermissaoAcao,
  jsonErro,
  jsonOk,
  verificarPermissaoAcaoMembro,
} from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import { criarAvisoENotificar } from "@/src/server/notificacoes";
import {
  avaliarSorteioCompleto,
  exigirNenhumaPartidaIniciada,
  montarResumoTimesParaLog,
} from "@/src/server/sorteio";

/**
 * POST /api/sorteios/[sorteioId]/confirmar
 * PRD 9.8:
 * - Só confirma se todas as regras duras forem atendidas.
 * - Se alerta vermelho de repetição (2 semanas seguidas >= limite), exige justificativa.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ sorteioId: string }> },
) {
  const { sorteioId } = await context.params;

  let body: unknown = {};
  try {
    const text = await request.text();
    if (text) body = JSON.parse(text);
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = confirmarSorteioSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const avaliacao = await avaliarSorteioCompleto(sorteioId);
  if (!avaliacao) return jsonErro("sorteio_nao_encontrado", 404);

  const [auth, travaPartida] = await Promise.all([
    exigirPermissaoAcao(avaliacao.sorteio.grupo_id, "sorteio.gerenciar"),
    exigirNenhumaPartidaIniciada(avaliacao.sorteio.jogo_id),
  ]);
  if (!auth.ok) return auth.resposta;
  if (!travaPartida.ok) return travaPartida.resposta;

  if (!avaliacao.validacaoDura.valido) {
    return jsonErro(
      avaliacao.validacaoDura.violacoes[0]?.mensagem ||
        "O sorteio ainda viola regras obrigatórias.",
      409,
      "regras_duras_violadas",
    );
  }

  const justificativa = parsed.data.justificativaRepeticao?.trim() || null;
  if (
    avaliacao.repeticao.alerta.exigeJustificativa &&
    (!justificativa || justificativa.length < 5)
  ) {
    return jsonErro(
      "Times repetidos nas duas últimas semanas. Informe uma justificativa (mínimo 5 caracteres) para confirmar.",
      409,
      "justificativa_obrigatoria",
    );
  }

  const db = getDb();
  const agora = new Date().toISOString();

  // Marca sorteios anteriores deste jogo como substituídos e busca data/fuso do jogo em paralelo
  const [, jogoRes] = await Promise.all([
    db
      .from("sorteios")
      .update({ status: "substituido" })
      .eq("jogo_id", avaliacao.sorteio.jogo_id)
      .neq("id", sorteioId)
      .in("status", ["confirmado", "desatualizado"]),
    db
      .from("jogos")
      .select("data_hora, grupos!inner(fuso)")
      .eq("id", avaliacao.sorteio.jogo_id)
      .maybeSingle(),
  ]);

  const [resConf] = await Promise.all([
    db
      .from("sorteios")
      .update({
        status: "confirmado",
        justificativa_repeticao: justificativa,
        confirmado_por: auth.dados.usuario.id,
        confirmado_em: agora,
      })
      .eq("id", sorteioId),
    db
      .from("jogos")
      .update({ status: "sorteado" })
      .eq("id", avaliacao.sorteio.jogo_id)
      .in("status", ["aberto", "fechado", "sorteado"]),
  ]);

  if (resConf.error) return jsonErro("falha_banco", 500);

  const timesResumo = montarResumoTimesParaLog(avaliacao.alocacoes);
  const papelAprovador =
    auth.dados.usuario.is_superadmin || auth.dados.membro?.papel_adm
      ? "ADM"
      : "Fiscal";

  const jogoRow = jogoRes.data;
  const grupoRow = jogoRow
    ? Array.isArray(jogoRow.grupos)
      ? jogoRow.grupos[0]
      : jogoRow.grupos
    : null;
  const fuso = grupoRow?.fuso || "America/Sao_Paulo";

  const blocosTimes: string[] = [];
  if (jogoRow?.data_hora) {
    blocosTimes.push(`📅 ${formatarDataHoraFuso(jogoRow.data_hora, fuso)}`);
  }

  const goleirosFixosAloc = avaliacao.alocacoes.filter(
    (a) => a.time === "FIXO",
  );
  if (goleirosFixosAloc.length > 0) {
    blocosTimes.push("", "*Goleiros Fixos (★ Fixo):*");
    for (const g of goleirosFixosAloc) {
      blocosTimes.push(`• ${g.apelido} 🧤 ★ Fixo`);
    }
  }

  for (const letra of ["A", "B", "C", "D"] as const) {
    const jogs = avaliacao.alocacoes
      .filter((a) => a.time === letra)
      .sort((a, b) =>
        a.papel === b.papel ? 0 : a.papel === "goleiro" ? -1 : 1,
      );
    if (jogs.length === 0) continue;

    blocosTimes.push("", `*Time ${letra}:*`);
    for (const j of jogs) {
      blocosTimes.push(
        j.papel === "goleiro" ? `• ${j.apelido} 🧤 (Goleiro)` : `• ${j.apelido}`,
      );
    }
  }

  const blocoTimes = blocosTimes.join("\n").trim();

  const executarPosConfirmacao = async () => {
    await Promise.all([
      registrarLog({
        grupoId: avaliacao.sorteio.grupo_id,
        usuarioId: auth.dados.usuario.id,
        acao: "sorteio_confirmado",
        entidade: "sorteios",
        entidadeId: sorteioId,
        depois: {
          versao: avaliacao.sorteio.versao,
          tipo: avaliacao.sorteio.tipo,
          aprovado_por_papel: papelAprovador,
          indice_repeticao: avaliacao.sorteio.indice_repeticao,
          penalidade_total: avaliacao.sorteio.penalidade_total,
          justificativa_repeticao: justificativa,
          times: timesResumo,
        },
      }),
      criarAvisoENotificar({
        grupoId: avaliacao.sorteio.grupo_id,
        tipo: "times_confirmados",
        texto: `🏆 Times confirmados para a partida!\n${blocoTimes}`,
        tituloPush: "Times sorteados!",
        urlPush: `/times?grupoId=${avaliacao.sorteio.grupo_id}`,
        variaveisTemplate: {
          times: blocoTimes,
        },
      }),
    ]);
  };

  try {
    after(async () => {
      try {
        await executarPosConfirmacao();
      } catch (err) {
        console.error(
          "[SORTEIO] Falha ao gravar log/notificações pós-confirmação:",
          err,
        );
      }
    });
  } catch {
    await executarPosConfirmacao();
  }

  const podeVerEstrelas = verificarPermissaoAcaoMembro(
    auth.dados.usuario,
    auth.dados.membro,
    auth.dados.permissoes,
    "sort.ver_estrelas",
  ).ok;
  const avaliacaoSanitizada = sanitizarAvaliacaoPorPermissao(
    avaliacao,
    podeVerEstrelas,
  );

  return jsonOk({
    ok: true,
    sorteio: {
      ...avaliacaoSanitizada.sorteio,
      status: "confirmado",
      justificativa_repeticao: justificativa,
      confirmado_por: auth.dados.usuario.id,
      confirmado_em: agora,
    },
    alocacoes: avaliacaoSanitizada.alocacoes,
    validacaoDura: avaliacaoSanitizada.validacaoDura,
    penalidades: avaliacaoSanitizada.penalidades,
    repeticao: avaliacaoSanitizada.repeticao,
  });
}
