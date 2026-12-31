import "server-only";
import { after } from "next/server";
import { executarEmBackground } from "@/src/server/background";
import {
  avaliarFechamentoAutomaticoLista,
  calcularRodadaAtual,
  extrairConfigCronograma,
  TOLERANCIA_ENCERRAMENTO_JOGO_MS,
} from "@/src/domain/cronograma";
import {
  avaliarAquecimentoOuPreAbertura,
  avaliarAvisoListaCompletaDiaJogo,
  avaliarLembretePagamento,
  avaliarLembreteVagasAbertas,
  obterChavePeriodoLocal,
} from "@/src/domain/lembrete-vagas";
import { avaliarPendenciasSetupGrupo } from "@/src/domain/grupo-setup";
import {
  calcularLimitesListaGrupo,
  extrairConfigGrupo,
} from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import { consolidarEstatisticasJogo } from "@/src/server/estatisticas";
import { registrarLog } from "@/src/server/logs";
import { obterContextoPlanoGrupo } from "@/src/server/planos";
import {
  criarAvisoENotificar,
  obterFiscaisEAdmsDoGrupo,
} from "@/src/server/notificacoes";
import { encerrarPartidasExpiradasDoJogo } from "@/src/server/partidas";
import { executarPromocoesERemocoesJogo } from "@/src/server/promocao";
import { gerarESalvarSorteioAutomaticoJogo } from "@/src/server/sorteio";
import {
  BUCKET_COMPROVANTES,
  executarLimpezaComprovantesGrupo,
} from "@/src/server/storage";
import { processarComunicadosAgendados } from "@/src/server/comunicados-agendados";

export interface GrupoTick {
  id: string;
  nome: string;
  fuso: string | null;
  codigo_convite?: string | null;
  config: unknown;
}

export interface JogoTick {
  id: string;
  grupo_id: string;
  data_hora: string;
  valor: number | string;
  status: string;
  aberto_em: string | null;
  aberto_por: string | null;
  motivo_cancelamento?: string | null;
}

export interface ResultadoTickGrupo {
  grupoId: string;
  jogoId: string | null;
  status: string | null;
  abriuAgora: boolean;
  encerrados: number;
  removidosNaoPagos: number;
  suplentesPromovidos: number;
  comprovantesLimpos: number;
  grupo: GrupoTick | null;
  jogo: JogoTick | null;
}

export interface OpcoesTickGrupo {
  /** Força execução das rotinas periódicas (encerramento de antigos, limpeza de comprovantes e retenção 90 dias). */
  forcarManutencao?: boolean;
}

const INTERVALO_MANUTENCAO_MS = 15 * 60 * 1000; // 15 minutos
const ultimaManutencaoPorGrupo = new Map<string, number>();

async function executarManutencaoGrupo(
  grupoId: string,
  fuso: string,
  agora: Date,
  configRaw?: unknown,
): Promise<{ encerrados: number; comprovantesLimpos: number }> {
  const db = getDb();

  const limiteEncerrar = new Date(
    agora.getTime() - TOLERANCIA_ENCERRAMENTO_JOGO_MS,
  ).toISOString();

  const limite90Dias = new Date(
    agora.getTime() - 90 * 24 * 60 * 60 * 1000,
  ).toISOString();

  const retencaoLogsDias =
    extrairConfigGrupo(configRaw).retencao_logs_dias ?? 30;
  const limiteLogs = new Date(
    agora.getTime() - retencaoLogsDias * 24 * 60 * 60 * 1000,
  ).toISOString();

  const [candidatosEncerrarRes, comprovantesLimpos, jogosAntigosRes] =
    await Promise.all([
      db
        .from("jogos")
        .select("id, data_hora, fim_prorrogado_em")
        .eq("grupo_id", grupoId)
        .in("status", ["agendado", "aberto", "fechado", "sorteado"])
        .lt("data_hora", agora.toISOString()),
      executarLimpezaComprovantesGrupo(grupoId, fuso, agora),
      db
        .from("jogos")
        .delete()
        .eq("grupo_id", grupoId)
        .lt("data_hora", limite90Dias)
        .select("id"),
      db
        .from("logs")
        .delete()
        .eq("grupo_id", grupoId)
        .lt("criado_em", limiteLogs),
    ]);

  const candidatos = candidatosEncerrarRes.data ?? [];
  const encerradosIds: string[] = [];

  if (candidatos.length > 0) {
    const { data: partidasAtivas } = await db
      .from("partidas")
      .select("jogo_id")
      .in(
        "jogo_id",
        candidatos.map((j) => j.id as string),
      )
      .in("status", ["em_andamento", "pausada"]);
    const jogosComPartidaAtiva = new Set(
      (partidasAtivas ?? []).map((p) => p.jogo_id as string),
    );

    const cfgCron = extrairConfigCronograma(configRaw);
    const paraEncerrar = candidatos
      .filter((j) => {
        if (jogosComPartidaAtiva.has(j.id as string)) return false;
        if (j.fim_prorrogado_em) {
          return agora.getTime() > new Date(j.fim_prorrogado_em as string).getTime();
        }
        const inicioMs = new Date(j.data_hora as string).getTime();
        if (cfgCron.hora_fim_jogo) {
          const rodadaDoJogo = calcularRodadaAtual(
            new Date(inicioMs),
            configRaw,
            fuso,
          );
          if (
            Math.abs(rodadaDoJogo.dataHoraJogo.getTime() - inicioMs) <
            12 * 60 * 60 * 1000
          ) {
            return agora.getTime() > rodadaDoJogo.dataHoraFimJogo.getTime();
          }
        }
        return agora.getTime() > inicioMs + TOLERANCIA_ENCERRAMENTO_JOGO_MS;
      })
      .map((j) => j.id as string);

    if (paraEncerrar.length > 0) {
      const { data: enc } = await db
        .from("jogos")
        .update({ status: "encerrado" })
        .in("id", paraEncerrar)
        .select("id");
      for (const row of enc ?? []) {
        encerradosIds.push(row.id as string);
      }
    }
  }

  // Mantém referência para evitar lint de variável não usada caso limiteEncerrar não seja usado abaixo
  void limiteEncerrar;

  for (const jogoEncerradoId of encerradosIds) {
    await consolidarEstatisticasJogo(jogoEncerradoId);
  }

  const jogosAntigos = jogosAntigosRes.data;
  if (jogosAntigos && jogosAntigos.length > 0) {
    await registrarLog({
      grupoId,
      acao: "retencao_90_dias_executada",
      entidade: "jogos",
      depois: { jogos_excluidos: jogosAntigos.length },
    });
  }

  return {
    encerrados: encerradosIds.length,
    comprovantesLimpos,
  };
}

/**
 * Executa as ações automáticas de cronograma para um grupo de forma idempotente.
 * Chamada tanto por GET /api/tick (cron externo) quanto antes das rotas de jogo/lista.
 */
export async function executarTickGrupo(
  grupoId: string,
  agora = new Date(),
  opcoes?: OpcoesTickGrupo,
): Promise<ResultadoTickGrupo> {
  const db = getDb();

  const { data: grupo } = await db
    .from("grupos")
    .select("id, nome, fuso, codigo_convite, config, bloqueado")
    .eq("id", grupoId)
    .maybeSingle();

  if (!grupo || grupo.bloqueado) {
    return {
      grupoId,
      jogoId: null,
      status: null,
      abriuAgora: false,
      encerrados: 0,
      removidosNaoPagos: 0,
      suplentesPromovidos: 0,
      comprovantesLimpos: 0,
      grupo: null,
      jogo: null,
    };
  }

  const fuso = grupo.fuso || "America/Sao_Paulo";
  const rodada = calcularRodadaAtual(agora, grupo.config, fuso);
  const dataHoraIso = rodada.dataHoraJogo.toISOString();

  const agoraMs = agora.getTime();
  const ultimaManutencao = ultimaManutencaoPorGrupo.get(grupoId) ?? 0;
  const deveExecutarManutencao =
    Boolean(opcoes?.forcarManutencao) ||
    agoraMs - ultimaManutencao >= INTERVALO_MANUTENCAO_MS;

  if (deveExecutarManutencao) {
    ultimaManutencaoPorGrupo.set(grupoId, agoraMs);
  }

  // Quando não forçado (ex.: leitura de jogo-atual), agenda manutenção em background via after()
  // para não bloquear a navegação do usuário em cold starts serverless.
  const executarManutencaoSincrona = Boolean(opcoes?.forcarManutencao);
  if (deveExecutarManutencao && !executarManutencaoSincrona) {
    try {
      after(async () => {
        try {
          await executarManutencaoGrupo(grupoId, fuso, agora, grupo.config);
        } catch (err) {
          console.error("[TICK] Falha na manutenção em background:", err);
        }
      });
    } catch {
      // Fora de escopo de requisição Next.js, ignora agendamento em background
    }
  }

  // Busca o jogo da rodada atual (e roda manutenção síncrona somente quando forçado via /api/tick)
  const [jogoExistenteRes, manutencao] = await Promise.all([
    db
      .from("jogos")
      .select("id, grupo_id, data_hora, valor, status, aberto_em, aberto_por, motivo_cancelamento")
      .eq("grupo_id", grupoId)
      .eq("data_hora", dataHoraIso)
      .maybeSingle(),
    executarManutencaoSincrona
      ? executarManutencaoGrupo(grupoId, fuso, agora, grupo.config)
      : Promise.resolve({ encerrados: 0, comprovantesLimpos: 0 }),
  ]);

  let jogo: JogoTick | null = (jogoExistenteRes.data as JogoTick | null) ?? null;

  // Garante a existência do jogo da rodada atual somente se ainda não existir
  if (!jogo) {
    await db.from("jogos").upsert(
      {
        grupo_id: grupoId,
        data_hora: dataHoraIso,
        valor: rodada.valor,
        status: "agendado",
      },
      { onConflict: "grupo_id,data_hora", ignoreDuplicates: true },
    );

    const { data: jogoCriado } = await db
      .from("jogos")
      .select("id, grupo_id, data_hora, valor, status, aberto_em, aberto_por, motivo_cancelamento")
      .eq("grupo_id", grupoId)
      .eq("data_hora", dataHoraIso)
      .maybeSingle();

    jogo = (jogoCriado as JogoTick | null) ?? null;
  }

  if (!jogo) {
    return {
      grupoId,
      jogoId: null,
      status: null,
      abriuAgora: false,
      encerrados: manutencao.encerrados,
      removidosNaoPagos: 0,
      suplentesPromovidos: 0,
      comprovantesLimpos: manutencao.comprovantesLimpos,
      grupo,
      jogo: null,
    };
  }

  // Abre a lista automaticamente se chegou no horário de abertura e o jogo ainda está agendado
  // (respeitando bloqueio de assinatura vencida após os 3 dias de carência).
  let abriuAgora = false;
  let statusFinal = jogo.status;

  if (jogo.status === "agendado" && rodada.deveEstarAberto) {
    const ctxPlano = await obterContextoPlanoGrupo(grupo.id);
    const configGrupo = extrairConfigGrupo(grupo.config);
    const setupGrupo = avaliarPendenciasSetupGrupo(configGrupo);
    if (ctxPlano?.situacao.listaBloqueada || !setupGrupo.completo) {
      return {
        grupoId: grupo.id,
        jogoId: jogo.id,
        status: jogo.status,
        abriuAgora: false,
        encerrados: manutencao.encerrados,
        removidosNaoPagos: 0,
        suplentesPromovidos: 0,
        comprovantesLimpos: manutencao.comprovantesLimpos,
        grupo,
        jogo,
      };
    }

    const abertoEm = agora.toISOString();
    const { data: atualizado } = await db
      .from("jogos")
      .update({
        status: "aberto",
        aberto_em: abertoEm,
      })
      .eq("id", jogo.id)
      .eq("status", "agendado")
      .select("id, status, aberto_em")
      .maybeSingle();

    if (atualizado) {
      abriuAgora = true;
      statusFinal = atualizado.status;
      jogo = {
        ...jogo,
        status: atualizado.status,
        aberto_em: atualizado.aberto_em,
      };
      const jogoIdAberto = jogo.id;
      const notificarAbertura = async () => {
        await Promise.all([
          registrarLog({
            grupoId,
            acao: "lista_aberta_automaticamente",
            entidade: "jogos",
            entidadeId: jogoIdAberto,
            antes: { status: "agendado" },
            depois: { status: "aberto" },
          }),
          criarAvisoENotificar({
            grupoId,
            tipo: "lista_aberta",
            texto:
              "⚽ A lista da partida foi liberada! Acesse o app para garantir sua vaga.",
            tituloPush: "Lista aberta!",
            urlPush: `/lista?grupoId=${grupoId}`,
          }),
        ]);
      };

      if (opcoes?.forcarManutencao) {
        await notificarAbertura();
      } else {
        await executarEmBackground("TICK_LISTA_ABERTA", notificarAbertura);
      }
    }
  }

  // Processa remoções por não pagamento (16:00 / 10 min) e promoções de suplentes (até 16:20).
  // Antes do prazo de pagamento, nenhum Pix vence automaticamente (cancelamentos já chamam promoção direto).
  let removidosNaoPagos = 0;
  let suplentesPromovidos = 0;

  const precisaVerificarPromocao =
    Boolean(opcoes?.forcarManutencao) ||
    agoraMs >= rodada.dataHoraPrazoPagamento.getTime();

  if (
    precisaVerificarPromocao &&
    (statusFinal === "aberto" || statusFinal === "fechado")
  ) {
    const resumo = await executarPromocoesERemocoesJogo(jogo.id, agora, {
      jogo: {
        id: jogo.id,
        grupo_id: jogo.grupo_id,
        data_hora: jogo.data_hora,
        status: statusFinal,
      },
      grupo: {
        fuso: grupo.fuso,
        config: grupo.config,
      },
    });
    removidosNaoPagos = resumo.removidos;
    suplentesPromovidos = resumo.promovidos;
  }

  // No horário de fechamento configurado (padrão = hora_sorteio / 16:30), fecha a lista automaticamente
  // apenas uma vez (não refecha se ADM/Fiscal/Superadmin já reabriu a lista manualmente depois do prazo).
  if (
    agoraMs >= rodada.dataHoraFechamentoLista.getTime() &&
    statusFinal === "aberto"
  ) {
    const prazoFechamentoIso = rodada.dataHoraFechamentoLista.toISOString();
    const [{ data: jaFechouAuto }, { data: reabertoDepoisPrazo }] =
      await Promise.all([
        db
          .from("logs")
          .select("criado_em")
          .eq("entidade", "jogos")
          .eq("entidade_id", jogo.id)
          .eq("acao", "lista_fechada_automatico")
          .gte("criado_em", prazoFechamentoIso)
          .order("criado_em", { ascending: false })
          .limit(1)
          .maybeSingle(),
        db
          .from("logs")
          .select("criado_em")
          .eq("entidade", "jogos")
          .eq("entidade_id", jogo.id)
          .eq("acao", "lista_reaberta_manual")
          .gte("criado_em", prazoFechamentoIso)
          .order("criado_em", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

    const avaliacaoFechamento = avaliarFechamentoAutomaticoLista({
      agora,
      statusJogo: statusFinal,
      dataHoraFechamentoLista: rodada.dataHoraFechamentoLista,
      ultimoFechamentoAutoEm: jaFechouAuto?.criado_em
        ? new Date(jaFechouAuto.criado_em)
        : null,
      ultimaReaberturaManualEm: reabertoDepoisPrazo?.criado_em
        ? new Date(reabertoDepoisPrazo.criado_em)
        : null,
    });

    if (avaliacaoFechamento.deveFecharAutomaticamente) {
      const { data: fechadoAuto } = await db
        .from("jogos")
        .update({ status: "fechado" })
        .eq("id", jogo.id)
        .eq("status", "aberto")
        .select("id")
        .maybeSingle();

      if (fechadoAuto) {
        statusFinal = "fechado";
        await registrarLog({
          grupoId,
          usuarioId: null,
          acao: "lista_fechada_automatico",
          entidade: "jogos",
          entidadeId: jogo.id,
          antes: { status: "aberto" },
          depois: { status: "fechado" },
        });
      }
    }
  }

  // No horário de sorteio configurado (padrão 16:30), gera o 1º sorteio automático (aguardando aprovação do ADM ou Fiscal)
  if (
    agoraMs >= rodada.dataHoraSorteio.getTime() &&
    (statusFinal === "aberto" || statusFinal === "fechado")
  ) {

    const { data: sorteioExistente } = await db
      .from("sorteios")
      .select("id")
      .eq("jogo_id", jogo.id)
      .limit(1)
      .maybeSingle();

    if (!sorteioExistente) {
      const gerado = await gerarESalvarSorteioAutomaticoJogo({
        jogoId: jogo.id,
        grupoId,
        grupoConfig: grupo.config,
        usuarioId: null,
        origem: "automatico_16h30",
        incluirAvaliacao: false,
      });

      if (gerado.ok) {
        const notificarSorteio = async () => {
          const fiscaisAdms = await obterFiscaisEAdmsDoGrupo(grupoId);
          await criarAvisoENotificar({
            grupoId,
            tipo: "sorteio_aguardando_aprovacao",
            texto:
              "🎲 Sorteio automático gerado! Acesse Gestão → Sorteio para aprovar ou gerar um novo sorteio.",
            tituloPush: "Sorteio aguardando aprovação",
            urlPush: `/gestao/sorteio?grupoId=${grupoId}`,
            gravarMural: false,
            enviarWhatsappGrupo: false,
            destinatariosUsuarioIds: fiscaisAdms,
          });
        };

        if (opcoes?.forcarManutencao) {
          await notificarSorteio();
        } else {
          await executarEmBackground("TICK_SORTEIO_AUTO", notificarSorteio);
        }
      } else {
        const dataHoraSorteioIso = rodada.dataHoraSorteio.toISOString();
        const { data: jaNotificouBloqueio } = await db
          .from("logs")
          .select("id")
          .eq("entidade", "jogos")
          .eq("entidade_id", jogo.id)
          .eq("acao", "sorteio_automatico_bloqueado")
          .gte("criado_em", dataHoraSorteioIso)
          .limit(1)
          .maybeSingle();

        if (!jaNotificouBloqueio) {
          await registrarLog({
            grupoId,
            usuarioId: null,
            acao: "sorteio_automatico_bloqueado",
            entidade: "jogos",
            entidadeId: jogo.id,
            depois: {
              codigo: gerado.codigo,
              erro: gerado.erro,
              horario_sorteio: rodada.horaSorteioConfigurada,
            },
          });

          const notificarBloqueio = async () => {
            const fiscaisAdms = await obterFiscaisEAdmsDoGrupo(grupoId);
            await criarAvisoENotificar({
              grupoId,
              tipo: "sorteio_automatico_bloqueado",
              texto: `⚠️ O sorteio automático das ${rodada.horaSorteioConfigurada} não foi gerado: ${gerado.erro}`,
              tituloPush: "Sorteio automático não gerado",
              urlPush: `/gestao/sorteio?grupoId=${grupoId}`,
              gravarMural: false,
              enviarWhatsappGrupo: false,
              destinatariosUsuarioIds: fiscaisAdms,
            });
          };

          if (opcoes?.forcarManutencao) {
            await notificarBloqueio();
          } else {
            await executarEmBackground("TICK_SORTEIO_BLOQUEADO", notificarBloqueio);
          }
        }
      }
    }
  }

  // Encerra automaticamente partidas em andamento cujo tempo limite já expirou
  // (somente quando o jogo está aberto ou fechado; jogos agendados/encerrados/cancelados não têm partidas ativas)
  if (statusFinal === "aberto" || statusFinal === "fechado") {
    await encerrarPartidasExpiradasDoJogo(jogo.id, grupoId, grupo.config, agora);
  }

  // Aquecimento na véspera (quinta) ou pré-animação no dia da abertura antes do horário
  if (opcoes?.forcarManutencao && statusFinal === "agendado") {
    const [ultimoAquecRes, ultimoPreAbRes] = await Promise.all([
      db
        .from("avisos")
        .select("criado_em")
        .eq("grupo_id", grupoId)
        .eq("tipo", "aquecimento_vespera")
        .order("criado_em", { ascending: false })
        .limit(1)
        .maybeSingle(),
      db
        .from("avisos")
        .select("criado_em")
        .eq("grupo_id", grupoId)
        .eq("tipo", "pre_abertura_hoje")
        .order("criado_em", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    const avaliacaoPre = avaliarAquecimentoOuPreAbertura({
      agora,
      fuso,
      statusJogo: statusFinal,
      dataHoraAbertura: rodada.dataHoraAbertura,
      ultimoAquecimentoEm: ultimoAquecRes.data?.criado_em
        ? new Date(ultimoAquecRes.data.criado_em)
        : null,
      ultimoPreAberturaEm: ultimoPreAbRes.data?.criado_em
        ? new Date(ultimoPreAbRes.data.criado_em)
        : null,
    });

    if (avaliacaoPre.tipo) {
      const horaAbertura =
        extrairConfigCronograma(grupo.config).hora_abertura;
      const contagemRegressiva =
        avaliacaoPre.marcoPreAbertura === "1h"
          ? "Falta 1 hora"
          : "Faltam 2 horas";
      await criarAvisoENotificar({
        grupoId,
        tipo: avaliacaoPre.tipo,
        tituloPush:
          avaliacaoPre.tipo === "aquecimento_vespera"
            ? `Amanhã abre a lista (${horaAbertura})!`
            : `${contagemRegressiva} para abrir a lista (${horaAbertura})!`,
        texto:
          avaliacaoPre.tipo === "aquecimento_vespera"
            ? `Amanhã às ${horaAbertura} abre a lista!`
            : `⏳ ${contagemRegressiva} para abrir a lista (às ${horaAbertura})!`,
        urlPush: `/lista?grupoId=${grupoId}`,
        variaveisTemplate: {
          hora_abertura: horaAbertura,
          contagem_regressiva: contagemRegressiva,
        },
      });
    }
  }

  // Lembrete automático de vagas abertas, aviso de lista completa e cobrança de pendentes
  if (
    opcoes?.forcarManutencao &&
    (statusFinal === "aberto" || statusFinal === "fechado")
  ) {
    const cfgGrupo = extrairConfigGrupo(grupo.config);
    const aceitaPix =
      Boolean(cfgGrupo.mp_pix_ativo) ||
      (cfgGrupo.formas_pagamento_aceitas ?? ["pix"]).includes("pix");
    const eventoLembreteAtivo =
      statusFinal === "aberto" &&
      cfgGrupo.whatsapp_eventos?.lembrete_vagas !== false;
    const eventoListaCompletaAtivo =
      statusFinal === "aberto" &&
      cfgGrupo.whatsapp_eventos?.lista_completa_dia_jogo !== false;
    const eventoLembretePagamentoAtivo =
      aceitaPix && cfgGrupo.whatsapp_eventos?.lembrete_pagamento !== false;

    if (
      eventoLembreteAtivo ||
      eventoListaCompletaAtivo ||
      eventoLembretePagamentoAtivo
    ) {
      const limitesGrupo = calcularLimitesListaGrupo(cfgGrupo);
      const maxTitulares = limitesGrupo.vagasTitulares;

      const [
        inscRes,
        ultimoLembreteRes,
        ultimoListaCompletaRes,
        ultimoLembretePagamentoRes,
      ] = await Promise.all([
        db
          .from("inscricoes")
          .select(
            "tipo, posicao, criado_em, status_pagamento, eh_convidado, convidado_nome, membro:membros!inscricoes_membro_id_fkey(apelido)",
          )
          .eq("jogo_id", jogo.id)
          .eq("situacao", "ativa"),
        db
          .from("avisos")
          .select("criado_em")
          .eq("grupo_id", grupoId)
          .eq("tipo", "lembrete_vagas")
          .order("criado_em", { ascending: false })
          .limit(5),
        db
          .from("avisos")
          .select("criado_em")
          .eq("grupo_id", grupoId)
          .eq("tipo", "lista_completa_dia_jogo")
          .order("criado_em", { ascending: false })
          .limit(1)
          .maybeSingle(),
        db
          .from("avisos")
          .select("criado_em")
          .eq("grupo_id", grupoId)
          .eq("tipo", "lembrete_pagamento")
          .order("criado_em", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      const inscricoesAtivas = inscRes.data ?? [];
      const titularesAtivos = inscricoesAtivas.filter(
        (i) => i.tipo === "titular",
      );
      const qtdGoleiros = titularesAtivos.filter(
        (i) => i.posicao === "goleiro",
      ).length;

      let ultimaInscricaoEm: Date | null = null;
      for (const item of inscricoesAtivas) {
        if (item.criado_em) {
          const dt = new Date(item.criado_em);
          if (
            !Number.isNaN(dt.getTime()) &&
            (!ultimaInscricaoEm || dt.getTime() > ultimaInscricaoEm.getTime())
          ) {
            ultimaInscricaoEm = dt;
          }
        }
      }

      const abertoEm = jogo.aberto_em ? new Date(jogo.aberto_em) : null;
      const lembretesRecentes = ultimoLembreteRes.data ?? [];
      const ultimoLembreteEm = lembretesRecentes[0]?.criado_em
        ? new Date(lembretesRecentes[0].criado_em)
        : null;
      const dataHojeLocal = obterChavePeriodoLocal(agora, fuso).dataLocal;
      const enviosHoje = lembretesRecentes.filter(
        (item) =>
          obterChavePeriodoLocal(new Date(item.criado_em), fuso).dataLocal ===
          dataHojeLocal,
      ).length;
      const ultimoListaCompletaEm = ultimoListaCompletaRes.data?.criado_em
        ? new Date(ultimoListaCompletaRes.data.criado_em)
        : null;

      if (
        eventoLembreteAtivo &&
        titularesAtivos.length < maxTitulares &&
        cfgGrupo.whatsapp_bot_ativo &&
        cfgGrupo.whatsapp_grupo_jid
      ) {
        const avaliacao = avaliarLembreteVagasAbertas({
          agora,
          fuso,
          statusJogo: statusFinal,
          dataHoraJogo: new Date(jogo.data_hora),
          abertoEm,
          ultimaInscricaoEm,
          titularesAtivos: titularesAtivos.length,
          maxTitulares,
          ultimoLembreteEnviadoEm: ultimoLembreteEm,
          enviosHoje,
          config: cfgGrupo.whatsapp_lembrete_config,
        });

        if (avaliacao.deveEnviar) {
          const goleirosTexto = `${qtdGoleiros}/${limitesGrupo.quantidadeTimes}`;
          await criarAvisoENotificar({
            grupoId,
            tipo: "lembrete_vagas",
            tituloPush: `Ainda há ${avaliacao.vagasRestantes} vaga(s) aberta(s)!`,
            texto: `📢 Ainda temos ${avaliacao.vagasRestantes} vaga(s) aberta(s) para a partida! (${titularesAtivos.length}/${maxTitulares} inscritos · 🧤 ${goleirosTexto} goleiro(s)). Garanta sua vaga na lista!`,
            urlPush: `/lista?grupoId=${grupoId}`,
            variaveisTemplate: {
              vagas: String(avaliacao.vagasRestantes),
              titulares: String(titularesAtivos.length),
              max_titulares: String(maxTitulares),
              goleiros: goleirosTexto,
            },
          });
        }
      } else if (
        eventoListaCompletaAtivo &&
        titularesAtivos.length >= maxTitulares
      ) {
        const avaliacaoCompleta = avaliarAvisoListaCompletaDiaJogo({
          agora,
          fuso,
          statusJogo: statusFinal,
          dataHoraJogo: new Date(jogo.data_hora),
          dataHoraPrazoPagamento: rodada.dataHoraPrazoPagamento,
          titularesAtivos: titularesAtivos.length,
          maxTitulares,
          ultimoAvisoListaCompletaEm: ultimoListaCompletaEm,
          abertoEm,
        });

        if (avaliacaoCompleta.deveEnviar) {
          const horaPrazo = extrairConfigCronograma(grupo.config).hora_prazo_pagamento;
          const ehDiaDoJogo =
            dataHojeLocal ===
            obterChavePeriodoLocal(new Date(jogo.data_hora), fuso).dataLocal;
          await criarAvisoENotificar({
            grupoId,
            tipo: "lista_completa_dia_jogo",
            tituloPush: ehDiaDoJogo
              ? "Lista completa para o jogo de hoje!"
              : "Lista completa! Todas as vagas preenchidas",
            texto: !aceitaPix
              ? ehDiaDoJogo
                ? `✅ Lista completa para o jogo de hoje (${titularesAtivos.length}/${maxTitulares} confirmados)! Pagamento no local na hora da partida.`
                : `✅ Lista completa (${titularesAtivos.length}/${maxTitulares} confirmados)! Os avisos de vagas foram pausados — use !lista ou !times no grupo quando quiser consultar.`
              : ehDiaDoJogo
                ? `✅ Lista completa para o jogo de hoje (${titularesAtivos.length}/${maxTitulares} confirmados)! Caso haja inadimplentes até as ${horaPrazo}, novas vagas poderão ser liberadas para a suplência.`
                : `✅ Lista completa (${titularesAtivos.length}/${maxTitulares} confirmados)! Os avisos de vagas foram pausados — use !lista ou !times no grupo quando quiser consultar. Caso haja desistência ou inadimplência até o prazo (${horaPrazo}), novas vagas serão liberadas.`,
            urlPush: `/lista?grupoId=${grupoId}`,
            variaveisTemplate: {
              titulares: String(titularesAtivos.length),
              max_titulares: String(maxTitulares),
              hora_prazo: horaPrazo,
            },
          });
        }
      }

      if (eventoLembretePagamentoAtivo) {
        const pendentes = titularesAtivos.filter(
          (i) =>
            i.status_pagamento === "pendente" ||
            i.status_pagamento === "contestado",
        );
        const ultimoLembretePagamentoEm = ultimoLembretePagamentoRes.data
          ?.criado_em
          ? new Date(ultimoLembretePagamentoRes.data.criado_em)
          : null;

        const avaliacaoPagamento = avaliarLembretePagamento({
          agora,
          statusJogo: statusFinal,
          dataHoraPrazoPagamento: rodada.dataHoraPrazoPagamento,
          quantidadePendentes: pendentes.length,
          ultimoLembretePagamentoEm,
        });

        if (avaliacaoPagamento.deveEnviar) {
          const horaPrazo = extrairConfigCronograma(
            grupo.config,
          ).hora_prazo_pagamento;
          const jogadoresLista = pendentes
            .map((item) => {
              const membroRaw = Array.isArray(item.membro)
                ? item.membro[0]
                : item.membro;
              const nome = item.eh_convidado
                ? `${item.convidado_nome || "Convidado"} (Convidado)`
                : membroRaw?.apelido || "Jogador";
              return `• ${nome}`;
            })
            .join("\n");

          await criarAvisoENotificar({
            grupoId,
            tipo: "lembrete_pagamento",
            tituloPush: `Prazo do Pix até as ${horaPrazo}!`,
            texto: `💸 Atenção ao pagamento! O prazo vai até as ${horaPrazo}. Ainda estão pendentes (${pendentes.length}):\n${jogadoresLista}`,
            urlPush: `/minha-inscricao?grupoId=${grupoId}`,
            variaveisTemplate: {
              jogadores: jogadoresLista,
              quantidade: String(pendentes.length),
              hora_prazo: horaPrazo,
            },
          });
        }
      }
    }
  }

  return {
    grupoId,
    jogoId: jogo.id,
    status: statusFinal,
    abriuAgora,
    encerrados: manutencao.encerrados,
    removidosNaoPagos,
    suplentesPromovidos,
    comprovantesLimpos: manutencao.comprovantesLimpos,
    grupo,
    jogo,
  };
}

export async function executarTickTodosGrupos(agora = new Date()) {
  const db = getDb();
  const { data: grupos, error } = await db
    .from("grupos")
    .select("id");

  if (error || !grupos) {
    throw new Error("Falha ao listar grupos no tick");
  }

  // Limpa tentativas de login antigas (> 7 dias), feedbacks resolvidos (> 90 dias),
  // logs globais (> 90 dias) e erros muito antigos (> 180 dias)
  const limiteTentativas = new Date(
    agora.getTime() - 7 * 24 * 60 * 60 * 1000,
  ).toISOString();
  const limiteFeedbacks90Dias = new Date(
    agora.getTime() - 90 * 24 * 60 * 60 * 1000,
  ).toISOString();
  const limite180Dias = new Date(
    agora.getTime() - 180 * 24 * 60 * 60 * 1000,
  ).toISOString();

  const [, feedbacksLimpos] = await Promise.all([
    db
      .from("login_tentativas")
      .delete()
      .lt("criado_em", limiteTentativas),
    db
      .from("feedbacks")
      .delete()
      .eq("status", "resolvido")
      .lt("atualizado_em", limiteFeedbacks90Dias)
      .select("print_path"),
    db
      .from("erros_sistema")
      .delete()
      .in("status", ["resolvido", "ignorado"])
      .lt("atualizado_em", limiteFeedbacks90Dias),
    db
      .from("rate_limits")
      .delete()
      .lt("expira_em", agora.toISOString()),
    db
      .from("logs")
      .delete()
      .is("grupo_id", null)
      .lt("criado_em", limiteFeedbacks90Dias),
    db
      .from("erros_sistema")
      .delete()
      .lt("ultimo_visto_em", limite180Dias),
    processarComunicadosAgendados(agora),
  ]);

  const pathsFeedbacks = (feedbacksLimpos.data ?? [])
    .map((f) => f.print_path as string | null)
    .filter((p): p is string => Boolean(p));

  if (pathsFeedbacks.length > 0) {
    await db.storage.from(BUCKET_COMPROVANTES).remove(pathsFeedbacks);
  }

  const TAMANHO_LOTE = 5;
  const resultados: ResultadoTickGrupo[] = [];

  for (let i = 0; i < grupos.length; i += TAMANHO_LOTE) {
    const lote = grupos.slice(i, i + TAMANHO_LOTE);
    const respostas = await Promise.allSettled(
      lote.map((g) => executarTickGrupo(g.id, agora, { forcarManutencao: true })),
    );

    for (const res of respostas) {
      if (res.status === "fulfilled") {
        resultados.push(res.value);
      }
    }
  }

  return resultados;
}
