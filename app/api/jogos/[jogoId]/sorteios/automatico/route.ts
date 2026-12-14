import { after } from "next/server";
import {
  calcularRodadaAtual,
  podeIniciarSorteioAutomatico,
} from "@/src/domain/cronograma";
import { formatarDataHoraFuso } from "@/src/domain/tempo";
import { calcularLimitesListaGrupo } from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import {
  exigirSessao,
  jsonErro,
  jsonOk,
  obterMembroDoGrupo,
  verificarPermissaoMembro,
} from "@/src/server/guards";
import {
  contarSuplentesElegiveisParaSorteio,
  exigirNenhumaPartidaIniciada,
  gerarESalvarSorteioAutomaticoJogo,
  obterTitularesParaSorteio,
} from "@/src/server/sorteio";

export async function POST(
  request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  const { jogoId } = await context.params;
  const db = getDb();

  let permitirIncompleto = false;
  try {
    const raw = await request.text();
    if (raw.trim()) {
      const body = JSON.parse(raw) as { permitirIncompleto?: unknown };
      permitirIncompleto = Boolean(body?.permitirIncompleto);
    }
  } catch {
    return jsonErro("JSON inválido.", 400, "json_invalido");
  }

  const [jogoRes, sessaoRes] = await Promise.all([
    db
      .from("jogos")
      .select("id, grupo_id, data_hora, status, grupos!inner(fuso, config)")
      .eq("id", jogoId)
      .maybeSingle(),
    exigirSessao(),
  ]);

  if (!sessaoRes.ok) return sessaoRes.resposta;
  const { data: jogo, error } = jogoRes;
  if (error) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const agora = new Date();
  const [membro, travaPartida] = await Promise.all([
    obterMembroDoGrupo(jogo.grupo_id, sessaoRes.dados.id),
    exigirNenhumaPartidaIniciada(jogoId),
  ]);

  const auth = verificarPermissaoMembro(sessaoRes.dados, membro, "fiscal");
  if (!auth.ok) return auth.resposta;
  if (!travaPartida.ok) return travaPartida.resposta;

  const podeLiberarIncompleto =
    auth.dados.usuario.is_superadmin || Boolean(membro?.papel_adm);
  if (permitirIncompleto && !podeLiberarIncompleto) {
    return jsonErro(
      "Apenas ADM ou Superadmin podem liberar sorteio com lista incompleta.",
      403,
      "sem_permissao",
    );
  }

  const grupo = Array.isArray(jogo.grupos) ? jogo.grupos[0] : jogo.grupos;
  const fuso = grupo?.fuso || "America/Sao_Paulo";
  const rodada = calcularRodadaAtual(
    new Date(jogo.data_hora),
    grupo?.config,
    fuso,
  );

  let titularesPreCarregados:
    | Awaited<ReturnType<typeof obterTitularesParaSorteio>>
    | undefined;

  if (
    !auth.dados.usuario.is_superadmin &&
    agora.getTime() < rodada.dataHoraSorteio.getTime()
  ) {
    if (agora.getTime() < rodada.dataHoraPrazoPagamento.getTime()) {
      return jsonErro(
        `O sorteio automático só é liberado às ${rodada.horaSorteioConfigurada} (ou após ${rodada.horaPrazoPagamentoConfigurada} se a lista estiver completa, sem suplentes e com todos pagos).`,
        409,
        "sorteio_antes_horario",
      );
    }

    const limites = calcularLimitesListaGrupo(grupo?.config);
    const [titulares, suplentesElegiveis] = await Promise.all([
      obterTitularesParaSorteio(jogoId),
      contarSuplentesElegiveisParaSorteio(jogoId),
    ]);
    titularesPreCarregados = titulares;
    const titularesIrregulares = titulares.filter(
      (t) => t.status_pagamento !== "pago" && t.status_pagamento !== "local",
    ).length;

    const estadoHorario = podeIniciarSorteioAutomatico({
      agora,
      dataHoraPrazoPagamento: rodada.dataHoraPrazoPagamento,
      dataHoraSorteio: rodada.dataHoraSorteio,
      titularesAtivos: titulares.length,
      vagasTitulares: permitirIncompleto
        ? titulares.length
        : limites.vagasTitulares,
      titularesIrregulares,
      suplentesElegiveis,
    });

    if (!estadoHorario.liberado) {
      const detalhe =
        estadoHorario.motivoBloqueio === "pagamento_pendente"
          ? "há titulares com pagamento pendente ou contestado"
          : estadoHorario.motivoBloqueio === "suplentes_na_fila"
            ? `há ${suplentesElegiveis} suplente(s) na fila aguardando`
            : "a lista titular ainda não está completa";
      return jsonErro(
        `Antes das ${rodada.horaSorteioConfigurada}, o sorteio automático só é liberado após ${rodada.horaPrazoPagamentoConfigurada} sem pendências (${detalhe}; horário padrão: ${formatarDataHoraFuso(rodada.dataHoraSorteio.toISOString(), fuso)}).`,
        409,
        "sorteio_antes_horario",
      );
    }
  }

  const res = await gerarESalvarSorteioAutomaticoJogo({
    jogoId,
    grupoId: jogo.grupo_id,
    grupoConfig: grupo?.config,
    usuarioId: auth.dados.usuario.id,
    origem: "painel_gestao",
    titularesPreCarregados,
    incluirAvaliacao: false,
    permitirIncompleto,
    agendarLog: (tarefa) => {
      try {
        after(async () => {
          try {
            await tarefa();
          } catch (err) {
            console.error("[SORTEIO] Falha ao gravar log em background:", err);
          }
        });
      } catch {
        void tarefa();
      }
    },
  });

  if (!res.ok) {
    return jsonErro(res.erro, res.statusHttp, res.codigo);
  }

  if (
    jogo.status === "aberto" &&
    (agora.getTime() >= rodada.dataHoraFechamentoLista.getTime() ||
      agora.getTime() >= rodada.dataHoraSorteio.getTime())
  ) {
    await db
      .from("jogos")
      .update({ status: "fechado" })
      .eq("id", jogoId)
      .eq("status", "aberto");
  }

  return jsonOk(
    {
      ok: true,
      sorteioId: res.sorteioId,
      versao: res.versao,
      sorteio: { id: res.sorteioId, versao: res.versao },
    },
    201,
  );
}
