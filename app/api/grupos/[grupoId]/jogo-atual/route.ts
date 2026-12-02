import { connection } from "next/server";
import { calcularRodadaAtual } from "@/src/domain/cronograma";
import {
  ordenarFilaSuplentes,
  podeJogadorCancelar,
} from "@/src/domain/inscricao";
import { podeTrocarFormaPagamento } from "@/src/domain/pagamento";
import { extrairConfigGrupo } from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";
import { executarTickGrupo } from "@/src/server/tick";

export async function GET(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;
  const incluirLista =
    new URL(request.url).searchParams.get("incluirLista") === "1";

  const auth = await exigirPermissaoGrupo(grupoId, "membro");
  if (!auth.ok) return auth.resposta;

  const agora = new Date();
  const tick = await executarTickGrupo(grupoId, agora);

  const grupo = tick.grupo;
  if (!grupo) return jsonErro("grupo_nao_encontrado", 404);

  const fuso = grupo.fuso || "America/Sao_Paulo";
  const rodada = calcularRodadaAtual(agora, grupo.config, fuso);
  const configGrupo = extrairConfigGrupo(grupo.config);
  const grupoPayload = {
    id: grupo.id,
    nome: grupo.nome,
    fuso,
    chave_pix: configGrupo.chave_pix,
    local_nome: configGrupo.local_nome,
    local_url: configGrupo.local_url,
    local_lat: configGrupo.local_lat,
    local_lng: configGrupo.local_lng,
  };

  if (!tick.jogoId || !tick.jogo) {
    return jsonOk({
      grupo: grupoPayload,
      jogo: null,
      ...(incluirLista
        ? {
            lista: {
              titulares: [],
              suplentes: [],
              naoPagos: [],
              permissoes: { podeRemoverAdm: false },
            },
          }
        : {}),
    });
  }

  const db = getDb();
  const jogo = tick.jogo;
  const membro = auth.dados.membro;
  const podeLiberar =
    auth.dados.usuario.is_superadmin ||
    Boolean(membro?.papel_adm) ||
    Boolean(membro?.papel_fiscal);
  const podeRemoverAdm =
    auth.dados.usuario.is_superadmin || Boolean(membro?.papel_adm);

  if (incluirLista) {
    const { data: inscricoes, error: erroLista } = await db
      .from("inscricoes")
      .select(
        "id, membro_id, tipo, ordem, posicao, situacao, forma_pagamento, status_pagamento, prazo_pagamento, promovido_em, com_advertencia, criado_em, membros!inner(apelido, usuarios!inner(nome))",
      )
      .eq("jogo_id", jogo.id)
      .in("situacao", ["ativa", "removida_nao_pago"])
      .order("ordem", { ascending: true });

    if (erroLista) return jsonErro("falha_banco", 500);

    const todas = (inscricoes ?? []).map((item) => {
      const m = Array.isArray(item.membros) ? item.membros[0] : item.membros;
      const u = Array.isArray(m.usuarios) ? m.usuarios[0] : m.usuarios;
      return {
        id: item.id,
        membro_id: item.membro_id,
        tipo: item.tipo,
        ordem: item.ordem,
        posicao: item.posicao,
        situacao: item.situacao,
        forma_pagamento: item.forma_pagamento,
        status_pagamento: item.status_pagamento,
        prazo_pagamento: item.prazo_pagamento,
        promovido_em: item.promovido_em,
        com_advertencia: Boolean(item.com_advertencia),
        apelido: m.apelido,
        nome: u.nome,
      };
    });

    const titularesLista = todas.filter(
      (i) => i.situacao === "ativa" && i.tipo === "titular",
    );
    const suplentesLista = ordenarFilaSuplentes(
      todas.filter((i) => i.situacao === "ativa" && i.tipo === "suplente"),
    );
    const naoPagosLista = todas.filter(
      (i) => i.situacao === "removida_nao_pago",
    );

    const minhaInscricao = membro
      ? (todas.find(
          (i) => i.situacao === "ativa" && i.membro_id === membro.id,
        ) ?? null)
      : null;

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

    return jsonOk({
      grupo: grupoPayload,
      jogo: {
        ...jogo,
        valor: Number(jogo.valor),
        abertura_prevista: rodada.dataHoraAbertura.toISOString(),
        prazo_pagamento_padrao: rodada.dataHoraPrazoPagamento.toISOString(),
        titulares: titularesLista.length,
        suplentes: suplentesLista.length,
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
      ultimoPagamento: null,
      permissoes: {
        podeLiberar,
        podeInscrever: Boolean(membro && membro.status === "ativo"),
        podeCancelar,
        podeTrocarForma,
      },
      lista: {
        titulares: titularesLista,
        suplentes: suplentesLista,
        naoPagos: naoPagosLista,
        permissoes: {
          podeRemoverAdm,
        },
      },
    });
  }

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

  const minhaInscricao = membro
    ? (lista.find((i) => i.membro_id === membro.id) ?? null)
    : null;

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

  return jsonOk({
    grupo: grupoPayload,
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
