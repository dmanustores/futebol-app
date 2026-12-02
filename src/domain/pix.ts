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
): ResultadoValidacaoE2E | ErroValidacaoE2E {
  const codigo = normalizarCodigoPix(raw);

  if (codigo.length !== 32) {
    return {
      valido: false,
      erro: `O ID da transação Pix (E2E) deve ter exatamente 32 caracteres (começando com "E"). Recebido: ${codigo.length}.`,
    };
  }

  const match = REGEX_E2EID.exec(codigo);
  if (!match) {
    return {
      valido: false,
      erro: 'Código Pix inválido. Use o ID da transação do comprovante no padrão do Banco Central (ex.: E18236120202612022003...).',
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
      erro: "Ano embutido no código da transação Pix é inválido.",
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
      erro: "A data/hora embutida no código da transação Pix não é válida.",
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
}

/**
 * Valida coerência entre:
 * - data/hora informada pelo jogador
 * - data/hora UTC embutida no E2EID
 * - data/hora do jogo e horário atual
 */
export function validarJanelaTemporalPix(params: {
  dataInformada: Date;
  dataE2EUtc: Date;
  dataHoraJogo: Date;
  agora?: Date;
}): ResultadoValidacaoTemporal {
  const agora = params.agora ?? new Date();
  const { dataInformada, dataE2EUtc, dataHoraJogo } = params;

  if (Number.isNaN(dataInformada.getTime())) {
    return { valido: false, erro: "Data e hora do Pix inválidas." };
  }

  const toleranciaFuturoMs = 15 * 60 * 1000; // 15 min
  if (dataInformada.getTime() > agora.getTime() + toleranciaFuturoMs) {
    return {
      valido: false,
      erro: "A data e hora do Pix não podem estar no futuro.",
    };
  }

  if (dataE2EUtc.getTime() > agora.getTime() + toleranciaFuturoMs) {
    return {
      valido: false,
      erro: "O código da transação Pix indica uma data no futuro.",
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
      erro: "Este código Pix é muito antigo para esta rodada.",
    };
  }

  const maxDesvioInformadoMs = 24 * 60 * 60 * 1000; // 24h
  if (
    Math.abs(dataInformada.getTime() - dataE2EUtc.getTime()) >
    maxDesvioInformadoMs
  ) {
    return {
      valido: false,
      erro: "A data/hora informada não bate com a data embutida no código da transação Pix.",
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
