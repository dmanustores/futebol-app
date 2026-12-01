import { connection } from "next/server";
import { calcularRodadaAtual } from "@/src/domain/cronograma";
import { podeJogadorCancelar } from "@/src/domain/inscricao";
import { podeTrocarFormaPagamento } from "@/src/domain/pagamento";
import { extrairConfigGrupo } from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";
import { executarTickGrupo } from "@/src/server/tick";

export async function GET(
  _request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;

  const auth = await exigirPermissaoGrupo(grupoId, "membro");
  if (!auth.ok) return auth.resposta;

  const agora = new Date();
  const tick = await executarTickGrupo(grupoId, agora);

  const db = getDb();
  const { data: grupo } = await db
    .from("grupos")
    .select("id, nome, fuso, config")
    .eq("id", grupoId)
    .maybeSingle();

  if (!grupo) return jsonErro("grupo_nao_encontrado", 404);

  const fuso = grupo.fuso || "America/Sao_Paulo";
  const rodada = calcularRodadaAtual(agora, grupo.config, fuso);

  if (!tick.jogoId) {
    return jsonOk({
      grupo: { id: grupo.id, nome: grupo.nome, fuso },
      jogo: null,
    });
  }

  const { data: jogo, error } = await db
    .from("jogos")
    .select("id, grupo_id, data_hora, valor, status, aberto_em, aberto_por")
    .eq("id", tick.jogoId)
    .single();

  if (error || !jogo) return jsonErro("falha_banco", 500);

  const { data: inscricoesAtivas } = await db
    .from("inscricoes")
    .select(
      "id, membro_id, tipo, ordem, posicao, forma_pagamento, status_pagamento, prazo_pagamento, promovido_em, com_advertencia",
    )
    .eq("jogo_id", jogo.id)
    .eq("situacao", "ativa");

  const lista = inscricoesAtivas ?? [];
  const titulares = lista.filter((i) => i.tipo === "titular").length;
  const suplentes = lista.filter((i) => i.tipo === "suplente").length;

  const membro = auth.dados.membro;
  const minhaInscricao = membro
    ? (lista.find((i) => i.membro_id === membro.id) ?? null)
    : null;

  const podeLiberar =
    auth.dados.usuario.is_superadmin ||
    Boolean(membro?.papel_adm) ||
    Boolean(membro?.papel_fiscal);

  const podeCancelar =
    Boolean(minhaInscricao) &&
    ["aberto", "fechado"].includes(jogo.status) &&
    podeJogadorCancelar(agora, rodada.dataHoraPrazoPagamento);

  const podeTrocarForma = Boolean(
    minhaInscricao &&
      podeTrocarFormaPagamento(
        {
          situacao: "ativa",
          tipo: minhaInscricao.tipo as "titular" | "suplente",
          status_pagamento: minhaInscricao.status_pagamento as
            | "pendente"
            | "pago"
            | "local"
            | "contestado",
          prazo_pagamento: minhaInscricao.prazo_pagamento,
        },
        agora,
        rodada.dataHoraPrazoPagamento,
      ),
  );

  let ultimoPagamento: {
    id: string;
    valor: number;
    codigo_transacao: string;
    data_hora_pix: string;
    contestado: boolean;
    motivo_contestacao: string | null;
    estornado: boolean;
  } | null = null;

  if (minhaInscricao) {
    const { data: pag } = await db
      .from("pagamentos")
      .select(
        "id, valor, codigo_transacao, data_hora_pix, contestado, motivo_contestacao, estornado",
      )
      .eq("inscricao_id", minhaInscricao.id)
      .order("criado_em", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (pag) {
      ultimoPagamento = {
        ...pag,
        valor: Number(pag.valor),
      };
    }
  }

  const configGrupo = extrairConfigGrupo(grupo.config);

  return jsonOk({
    grupo: {
      id: grupo.id,
      nome: grupo.nome,
      fuso,
      chave_pix: configGrupo.chave_pix,
    },
    jogo: {
      ...jogo,
      valor: Number(jogo.valor),
      abertura_prevista: rodada.dataHoraAbertura.toISOString(),
      prazo_pagamento_padrao: rodada.dataHoraPrazoPagamento.toISOString(),
      titulares,
      suplentes,
      vagas_totais: 20,
    },
    membro: membro
      ? {
          id: membro.id,
          apelido: membro.apelido,
          posicao: membro.posicao,
        }
      : null,
    minhaInscricao,
    ultimoPagamento,
    permissoes: {
      podeLiberar,
      podeInscrever: Boolean(membro && membro.status === "ativo"),
      podeCancelar,
      podeTrocarForma,
    },
  });
}
