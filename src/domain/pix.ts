import { PIX_MENSAGENS, type TomMensagens } from "./mensagens-catalogo.ts";

/**
 * Regras puras de validação do Pix (padrão BACEN EndToEndId / E2EID)
 * e integridade de arquivos de comprovante.
 *
 * Formato oficial BACEN (32 caracteres):
 * E + ISPB (8 dígitos) + AAAAMMDDHHMM (12 dígitos UTC) + 11 alfanuméricos
 * Ex.: E18236120202612022003s0123456789
 */

const REGEX_E2EID =
  /^E(\d{8})(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})([A-Za-z0-9]{11})$/;

export const REGEX_E2EID_PADRAO =
  /^E[0-9]{8}[0-9]{4}(0[1-9]|1[0-2])(0[1-9]|[12][0-9]|3[01])([01][0-9]|2[0-3])[0-5][0-9][A-Za-z0-9]{11}$/;

export interface ResultadoValidacaoE2E {
  valido: true;
  codigo: string;
  ispb: string;
  dataUtc: Date;
}

export interface ErroValidacaoE2E {
  valido: false;
  erro: string;
}

export function normalizarCodigoPix(raw: string): string {
  const limpo = raw.replace(/[\s-]+/g, "").trim();
  if (limpo.length === 0) return "";
  if (limpo[0] === "e") {
    return `E${limpo.slice(1)}`;
  }
  return limpo;
}

export function validarCodigoPixE2E(
  raw: string,
  tom: TomMensagens = "padrao",
): ResultadoValidacaoE2E | ErroValidacaoE2E {
  const codigo = normalizarCodigoPix(raw);

  if (codigo.length !== 32) {
    return {
      valido: false,
      erro: PIX_MENSAGENS.e2eTamanhoInvalido(tom, codigo.length),
    };
  }

  const match = REGEX_E2EID.exec(codigo);
  if (!match) {
    return {
      valido: false,
      erro: PIX_MENSAGENS.e2eFormatoInvalido(tom),
    };
  }

  const [, ispb, anoStr, mesStr, diaStr, horaStr, minStr] = match;
  const ano = Number(anoStr);
  const mes = Number(mesStr);
  const dia = Number(diaStr);
  const hora = Number(horaStr);
  const min = Number(minStr);

  if (ano < 2020 || ano > 2100) {
    return {
      valido: false,
      erro: PIX_MENSAGENS.e2eAnoInvalido(tom),
    };
  }

  const dataUtc = new Date(Date.UTC(ano, mes - 1, dia, hora, min, 0, 0));
  const dataRealValida =
    dataUtc.getUTCFullYear() === ano &&
    dataUtc.getUTCMonth() === mes - 1 &&
    dataUtc.getUTCDate() === dia &&
    dataUtc.getUTCHours() === hora &&
    dataUtc.getUTCMinutes() === min;

  if (!dataRealValida) {
    return {
      valido: false,
      erro: PIX_MENSAGENS.e2eDataInvalida(tom),
    };
  }

  return {
    valido: true,
    codigo,
    ispb,
    dataUtc,
  };
}

export interface ResultadoValidacaoTemporal {
  valido: boolean;
  erro?: string;
  dataCorrigidaUtc?: Date;
  alertaAdm?: string;
}

/**
 * Valida coerência entre:
 * - data/hora informada pelo jogador
 * - data/hora UTC embutida no E2EID
 * - data/hora do jogo e horário atual
 *
 * Se a data oficial do E2EID for válida, mas a data informada/lida vier no futuro
 * ou divergente (ex.: erro de fuso horário na leitura da IA ou relógio do celular),
 * aprova o envio usando a data oficial do E2EID e gera `alertaAdm` para conferência.
 */
export function validarJanelaTemporalPix(params: {
  dataInformada: Date;
  dataE2EUtc: Date;
  dataHoraJogo: Date;
  agora?: Date;
  tom?: TomMensagens;
}): ResultadoValidacaoTemporal {
  const agora = params.agora ?? new Date();
  const tom: TomMensagens = params.tom ?? "padrao";
  const { dataInformada, dataE2EUtc, dataHoraJogo } = params;

  if (Number.isNaN(dataInformada.getTime())) {
    return { valido: false, erro: PIX_MENSAGENS.dataHoraInvalida(tom) };
  }

  const toleranciaFuturoMs = 15 * 60 * 1000; // 15 min
  if (dataE2EUtc.getTime() > agora.getTime() + toleranciaFuturoMs) {
    return {
      valido: false,
      erro: PIX_MENSAGENS.e2eFuturo(tom),
    };
  }

  const maxAntiguidadeMs = 21 * 24 * 60 * 60 * 1000; // 21 dias antes do jogo
  const limiteMinimo = Math.min(
    dataHoraJogo.getTime() - maxAntiguidadeMs,
    agora.getTime() - maxAntiguidadeMs,
  );
  if (dataE2EUtc.getTime() < limiteMinimo) {
    return {
      valido: false,
      erro: PIX_MENSAGENS.e2eAntigo(tom),
    };
  }

  if (dataInformada.getTime() > agora.getTime() + toleranciaFuturoMs) {
    return {
      valido: true,
      dataCorrigidaUtc: dataE2EUtc,
      alertaAdm:
        "Data/hora lida no comprovante estava no futuro (ajustada pelo horário oficial do Pix/E2EID) — conferir.",
    };
  }

  const maxDesvioInformadoMs = 24 * 60 * 60 * 1000; // 24h
  if (
    Math.abs(dataInformada.getTime() - dataE2EUtc.getTime()) >
    maxDesvioInformadoMs
  ) {
    return {
      valido: true,
      dataCorrigidaUtc: dataE2EUtc,
      alertaAdm:
        "Data/hora informada divergiu da data oficial do Pix/E2EID (ajustada automaticamente) — conferir.",
    };
  }

  return { valido: true };
}

/**
 * Valida magic bytes reais do arquivo (não confia apenas na extensão ou Content-Type).
 */
export function validarAssinaturaArquivoComprovante(
  bytes: Uint8Array,
  contentType: string,
): boolean {
  if (bytes.length < 8) return false;

  if (contentType === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }

  if (contentType === "image/png") {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }

  if (contentType === "application/pdf") {
    return (
      bytes[0] === 0x25 && // %
      bytes[1] === 0x50 && // P
      bytes[2] === 0x44 && // D
      bytes[3] === 0x46 && // F
      bytes[4] === 0x2d // -
    );
  }

  return false;
}

export function inferirContentTypePorExtensao(
  path: string,
): "image/jpeg" | "image/png" | "application/pdf" | null {
  const lower = path.toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".pdf")) return "application/pdf";
  return null;
}

function normalizarChaveParaComparacao(chave: string): string {
  return chave.trim().toLowerCase().replace(/[\s()./-]+/g, "");
}

/**
 * Confere se a chave Pix lida no comprovante é compatível com a chave do grupo.
 * Retorna `true` se o grupo não tiver chave configurada ou se o comprovante
 * não exibir a chave de destino (vários bancos exibem apenas o nome/CPF mascarado).
 */
export function chavePixCompativel(
  chaveGrupo: string | null | undefined,
  chaveExtraida: string | null | undefined,
): boolean {
  const grupoLimpo = chaveGrupo?.trim();
  const extraidaLimpa = chaveExtraida?.trim();
  if (!grupoLimpo || !extraidaLimpa) return true;

  // Se vier mascarada pelo banco (ex.: ***.456.789-**), não reprova por falso negativo
  if (/[*•]/.test(extraidaLimpa)) {
    return true;
  }

  const normGrupo = normalizarChaveParaComparacao(grupoLimpo);
  const normExtraida = normalizarChaveParaComparacao(extraidaLimpa);

  if (!normGrupo || !normExtraida) return true;
  if (normGrupo === normExtraida) return true;

  // Telefone brasileiro com ou sem +55
  const digGrupo = normGrupo.replace(/\D/g, "");
  const digExtraida = normExtraida.replace(/\D/g, "");
  if (digGrupo.length >= 10 && digExtraida.length >= 10) {
    if (
      digGrupo.endsWith(digExtraida) ||
      digExtraida.endsWith(digGrupo)
    ) {
      return true;
    }
  }

  return false;
}

const PREPOSICOES_NOME = new Set(["da", "de", "do", "dos", "das", "e"]);

function extrairTokensNome(texto: string | null | undefined): string[] {
  if (!texto) return [];
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !PREPOSICOES_NOME.has(t));
}

export interface ResultadoIdentificacaoPagador {
  identificado: boolean;
  alertaAdm: string | null;
}

/**
 * Compara o nome do pagador extraído do comprovante Pix com o nome/apelido do jogador.
 * Nunca bloqueia o envio (pois terceiros podem pagar pelo jogador), mas gera um alerta
 * claro para o ADM conferir no Financeiro quando não houver vínculo evidente.
 */
export function avaliarIdentificacaoPagador(params: {
  pagadorComprovante: string | null | undefined;
  nomeJogador: string | null | undefined;
  apelidoJogador: string | null | undefined;
}): ResultadoIdentificacaoPagador {
  const rotuloJogador =
    params.apelidoJogador?.trim() || params.nomeJogador?.trim() || "este jogador";
  const pagador = params.pagadorComprovante?.trim();

  if (!pagador) {
    return {
      identificado: false,
      alertaAdm: `Comprovante sem nome do pagador — conferir se o Pix pertence a ${rotuloJogador}.`,
    };
  }

  const tokensPagador = extrairTokensNome(pagador);
  const tokensJogador = [
    ...extrairTokensNome(params.nomeJogador),
    ...extrairTokensNome(params.apelidoJogador),
  ];

  if (tokensPagador.length === 0 || tokensJogador.length === 0) {
    return {
      identificado: false,
      alertaAdm: `Não foi possível confirmar o pagador ("${pagador}") para ${rotuloJogador} — conferir.`,
    };
  }

  const algumMatch = tokensJogador.some((tj) =>
    tokensPagador.some(
      (tp) =>
        tp === tj ||
        (tj.length >= 4 && tp.startsWith(tj)) ||
        (tp.length >= 4 && tj.startsWith(tp)),
    ),
  );

  if (algumMatch) {
    return { identificado: true, alertaAdm: null };
  }

  return {
    identificado: false,
    alertaAdm: `Pagador no comprovante ("${pagador}") não corresponde ao jogador (${rotuloJogador}) — conferir.`,
  };
}

export interface ResultadoInterpretacaoTextoPix {
  eh_comprovante_pix: boolean;
  status: "concluido" | "agendado" | "pendente" | "cancelado" | "desconhecido";
  codigo_transacao: string | null;
  codigo_valido_e2e: boolean;
  valor: number | null;
  valores_encontrados: number[];
  data_hora_iso: string | null;
  destinatario_nome: string | null;
  destinatario_chave: string | null;
  motivo_rejeicao: string | null;
}

const MESES_PT: Record<string, number> = {
  jan: 1,
  fev: 2,
  mar: 3,
  abr: 4,
  mai: 5,
  jun: 6,
  jul: 7,
  ago: 8,
  set: 9,
  out: 10,
  nov: 11,
  dez: 12,
};

function removerAcentosLower(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function extrairE2EDoTexto(texto: string): string | null {
  // 1. Busca direta (32 caracteres contínuos)
  const direto = texto.match(/\b[Ee]\d{20}[A-Za-z0-9]{11}\b/g);
  if (direto) {
    for (const candidato of direto) {
      const val = validarCodigoPixE2E(candidato);
      if (val.valido) return val.codigo;
    }
  }

  // 2. Busca tolerando quebra de linha ou espaço único no meio do E2EID (comum em PDFs/prints)
  const compacto = texto.replace(/[\r\n\t ]+/g, "");
  const emCompacto = compacto.match(/[Ee]\d{20}[A-Za-z0-9]{11}/g);
  if (emCompacto) {
    for (const candidato of emCompacto) {
      const val = validarCodigoPixE2E(candidato);
      if (val.valido) return val.codigo;
    }
  }

  return null;
}

function extrairValoresReais(texto: string): number[] {
  const encontrados: number[] = [];
  const regex = /R\$\s*([0-9]{1,3}(?:\.[0-9]{3})*,[0-9]{2}|[0-9]+,[0-9]{2})/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(texto)) !== null) {
    const numStr = m[1].replace(/\./g, "").replace(",", ".");
    const num = Number(numStr);
    if (Number.isFinite(num) && num > 0) {
      encontrados.push(Number(num.toFixed(2)));
    }
  }
  return encontrados;
}

function extrairDataHoraIso(texto: string): string | null {
  // Formato DD/MM/YYYY [às|-|,] HH:MM[:SS]
  const mNum =
    /\b([0-3]\d)\/([01]\d)\/(20\d{2})(?:[\s,\-–àas]+([0-2]\d):([0-5]\d)(?::([0-5]\d))?)?/i.exec(
      texto,
    );
  if (mNum) {
    const dia = Number(mNum[1]);
    const mes = Number(mNum[2]);
    const ano = Number(mNum[3]);
    const hora = mNum[4] ? Number(mNum[4]) : 12;
    const min = mNum[5] ? Number(mNum[5]) : 0;
    const seg = mNum[6] ? Number(mNum[6]) : 0;
    if (mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31 && hora <= 23) {
      const iso = `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}T${String(hora).padStart(2, "0")}:${String(min).padStart(2, "0")}:${String(seg).padStart(2, "0")}-03:00`;
      const dt = new Date(iso);
      if (!Number.isNaN(dt.getTime())) return dt.toISOString();
    }
  }

  // Formato Nubank / Inter: "02 DEZ 2026 - 17:03:12"
  const norm = removerAcentosLower(texto);
  const mExt =
    /\b([0-3]?\d)\s+(?:de\s+)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\s+(?:de\s+)?(20\d{2})(?:[\s,\-–as]+([0-2]\d):([0-5]\d)(?::([0-5]\d))?)?/i.exec(
      norm,
    );
  if (mExt) {
    const dia = Number(mExt[1]);
    const mes = MESES_PT[mExt[2].slice(0, 3)];
    const ano = Number(mExt[3]);
    const hora = mExt[4] ? Number(mExt[4]) : 12;
    const min = mExt[5] ? Number(mExt[5]) : 0;
    const seg = mExt[6] ? Number(mExt[6]) : 0;
    if (mes && dia >= 1 && dia <= 31 && hora <= 23) {
      const iso = `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}T${String(hora).padStart(2, "0")}:${String(min).padStart(2, "0")}:${String(seg).padStart(2, "0")}-03:00`;
      const dt = new Date(iso);
      if (!Number.isNaN(dt.getTime())) return dt.toISOString();
    }
  }

  return null;
}

/**
 * Interpreta o texto extraído de um PDF ou imagem (OCR local) para verificar
 * se realmente se trata de um comprovante Pix válido e extrair seus campos.
 */
export function interpretarTextoComprovantePix(
  textoBruto: string,
  tom: TomMensagens = "padrao",
): ResultadoInterpretacaoTextoPix {
  const texto = textoBruto.trim();
  const alfanum = texto.replace(/[^a-zA-Z0-9]/g, "");

  if (alfanum.length < 15) {
    return {
      eh_comprovante_pix: false,
      status: "desconhecido",
      codigo_transacao: null,
      codigo_valido_e2e: false,
      valor: null,
      valores_encontrados: [],
      data_hora_iso: null,
      destinatario_nome: null,
      destinatario_chave: null,
      motivo_rejeicao: PIX_MENSAGENS.pdfSemTexto(tom),
    };
  }

  const norm = removerAcentosLower(texto);
  const codigoE2E = extrairE2EDoTexto(texto);
  const valores = extrairValoresReais(texto);
  const temPix = /\bpix\b/.test(norm);

  const marcadoresBancarios = [
    "comprovante",
    "transferencia",
    "pagamento",
    "recebedor",
    "favorecido",
    "destinatario",
    "pagador",
    "instituicao",
    "autenticacao",
    "id da transacao",
    "codigo da transacao",
    "chave pix",
    "endtoendid",
    "banco",
    "agencia",
    "conta",
    "cpf",
    "cnpj",
    "valor",
  ];
  const qtdMarcadores = marcadoresBancarios.filter((m) =>
    norm.includes(m),
  ).length;

  const ehComprovante =
    (Boolean(codigoE2E) && (temPix || qtdMarcadores >= 1 || valores.length > 0)) ||
    (temPix && (qtdMarcadores >= 2 || (qtdMarcadores >= 1 && valores.length > 0)));

  if (!ehComprovante) {
    return {
      eh_comprovante_pix: false,
      status: "desconhecido",
      codigo_transacao: codigoE2E,
      codigo_valido_e2e: Boolean(codigoE2E),
      valor: valores[0] ?? null,
      valores_encontrados: valores,
      data_hora_iso: null,
      destinatario_nome: null,
      destinatario_chave: null,
      motivo_rejeicao: PIX_MENSAGENS.pdfNaoParecePix(tom),
    };
  }

  let status: ResultadoInterpretacaoTextoPix["status"] = "concluido";
  if (
    /\b(pix\s+agendado|transferencia\s+agendada|pagamento\s+agendado|agendamento\s+pix|agendado\s+para)\b/.test(
      norm,
    )
  ) {
    status = "agendado";
  } else if (
    /\b(cancelado|cancelada|estornado|estornada|recusado|recusada|nao\s+realizado|falha\s+no\s+pagamento)\b/.test(
      norm,
    )
  ) {
    status = "cancelado";
  } else if (/\b(em\s+processamento|em\s+analise)\b/.test(norm)) {
    status = "pendente";
  }

  let dataHoraIso = extrairDataHoraIso(texto);
  if (!dataHoraIso && codigoE2E) {
    const valE2e = validarCodigoPixE2E(codigoE2E);
    if (valE2e.valido) {
      dataHoraIso = valE2e.dataUtc.toISOString();
    }
  }

  return {
    eh_comprovante_pix: true,
    status,
    codigo_transacao: codigoE2E,
    codigo_valido_e2e: Boolean(codigoE2E),
    valor: valores[0] ?? null,
    valores_encontrados: valores,
    data_hora_iso: dataHoraIso,
    destinatario_nome: null,
    destinatario_chave: null,
    motivo_rejeicao: null,
  };
}
