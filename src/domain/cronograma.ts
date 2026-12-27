import {
  criarDataNoFuso,
  obterPartesNoFuso,
  parseHoraMinuto,
  somarDiasCivis,
} from "./tempo.ts";

export const TOLERANCIA_ENCERRAMENTO_JOGO_MS = 2 * 60 * 60 * 1000;

export interface ConfigCronograma {
  dia_jogo: number; // 0..6 (padrão 1 = segunda)
  hora_jogo: string; // HH:MM (padrão 19:00)
  hora_fim_jogo?: string; // HH:MM no dia do jogo (padrão = +2h do início)
  dias_abertura_lista?: number; // 3..7 dias antes do jogo (padrão 3)
  dia_abertura: number; // 0..6 (padrão 5 = sexta)
  hora_abertura: string; // HH:MM (padrão 11:00)
  hora_prazo_pagamento: string; // HH:MM no dia do jogo (padrão 16:00)
  hora_limite_promocao: string; // HH:MM no dia do jogo (padrão 16:20)
  hora_fechamento_lista: string; // HH:MM no dia do jogo (padrão = hora_sorteio)
  hora_sorteio: string; // HH:MM no dia do jogo (padrão 16:30)
  janela_suplente_minutos: number; // padrão 10
  valor: number; // padrão 13.00
}

export interface RodadaCalculada {
  dataHoraJogo: Date;
  dataHoraFimJogo: Date;
  dataHoraAbertura: Date;
  dataHoraPrazoPagamento: Date;
  dataHoraLimitePromocao: Date;
  dataHoraFechamentoLista: Date;
  dataHoraSorteio: Date;
  horaFimJogoConfigurada: string;
  horaPrazoPagamentoConfigurada: string;
  horaFechamentoListaConfigurada: string;
  horaSorteioConfigurada: string;
  janelaSuplenteMinutos: number;
  deveEstarAberto: boolean;
  sorteioAutomaticoLiberado: boolean;
  valor: number;
}

export function extrairConfigCronograma(raw: unknown): ConfigCronograma {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  const diaJogo =
    typeof obj.dia_jogo === "number" &&
    Number.isInteger(obj.dia_jogo) &&
    obj.dia_jogo >= 0 &&
    obj.dia_jogo <= 6
      ? obj.dia_jogo
      : 1; // Segunda-feira

  const horaJogo =
    typeof obj.hora_jogo === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(obj.hora_jogo.trim())
      ? obj.hora_jogo.trim()
      : "19:00";

  // Padrão: abertura 3 dias antes do jogo (ex.: segunda -> sexta) às 11:00
  const diasAberturaLista =
    typeof obj.dias_abertura_lista === "number" &&
    Number.isInteger(obj.dias_abertura_lista) &&
    obj.dias_abertura_lista >= 3 &&
    obj.dias_abertura_lista <= 7
      ? obj.dias_abertura_lista
      : undefined;

  const diaAberturaPadrao =
    diasAberturaLista !== undefined
      ? (diaJogo - diasAberturaLista + 7) % 7
      : (diaJogo + 4) % 7;
  const diaAbertura =
    diasAberturaLista !== undefined
      ? diaAberturaPadrao
      : typeof obj.dia_abertura === "number" &&
          Number.isInteger(obj.dia_abertura) &&
          obj.dia_abertura >= 0 &&
          obj.dia_abertura <= 6
        ? obj.dia_abertura
        : diaAberturaPadrao;

  const horaAbertura =
    typeof obj.hora_abertura === "string" &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(obj.hora_abertura.trim())
      ? obj.hora_abertura.trim()
      : "11:00";

  const horaPrazoPagamento =
    typeof obj.hora_prazo_pagamento === "string" &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(obj.hora_prazo_pagamento.trim())
      ? obj.hora_prazo_pagamento.trim()
      : "16:00";

  const horaSorteio =
    typeof obj.hora_sorteio === "string" &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(obj.hora_sorteio.trim())
      ? obj.hora_sorteio.trim()
      : "16:30";

  const horaFechamentoLista =
    typeof obj.hora_fechamento_lista === "string" &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(obj.hora_fechamento_lista.trim())
      ? obj.hora_fechamento_lista.trim()
      : horaSorteio;

  const horaLimitePromocao =
    typeof obj.hora_limite_promocao === "string" &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(obj.hora_limite_promocao.trim())
      ? obj.hora_limite_promocao.trim()
      : horaFechamentoLista;

  const janelaSuplenteMinutos =
    typeof obj.janela_suplente_minutos === "number" &&
    Number.isInteger(obj.janela_suplente_minutos) &&
    obj.janela_suplente_minutos >= 1 &&
    obj.janela_suplente_minutos <= 60
      ? obj.janela_suplente_minutos
      : 10;

  const valor =
    typeof obj.valor === "number" && Number.isFinite(obj.valor) && obj.valor >= 0
      ? Number(obj.valor.toFixed(2))
      : 13;

  const horaFimJogo =
    typeof obj.hora_fim_jogo === "string" &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(obj.hora_fim_jogo.trim())
      ? obj.hora_fim_jogo.trim()
      : undefined;

  return {
    dia_jogo: diaJogo,
    hora_jogo: horaJogo,
    hora_fim_jogo: horaFimJogo,
    dias_abertura_lista: diasAberturaLista,
    dia_abertura: diaAbertura,
    hora_abertura: horaAbertura,
    hora_prazo_pagamento: horaPrazoPagamento,
    hora_limite_promocao: horaLimitePromocao,
    hora_fechamento_lista: horaFechamentoLista,
    hora_sorteio: horaSorteio,
    janela_suplente_minutos: janelaSuplenteMinutos,
    valor,
  };
}

/**
 * Calcula a rodada atual/próxima do grupo no fuso configurado.
 * Mantém o jogo do dia como "atual" até 2 horas após o horário de início.
 */
export function calcularRodadaAtual(
  agora: Date,
  configRaw: unknown,
  fuso = "America/Sao_Paulo",
): RodadaCalculada {
  const cfg = extrairConfigCronograma(configRaw);
  const pAgora = obterPartesNoFuso(agora, fuso);
  const { hora: hJogo, minuto: mJogo } = parseHoraMinuto(cfg.hora_jogo, 19, 0);
  const { hora: hAbertura, minuto: mAbertura } = parseHoraMinuto(
    cfg.hora_abertura,
    11,
    0,
  );
  const { hora: hPrazo, minuto: mPrazo } = parseHoraMinuto(
    cfg.hora_prazo_pagamento,
    16,
    0,
  );

  // Quantos dias faltam até o próximo dia_jogo (0..6)
  let diasAteJogo = (cfg.dia_jogo - pAgora.diaSemana + 7) % 7;
  let dataCivilJogo = somarDiasCivis(
    pAgora.ano,
    pAgora.mes,
    pAgora.dia,
    diasAteJogo,
  );
  let dataHoraJogo = criarDataNoFuso(
    dataCivilJogo.ano,
    dataCivilJogo.mes,
    dataCivilJogo.dia,
    hJogo,
    mJogo,
    fuso,
  );

  const calcularFimNoDia = (
    civil: { ano: number; mes: number; dia: number },
    inicioJogo: Date,
  ): { dataHoraFim: Date; horaStr: string } => {
    if (cfg.hora_fim_jogo) {
      const { hora: hFim, minuto: mFim } = parseHoraMinuto(
        cfg.hora_fim_jogo,
        21,
        0,
      );
      const cand = criarDataNoFuso(
        civil.ano,
        civil.mes,
        civil.dia,
        hFim,
        mFim,
        fuso,
      );
      if (cand.getTime() > inicioJogo.getTime()) {
        return { dataHoraFim: cand, horaStr: cfg.hora_fim_jogo };
      }
    }
    const padrao = new Date(
      inicioJogo.getTime() + TOLERANCIA_ENCERRAMENTO_JOGO_MS,
    );
    const pFim = obterPartesNoFuso(padrao, fuso);
    const horaStr = `${String(pFim.hora).padStart(2, "0")}:${String(pFim.minuto).padStart(2, "0")}`;
    return { dataHoraFim: padrao, horaStr };
  };

  let fimCalculado = calcularFimNoDia(dataCivilJogo, dataHoraJogo);

  // Se o jogo de hoje já passou do término configurado, avança para a próxima semana
  if (agora.getTime() > fimCalculado.dataHoraFim.getTime()) {
    diasAteJogo += 7;
    dataCivilJogo = somarDiasCivis(
      pAgora.ano,
      pAgora.mes,
      pAgora.dia,
      diasAteJogo,
    );
    dataHoraJogo = criarDataNoFuso(
      dataCivilJogo.ano,
      dataCivilJogo.mes,
      dataCivilJogo.dia,
      hJogo,
      mJogo,
      fuso,
    );
    fimCalculado = calcularFimNoDia(dataCivilJogo, dataHoraJogo);
  }

  // Abertura: usa dias_abertura_lista (3..7) quando definido, ou o dia_abertura anterior ao jogo
  let diasAntesAbertura =
    typeof cfg.dias_abertura_lista === "number"
      ? cfg.dias_abertura_lista
      : (cfg.dia_jogo - cfg.dia_abertura + 7) % 7;
  if (diasAntesAbertura === 0) {
    // Se abre no mesmo dia do jogo, garante que seja antes da hora do jogo (senão 7 dias antes)
    const mesmoDiaAbertura = criarDataNoFuso(
      dataCivilJogo.ano,
      dataCivilJogo.mes,
      dataCivilJogo.dia,
      hAbertura,
      mAbertura,
      fuso,
    );
    if (mesmoDiaAbertura.getTime() >= dataHoraJogo.getTime()) {
      diasAntesAbertura = 7;
    }
  }

  const dataCivilAbertura = somarDiasCivis(
    dataCivilJogo.ano,
    dataCivilJogo.mes,
    dataCivilJogo.dia,
    -diasAntesAbertura,
  );
  const dataHoraAbertura = criarDataNoFuso(
    dataCivilAbertura.ano,
    dataCivilAbertura.mes,
    dataCivilAbertura.dia,
    hAbertura,
    mAbertura,
    fuso,
  );

  const dataHoraPrazoPagamento = criarDataNoFuso(
    dataCivilJogo.ano,
    dataCivilJogo.mes,
    dataCivilJogo.dia,
    hPrazo,
    mPrazo,
    fuso,
  );

  const { hora: hLimiteProm, minuto: mLimiteProm } = parseHoraMinuto(
    cfg.hora_limite_promocao,
    16,
    20,
  );
  const dataHoraLimitePromocao = criarDataNoFuso(
    dataCivilJogo.ano,
    dataCivilJogo.mes,
    dataCivilJogo.dia,
    hLimiteProm,
    mLimiteProm,
    fuso,
  );

  const { hora: hFechamento, minuto: mFechamento } = parseHoraMinuto(
    cfg.hora_fechamento_lista,
    16,
    30,
  );
  const dataHoraFechamentoLista = criarDataNoFuso(
    dataCivilJogo.ano,
    dataCivilJogo.mes,
    dataCivilJogo.dia,
    hFechamento,
    mFechamento,
    fuso,
  );

  const { hora: hSorteio, minuto: mSorteio } = parseHoraMinuto(
    cfg.hora_sorteio,
    16,
    30,
  );
  const dataHoraSorteio = criarDataNoFuso(
    dataCivilJogo.ano,
    dataCivilJogo.mes,
    dataCivilJogo.dia,
    hSorteio,
    mSorteio,
    fuso,
  );

  const deveEstarAberto =
    agora.getTime() >= dataHoraAbertura.getTime() &&
    agora.getTime() < dataHoraJogo.getTime();

  const sorteioAutomaticoLiberado =
    agora.getTime() >= dataHoraSorteio.getTime();

  return {
    dataHoraJogo,
    dataHoraFimJogo: fimCalculado.dataHoraFim,
    dataHoraAbertura,
    dataHoraPrazoPagamento,
    dataHoraLimitePromocao,
    dataHoraFechamentoLista,
    dataHoraSorteio,
    horaFimJogoConfigurada: fimCalculado.horaStr,
    horaPrazoPagamentoConfigurada: cfg.hora_prazo_pagamento,
    horaFechamentoListaConfigurada: cfg.hora_fechamento_lista,
    horaSorteioConfigurada: cfg.hora_sorteio,
    janelaSuplenteMinutos: cfg.janela_suplente_minutos,
    deveEstarAberto,
    sorteioAutomaticoLiberado,
    valor: cfg.valor,
  };
}

/**
 * Permite ao ADM/Fiscal escolher iniciar o sorteio antes da hora automática (ex.: 16:30)
 * logo após o prazo de pagamento (ex.: 16:00), desde que a lista titular esteja completa,
 * sem pagamentos pendentes/contestados e sem suplentes elegíveis aguardando na fila.
 */
export function podeIniciarSorteioAutomatico(params: {
  agora: Date;
  aceitaPix?: boolean;
  dataHoraPrazoPagamento: Date;
  dataHoraSorteio: Date;
  titularesAtivos: number;
  vagasTitulares: number;
  titularesIrregulares: number;
  suplentesElegiveis: number;
}): {
  liberado: boolean;
  antecipado: boolean;
  motivoBloqueio?:
    | "antes_prazo_pagamento"
    | "lista_incompleta"
    | "pagamento_pendente"
    | "suplentes_na_fila";
} {
  const agoraMs = params.agora.getTime();
  const aceitaPix = params.aceitaPix !== false;
  if (agoraMs >= params.dataHoraSorteio.getTime()) {
    return { liberado: true, antecipado: false };
  }
  if (aceitaPix && agoraMs < params.dataHoraPrazoPagamento.getTime()) {
    return {
      liberado: false,
      antecipado: false,
      motivoBloqueio: "antes_prazo_pagamento",
    };
  }
  if (params.titularesAtivos !== params.vagasTitulares) {
    return {
      liberado: false,
      antecipado: false,
      motivoBloqueio: "lista_incompleta",
    };
  }
  if (params.titularesIrregulares > 0) {
    return {
      liberado: false,
      antecipado: false,
      motivoBloqueio: "pagamento_pendente",
    };
  }
  if (params.suplentesElegiveis > 0) {
    return {
      liberado: false,
      antecipado: false,
      motivoBloqueio: "suplentes_na_fila",
    };
  }
  return { liberado: true, antecipado: true };
}

export type CampoHorarioGrupo =
  | "hora_prazo_pagamento"
  | "hora_fechamento_lista"
  | "hora_sorteio"
  | "hora_jogo"
  | "hora_fim_jogo";

export interface ErroValidacaoHorario {
  campo: CampoHorarioGrupo;
  mensagem: string;
}

/**
 * Valida a consistência cronológica dos horários no dia do jogo:
 * - Com Pix ativo: hora_prazo_pagamento < hora_fechamento_lista <= hora_sorteio (< hora_jogo, se informada).
 * - Sem Pix ativo: hora_fechamento_lista <= hora_sorteio (< hora_jogo, se informada).
 * - Se hora_fim_jogo e hora_jogo forem informadas: hora_fim_jogo > hora_jogo.
 */
export function validarRegrasHorariosGrupo(params: {
  aceitaPix: boolean;
  horaPrazoPagamento?: string | null;
  horaFechamentoLista?: string | null;
  horaSorteio?: string | null;
  horaJogo?: string | null;
  horaFimJogo?: string | null;
}): { valido: boolean; erros: ErroValidacaoHorario[] } {
  const regexHora = /^([01]\d|2[0-3]):[0-5]\d$/;
  const erros: ErroValidacaoHorario[] = [];

  const horaSorteio =
    params.horaSorteio && regexHora.test(params.horaSorteio.trim())
      ? params.horaSorteio.trim()
      : "16:30";
  const horaFechamento =
    params.horaFechamentoLista &&
    regexHora.test(params.horaFechamentoLista.trim())
      ? params.horaFechamentoLista.trim()
      : horaSorteio;
  const horaPrazo =
    params.horaPrazoPagamento && regexHora.test(params.horaPrazoPagamento.trim())
      ? params.horaPrazoPagamento.trim()
      : "16:00";
  const horaJogo =
    params.horaJogo && regexHora.test(params.horaJogo.trim())
      ? params.horaJogo.trim()
      : null;
  const horaFimJogo =
    params.horaFimJogo && regexHora.test(params.horaFimJogo.trim())
      ? params.horaFimJogo.trim()
      : null;

  if (horaFechamento > horaSorteio) {
    erros.push({
      campo: "hora_fechamento_lista",
      mensagem: `O fechamento da lista (${horaFechamento}) não pode ser após o horário do sorteio (${horaSorteio}).`,
    });
  }

  if (params.aceitaPix) {
    if (horaPrazo >= horaFechamento) {
      erros.push({
        campo: "hora_prazo_pagamento",
        mensagem: `O limite do Pix (${horaPrazo}) deve ser anterior ao fechamento da lista (${horaFechamento}).`,
      });
    } else if (horaPrazo >= horaSorteio) {
      erros.push({
        campo: "hora_prazo_pagamento",
        mensagem: `O limite do Pix (${horaPrazo}) deve ser anterior ao horário do sorteio (${horaSorteio}).`,
      });
    }
  }

  if (horaJogo) {
    if (horaSorteio >= horaJogo) {
      erros.push({
        campo: "hora_sorteio",
        mensagem: `O horário do sorteio (${horaSorteio}) deve ser anterior ao horário do jogo (${horaJogo}).`,
      });
    }
    if (horaFechamento >= horaJogo) {
      erros.push({
        campo: "hora_fechamento_lista",
        mensagem: `O fechamento da lista (${horaFechamento}) deve ser anterior ao horário do jogo (${horaJogo}).`,
      });
    }
    if (params.aceitaPix && horaPrazo >= horaJogo) {
      erros.push({
        campo: "hora_prazo_pagamento",
        mensagem: `O limite do Pix (${horaPrazo}) deve ser anterior ao horário do jogo (${horaJogo}).`,
      });
    }
    if (horaFimJogo && horaFimJogo <= horaJogo) {
      erros.push({
        campo: "hora_fim_jogo",
        mensagem: `O término do jogo (${horaFimJogo}) deve ser posterior ao início do jogo (${horaJogo}).`,
      });
    }
  }

  return { valido: erros.length === 0, erros };
}

export type ReferenciaAjusteHorario =
  | "dados"
  | "financeiro"
  | "lista"
  | "auto";

export interface CampoHorarioAlterado {
  campo: CampoHorarioGrupo;
  label: string;
  anterior: string;
  sugerido: string;
}

export interface ResultadoSugestaoHorarios {
  precisaAjuste: boolean;
  impossivelMesmoDia: boolean;
  mensagemOriginal: string | null;
  valoresSugeridos: {
    hora_prazo_pagamento: string;
    hora_fechamento_lista: string;
    hora_sorteio: string;
    hora_jogo: string;
    hora_fim_jogo: string;
  };
  camposAlterados: CampoHorarioAlterado[];
}

function hhmmParaMinutos(valor?: string | null): number | null {
  if (!valor) return null;
  const trimmed = valor.trim();
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(trimmed)) return null;
  const { hora, minuto } = parseHoraMinuto(trimmed, 0, 0);
  return hora * 60 + minuto;
}

function minutosParaHhmm(minutos: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(minutos)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

const LABELS_HORARIO: Record<CampoHorarioGrupo, string> = {
  hora_prazo_pagamento: "Limite do Pix",
  hora_fechamento_lista: "Fechamento da lista",
  hora_sorteio: "Horário do sorteio",
  hora_jogo: "Horário do jogo",
  hora_fim_jogo: "Término do jogo",
};

/**
 * Quando uma alteração de horário entra em conflito com outra etapa do mesmo dia,
 * calcula uma sugestão compatível preservando ao máximo os intervalos originais
 * (`Pix < fechamento <= sorteio < jogo < término`).
 */
export function sugerirAjusteHorariosGrupo(params: {
  aceitaPix: boolean;
  horaPrazoPagamento?: string | null;
  horaFechamentoLista?: string | null;
  horaSorteio?: string | null;
  horaJogo?: string | null;
  horaJogoAnterior?: string | null;
  horaFimJogo?: string | null;
  horaFimJogoAnterior?: string | null;
  referencia?: ReferenciaAjusteHorario;
}): ResultadoSugestaoHorarios {
  const minSorteioAtual = hhmmParaMinutos(params.horaSorteio) ?? 16 * 60 + 30;
  const minFechAtual =
    hhmmParaMinutos(params.horaFechamentoLista) ?? minSorteioAtual;
  const minPrazoAtual = hhmmParaMinutos(params.horaPrazoPagamento) ?? 16 * 60;
  const minJogoAtual = hhmmParaMinutos(params.horaJogo);
  const minFimAtual = hhmmParaMinutos(params.horaFimJogo);
  const minJogoAnt = hhmmParaMinutos(params.horaJogoAnterior);
  const minFimAnt = hhmmParaMinutos(params.horaFimJogoAnterior);

  const originais = {
    hora_prazo_pagamento: minutosParaHhmm(minPrazoAtual),
    hora_fechamento_lista: minutosParaHhmm(minFechAtual),
    hora_sorteio: minutosParaHhmm(minSorteioAtual),
    hora_jogo: minJogoAtual !== null ? minutosParaHhmm(minJogoAtual) : "",
    hora_fim_jogo: minFimAtual !== null ? minutosParaHhmm(minFimAtual) : "",
  };

  const validacaoAtual = validarRegrasHorariosGrupo({
    aceitaPix: params.aceitaPix,
    horaPrazoPagamento: originais.hora_prazo_pagamento,
    horaFechamentoLista: originais.hora_fechamento_lista,
    horaSorteio: originais.hora_sorteio,
    horaJogo: originais.hora_jogo || null,
    horaFimJogo: originais.hora_fim_jogo || null,
  });

  if (validacaoAtual.valido) {
    return {
      precisaAjuste: false,
      impossivelMesmoDia: false,
      mensagemOriginal: null,
      valoresSugeridos: originais,
      camposAlterados: [],
    };
  }

  const mensagemOriginal = validacaoAtual.erros[0]?.mensagem ?? null;
  const referencia = params.referencia ?? "auto";
  const conflitoComJogo =
    minJogoAtual !== null &&
    (minSorteioAtual >= minJogoAtual ||
      minFechAtual >= minJogoAtual ||
      (params.aceitaPix && minPrazoAtual >= minJogoAtual) ||
      (minFimAtual !== null && minFimAtual <= minJogoAtual));

  const modoEfetivo: "dados" | "financeiro" | "lista" =
    referencia === "auto"
      ? conflitoComJogo
        ? "dados"
        : "lista"
      : referencia;

  let novoPrazo = minPrazoAtual;
  let novoFech = minFechAtual;
  let novoSorteio = minSorteioAtual;
  let novoJogo = minJogoAtual;
  let novoFim = minFimAtual;

  if (modoEfetivo === "dados" && novoJogo !== null) {
    const minParaJogo = params.aceitaPix ? 2 : 1;
    if (novoJogo < minParaJogo) {
      return {
        precisaAjuste: true,
        impossivelMesmoDia: true,
        mensagemOriginal,
        valoresSugeridos: originais,
        camposAlterados: [],
      };
    }

    const gapJogoSorteio =
      minJogoAnt !== null && minJogoAnt > minSorteioAtual
        ? minJogoAnt - minSorteioAtual
        : 150;
    const gapSorteioFech =
      minFechAtual <= minSorteioAtual ? minSorteioAtual - minFechAtual : 0;
    const gapFechPrazo =
      params.aceitaPix && minPrazoAtual < minFechAtual
        ? minFechAtual - minPrazoAtual
        : 30;

    if (
      novoSorteio >= novoJogo ||
      (params.aceitaPix && novoSorteio < 1)
    ) {
      const pisoSorteio = params.aceitaPix ? 1 : 0;
      const gapEfetivo =
        novoJogo - gapJogoSorteio >= pisoSorteio
          ? gapJogoSorteio
          : Math.max(1, Math.floor(novoJogo / 2));
      novoSorteio = Math.max(
        pisoSorteio,
        Math.min(novoJogo - 1, novoJogo - gapEfetivo),
      );
    }

    if (
      novoFech > novoSorteio ||
      novoFech >= novoJogo ||
      (params.aceitaPix && novoFech < 1)
    ) {
      const pisoFech = params.aceitaPix ? 1 : 0;
      const candidato = novoSorteio - gapSorteioFech;
      novoFech = Math.max(pisoFech, Math.min(novoSorteio, candidato));
    }

    if (params.aceitaPix && (novoPrazo >= novoFech || novoPrazo >= novoJogo)) {
      const candidato = novoFech - gapFechPrazo;
      novoPrazo =
        candidato >= 0
          ? Math.min(novoFech - 1, candidato)
          : Math.max(0, Math.floor(novoFech / 2));
    }

    if (novoFim !== null && novoFim <= novoJogo) {
      const duracaoAnt =
        minFimAnt !== null && minJogoAnt !== null && minFimAnt > minJogoAnt
          ? minFimAnt - minJogoAnt
          : 120;
      const fimCalculado = novoJogo + duracaoAnt;
      novoFim = fimCalculado <= 1439 ? fimCalculado : null;
    }
  } else if (modoEfetivo === "financeiro") {
    const maxPrazo = novoJogo !== null ? 1437 : 1438;
    if (params.aceitaPix && novoPrazo > maxPrazo) {
      return {
        precisaAjuste: true,
        impossivelMesmoDia: true,
        mensagemOriginal,
        valoresSugeridos: originais,
        camposAlterados: [],
      };
    }

    if (params.aceitaPix && novoFech <= novoPrazo) {
      const maxFech = novoJogo !== null ? 1438 : 1439;
      const gap = minFechAtual > minPrazoAtual ? minFechAtual - minPrazoAtual : 30;
      novoFech = Math.min(maxFech, novoPrazo + Math.max(1, gap));
    }
    if (novoSorteio < novoFech) {
      novoSorteio = novoFech;
    }
    if (novoJogo !== null && novoJogo <= novoSorteio) {
      const gap =
        minJogoAnt !== null && minJogoAnt > minSorteioAtual
          ? minJogoAnt - minSorteioAtual
          : 150;
      novoJogo = Math.min(1439, Math.max(novoSorteio + 1, novoSorteio + gap));
    }
    if (novoFim !== null && novoJogo !== null && novoFim <= novoJogo) {
      const duracaoAnt =
        minFimAnt !== null && minJogoAnt !== null && minFimAnt > minJogoAnt
          ? minFimAnt - minJogoAnt
          : 120;
      const fimCalculado = novoJogo + duracaoAnt;
      novoFim = fimCalculado <= 1439 ? fimCalculado : null;
    }
  } else {
    // modoEfetivo === "lista": ajusta fechamento/Pix/jogo para respeitar o horário editado
    if (novoFech > novoSorteio) {
      novoFech = novoSorteio;
    }
    if (params.aceitaPix && novoFech < 1) {
      if (novoJogo !== null && novoJogo < 2) {
        return {
          precisaAjuste: true,
          impossivelMesmoDia: true,
          mensagemOriginal,
          valoresSugeridos: originais,
          camposAlterados: [],
        };
      }
      novoFech = 1;
      if (novoSorteio < 1) novoSorteio = 1;
    }
    if (params.aceitaPix && novoPrazo >= novoFech) {
      const gap = minFechAtual > minPrazoAtual ? minFechAtual - minPrazoAtual : 30;
      const candidato = novoFech - gap;
      novoPrazo =
        candidato >= 0
          ? Math.min(novoFech - 1, candidato)
          : Math.max(0, Math.floor(novoFech / 2));
    }
    if (novoJogo !== null && novoSorteio >= novoJogo) {
      if (novoSorteio >= 1439) {
        return {
          precisaAjuste: true,
          impossivelMesmoDia: true,
          mensagemOriginal,
          valoresSugeridos: originais,
          camposAlterados: [],
        };
      }
      const gap =
        minJogoAnt !== null && minJogoAnt > minSorteioAtual
          ? minJogoAnt - minSorteioAtual
          : 150;
      novoJogo = Math.min(1439, Math.max(novoSorteio + 1, novoSorteio + gap));
      if (novoFim !== null && novoFim <= novoJogo) {
        const duracaoAnt =
          minFimAnt !== null && minJogoAnt !== null && minFimAnt > minJogoAnt
            ? minFimAnt - minJogoAnt
            : 120;
        const fimCalculado = novoJogo + duracaoAnt;
        novoFim = fimCalculado <= 1439 ? fimCalculado : null;
      }
    }
  }

  const valoresSugeridos = {
    hora_prazo_pagamento: minutosParaHhmm(novoPrazo),
    hora_fechamento_lista: minutosParaHhmm(novoFech),
    hora_sorteio: minutosParaHhmm(novoSorteio),
    hora_jogo: novoJogo !== null ? minutosParaHhmm(novoJogo) : "",
    hora_fim_jogo: novoFim !== null ? minutosParaHhmm(novoFim) : "",
  };

  const checkFinal = validarRegrasHorariosGrupo({
    aceitaPix: params.aceitaPix,
    horaPrazoPagamento: valoresSugeridos.hora_prazo_pagamento,
    horaFechamentoLista: valoresSugeridos.hora_fechamento_lista,
    horaSorteio: valoresSugeridos.hora_sorteio,
    horaJogo: valoresSugeridos.hora_jogo || null,
    horaFimJogo: valoresSugeridos.hora_fim_jogo || null,
  });

  if (!checkFinal.valido) {
    return {
      precisaAjuste: true,
      impossivelMesmoDia: true,
      mensagemOriginal,
      valoresSugeridos: originais,
      camposAlterados: [],
    };
  }

  const ordemCampos: CampoHorarioGrupo[] = [
    "hora_prazo_pagamento",
    "hora_fechamento_lista",
    "hora_sorteio",
    "hora_jogo",
    "hora_fim_jogo",
  ];
  const camposAlterados: CampoHorarioAlterado[] = [];
  for (const campo of ordemCampos) {
    if (originais[campo] !== valoresSugeridos[campo]) {
      camposAlterados.push({
        campo,
        label: LABELS_HORARIO[campo],
        anterior: originais[campo],
        sugerido: valoresSugeridos[campo],
      });
    }
  }

  return {
    precisaAjuste: true,
    impossivelMesmoDia: false,
    mensagemOriginal,
    valoresSugeridos,
    camposAlterados,
  };
}

/**
 * Avalia se a lista aberta deve ser fechada automaticamente ao atingir
 * `dataHoraFechamentoLista`, preservando a regra de não refechar após uma
 * reabertura manual posterior ao prazo vigente (exigindo fechamento manual).
 */
export function avaliarFechamentoAutomaticoLista(params: {
  agora: Date;
  statusJogo: string;
  dataHoraFechamentoLista: Date;
  ultimoFechamentoAutoEm?: Date | null;
  ultimaReaberturaManualEm?: Date | null;
}): {
  deveFecharAutomaticamente: boolean;
  requerFechamentoManualPorReabertura: boolean;
} {
  if (params.statusJogo !== "aberto") {
    return {
      deveFecharAutomaticamente: false,
      requerFechamentoManualPorReabertura: false,
    };
  }

  const prazoMs = params.dataHoraFechamentoLista.getTime();
  if (params.agora.getTime() < prazoMs) {
    return {
      deveFecharAutomaticamente: false,
      requerFechamentoManualPorReabertura: false,
    };
  }

  const jaFechouNoPrazoAtual =
    params.ultimoFechamentoAutoEm != null &&
    params.ultimoFechamentoAutoEm.getTime() >= prazoMs;
  const reabertoAposPrazoAtual =
    params.ultimaReaberturaManualEm != null &&
    params.ultimaReaberturaManualEm.getTime() >= prazoMs;

  if (reabertoAposPrazoAtual) {
    return {
      deveFecharAutomaticamente: false,
      requerFechamentoManualPorReabertura: true,
    };
  }

  return {
    deveFecharAutomaticamente: !jaFechouNoPrazoAtual,
    requerFechamentoManualPorReabertura: false,
  };
}

/**
 * Só exibe o prazo compacto de Pix na tela /lista quando o jogo não está
 * agendado e o grupo aceita Pix (manual ou Mercado Pago).
 */
export function deveExibirPrazoPixNaLista(params: {
  statusJogo: string;
  aceitaPix: boolean;
}): boolean {
  return params.statusJogo !== "agendado" && params.aceitaPix;
}
