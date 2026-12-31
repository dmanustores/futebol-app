const LIMITE_DETALHE_TECNICO = 4000;
const MAX_LINHAS_STACK = 45;
const LIMITE_MENSAGEM_CURTA = 900;

export interface DadosErroNavegadorDetalhe {
  mensagem?: string | null;
  stack?: string | null;
  filename?: string | null;
  lineno?: number | null;
  colno?: number | null;
}

/**
 * Monta o `detalhe_tecnico` para erros do navegador preservando:
 * - árvore de componentes React e frames da stack além das 10 primeiras linhas;
 * - continuação de mensagens longas (> 900 chars) quando a stack não a contém;
 * - linha `Arquivo: ...` sempre intacta ao final dentro do limite de 4000 chars.
 */
export function montarDetalheTecnicoErroNavegador(
  dados: DadosErroNavegadorDetalhe,
): string | null {
  const mensagem = dados.mensagem?.trim() ?? "";
  const stackBruta = dados.stack?.trim() ?? "";
  const stackLinhas = stackBruta
    ? stackBruta.split("\n").slice(0, MAX_LINHAS_STACK).join("\n").trim()
    : "";

  const linhaArquivo = dados.filename?.trim()
    ? dados.lineno != null
      ? `Arquivo: ${dados.filename.trim()}:${dados.lineno}:${dados.colno ?? 0}`
      : `Arquivo: ${dados.filename.trim()}`
    : "";

  const partes: string[] = [];
  if (stackLinhas) {
    partes.push(stackLinhas);
  }

  const sufixoMensagem = mensagem.slice(-80);
  const stackContemFimMensagem =
    Boolean(stackLinhas) &&
    Boolean(sufixoMensagem) &&
    stackLinhas.includes(sufixoMensagem);

  if (mensagem.length > LIMITE_MENSAGEM_CURTA && !stackContemFimMensagem) {
    partes.push(`Mensagem completa:\n${mensagem}`);
  }

  if (partes.length === 0 && !linhaArquivo) {
    return null;
  }

  const corpo = partes.join("\n\n");
  if (!linhaArquivo) {
    return corpo.slice(0, LIMITE_DETALHE_TECNICO);
  }

  if (!corpo) {
    return linhaArquivo.slice(0, LIMITE_DETALHE_TECNICO);
  }

  const separador = "\n";
  const orcamentoCorpo =
    LIMITE_DETALHE_TECNICO - linhaArquivo.length - separador.length;

  if (orcamentoCorpo <= 0) {
    return linhaArquivo.slice(0, LIMITE_DETALHE_TECNICO);
  }

  const corpoAjustado =
    corpo.length > orcamentoCorpo ? corpo.slice(0, orcamentoCorpo) : corpo;

  return `${corpoAjustado}${separador}${linhaArquivo}`;
}
