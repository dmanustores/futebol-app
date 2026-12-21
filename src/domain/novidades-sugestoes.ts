export interface MenuOficialApp {
  caminho: string;
  rota: string;
  descricao: string;
}

export const MAPA_MENUS_APP: readonly MenuOficialApp[] = [
  {
    caminho: "Início",
    rota: "/inicio",
    descricao: "Painel inicial, próximo jogo, Carta do Jogador e Mural de avisos",
  },
  {
    caminho: "Lista",
    rota: "/lista",
    descricao: "Titulares, suplentes, goleiros e convidados da rodada",
  },
  {
    caminho: "Minha inscrição",
    rota: "/minha-inscricao",
    descricao: "Confirmar/cancelar vaga, forma de pagamento e envio de comprovante Pix",
  },
  {
    caminho: "Partidas",
    rota: "/partidas",
    descricao: "Placar ao vivo, cronômetro, gol por voz e classificação do dia",
  },
  {
    caminho: "Times",
    rota: "/times",
    descricao: "Visualização dos times sorteados para o jogo",
  },
  {
    caminho: "Mais > Perfil",
    rota: "/perfil",
    descricao: "Apelido, posição preferida, tema claro/escuro e créditos",
  },
  {
    caminho: "Mais > Ranking",
    rota: "/ranking",
    descricao: "Artilharia, assistências e aproveitamento da temporada",
  },
  {
    caminho: "Mais > Histórico",
    rota: "/historico",
    descricao: "Histórico de rodadas e partidas anteriores",
  },
  {
    caminho: "Mais > Feedback",
    rota: "menu-mais-feedback",
    descricao: "Reportar erros, enviar sugestões ou tirar dúvidas",
  },
  {
    caminho: "Mais > Gestão",
    rota: "/gestao",
    descricao: "Painel administrativo do grupo (ADM e Fiscal)",
  },
  {
    caminho: "Mais > Gestão > Pendentes",
    rota: "/gestao/pendentes",
    descricao: "Aprovação de novos jogadores no grupo",
  },
  {
    caminho: "Mais > Gestão > Membros",
    rota: "/gestao/membros",
    descricao: "Gerenciar membros, estrelas, advertências e papéis",
  },
  {
    caminho: "Mais > Gestão > Sorteio",
    rota: "/gestao/sorteio",
    descricao: "Gerar, ajustar e aprovar sorteio de times e cores de coletes",
  },
  {
    caminho: "Mais > Gestão > Financeiro",
    rota: "/gestao/financeiro",
    descricao: "Conferir comprovantes Pix, pagamentos no local e caixa mensal",
  },
  {
    caminho: "Mais > Gestão > Presença",
    rota: "/gestao/presenca",
    descricao: "Registrar presença pós-jogo e advertências automáticas",
  },
  {
    caminho: "Mais > Gestão > Configurações",
    rota: "/gestao/configuracoes",
    descricao: "Dados do grupo, formas de pagamento, lista, regras e Bot WhatsApp",
  },
  {
    caminho: "Mais > Gestão > Logs",
    rota: "/gestao/logs",
    descricao: "Histórico de auditoria das ações do grupo",
  },
];

export type ProvedorIaTexto = "groq" | "openrouter" | "gemini";

const ORDEM_PREFERENCIA_PROVEDORES: readonly ProvedorIaTexto[] = [
  "groq",
  "openrouter",
  "gemini",
];

export interface EntregaStatusBruta {
  id: string;
  tituloBruto: string;
  resumoBruto: string;
}

export interface SugestaoNovidadeItem {
  id: string;
  tituloUsuario: string;
  descricaoUsuario: string;
  caminhoMenu: string;
  publicoAlvo: "jogadores" | "gestao";
  selecionadoPadrao: boolean;
}

/**
 * Rotaciona uma lista de forma circular com base em um índice (aceita negativos).
 */
export function rotacionarLista<T>(itens: readonly T[], indice: number): T[] {
  if (itens.length <= 1) return [...itens];
  const offset = ((indice % itens.length) + itens.length) % itens.length;
  return [...itens.slice(offset), ...itens.slice(0, offset)];
}

/**
 * Ordena os provedores disponíveis na ordem econômica (Groq → OpenRouter → Gemini)
 * aplicando rotação circular para não concentrar chamadas apenas no Gemini.
 */
export function ordenarProvedoresRotacao(
  disponiveis: readonly ProvedorIaTexto[],
  indice: number,
): ProvedorIaTexto[] {
  const filtrados = ORDEM_PREFERENCIA_PROVEDORES.filter((p) =>
    disponiveis.includes(p),
  );
  return rotacionarLista(filtrados, indice);
}

const PADROES_ENTREGA_TECNICA: readonly RegExp[] = [
  /valida[çc][ãa]o p[óo]s-edi[çc][ãa]o/i,
  /\bhardening\b/i,
  /\bhmac\b/i,
  /\bfail-closed\b/i,
  /\brate limit\b/i,
  /\bmigration\b/i,
  /\brls\b/i,
  /\btypecheck\b/i,
  /\beslint\b/i,
  /\brefatora[çc][ãa]o\b/i,
  /permiss[ãa]o granular/i,
  /blindagem global/i,
  /webhook idempotente/i,
  /deriva[çc][ãa]o hmac/i,
];

/**
 * Indica se o item descreve apenas bastidor técnico sem novidade visível ao usuário.
 */
export function ehEntregaTecnicaInterna(
  titulo: string,
  resumo = "",
): boolean {
  const alvo = `${titulo}`.trim();
  if (!alvo) return true;
  if (PADROES_ENTREGA_TECNICA.some((re) => re.test(alvo))) {
    return true;
  }
  const combinado = `${alvo} ${resumo}`;
  return /apenas testes unit[áa]rios|sem altera[çc][ãa]o visual/i.test(combinado);
}

/**
 * Remove sobras de markdown, tags de status e parênteses vazios/quebrados
 * deixados após retirar nomes de código ou arquivos.
 */
function limparSobrasMarkdown(texto: string): string {
  let limpo = texto
    .replace(/`?\[(?:CONCLU[IÍ]DO|EM ANDAMENTO)\]`?/gi, "")
    .replace(/`[^`]+`/g, "")
    .replace(/`/g, "")
    .replace(/\*\*/g, "")
    .replace(/\s*Validado com .*$/i, "");

  // Remove parênteses vazios ou com sobras de pontuação/preposições curtas
  limpo = limpo.replace(/\(([^()]*)\)/g, (match, conteudo: string) => {
    const interno = conteudo.trim();
    if (!interno) return "";
    if (/^[\s,.;:/\\\-–—|]+$/.test(interno)) return "";
    if (
      /^(?:e|ou|de|da|do|das|dos|em|no|na|com|para|por|a|o|as|os|fallback|com fallback para|sem|via)[\s,.;:/\\\-–—|]*(?:e|ou|de|da|do|das|dos|em|no|na|com|para|por|a|o|as|os|fallback|para|sem|via)?$/i.test(
        interno,
      )
    ) {
      return "";
    }
    return match;
  });

  return limpo
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/,\s*,+/g, ",")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .replace(/:\s*,/g, ":")
    .replace(/\s*→\s*/g, " > ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Trunca um texto sem cortar palavras no meio, preferindo fechar em fim de frase.
 */
export function truncarFraseLimpa(texto: string, limite: number): string {
  const limpo = texto.replace(/\s+/g, " ").trim();
  if (limpo.length <= limite) return limpo;

  const trecho = limpo.slice(0, limite);
  const ultimoPonto = Math.max(
    trecho.lastIndexOf(". "),
    trecho.lastIndexOf("! "),
    trecho.lastIndexOf("? "),
    trecho.endsWith(".") ? trecho.length - 1 : -1,
  );
  if (ultimoPonto >= 40) {
    return trecho.slice(0, ultimoPonto + 1).trim();
  }

  const margem = Math.max(1, limite - 1);
  const sub = limpo.slice(0, margem);
  const ultimoEspaco = sub.lastIndexOf(" ");
  const corte = ultimoEspaco > 20 ? sub.slice(0, ultimoEspaco) : sub;
  const semPontuacaoSolta = corte.replace(/[\s,.;:/\\\-–—]+$/, "").trim();
  return `${semPontuacaoSolta}…`;
}

/**
 * Simplifica título e descrição de uma entrega técnica para linguagem direta e acessível.
 */
export function simplificarSugestaoParaLeigo(
  tituloBruto: string,
  resumoBruto: string,
): { tituloUsuario: string; descricaoUsuario: string } {
  const aplicarTrocas = (txt: string) =>
    txt
      .replace(/\bPWA\b/gi, "app")
      .replace(/\bService Worker\b/gi, "modo sem internet")
      .replace(/\bdos acorde[õo]es\b/gi, "das seções")
      .replace(/\bnos acorde[õo]es\b/gi, "nas seções")
      .replace(/\bos acorde[õo]es\b/gi, "as seções")
      .replace(/\bdo acorde[ãa]o\b/gi, "da seção")
      .replace(/\bno acorde[ãa]o\b/gi, "na seção")
      .replace(/\bo acorde[ãa]o\b/gi, "a seção")
      .replace(/\bacorde[õo]es\b/gi, "seções")
      .replace(/\bacorde[ãa]o\b/gi, "seção")
      .replace(/\bcards\b/gi, "blocos")
      .replace(/\bcard\b/gi, "bloco")
      .replace(/\btoggles\b/gi, "opções")
      .replace(/\btoggle\b/gi, "opção")
      .replace(/\bbadges\b/gi, "selos")
      .replace(/\bbadge\b/gi, "selo")
      .replace(/\bOAuth\b/gi, "conexão oficial")
      .replace(/\bwebhooks?\b/gi, "confirmação automática")
      .replace(/\bPix MP\b/gi, "Pix automático")
      .replace(/\boffline\b/gi, "sem internet")
      .replace(/\s{2,}/g, " ")
      .trim();

  let titulo = limparSobrasMarkdown(tituloBruto)
    .replace(/^Fase\s+\d+\s*[—–-]\s*/i, "")
    .replace(/^Redesign\s+(?:da|do|de)\s+/i, "Novo visual ")
    .replace(/^Unifica[çc][ãa]o\s+(?:da|do|de)\s+/i, "")
    .replace(/^Reorganiza[çc][ãa]o\s+(?:da|do|de)\s+/i, "Organização ")
    .replace(/^Detalhamento\s+(?:da|do|de)\s+/i, "Detalhes ")
    .replace(/\s+e\s+registro\s+global\s+do\s+Service\s+Worker\b/gi, "")
    .replace(/["“”]/g, "")
    .trim();

  titulo = aplicarTrocas(titulo);
  if (titulo.length > 0) {
    titulo = titulo[0].toUpperCase() + titulo.slice(1);
  }

  let descricao = aplicarTrocas(limparSobrasMarkdown(resumoBruto))
    .replace(/^[.,;:\s-]+/, "")
    .replace(/\bexterno\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (!descricao) {
    descricao = "Melhoria pronta para facilitar o uso no dia a dia.";
  } else {
    // Mantém apenas a 1ª frase curta e clara quando houver múltiplas
    const primeiraFrase = descricao.match(/^(.{20,}?[.!?])(?:\s|$)/);
    if (primeiraFrase && primeiraFrase[1].length <= 140) {
      descricao = primeiraFrase[1];
    }
    descricao = descricao[0].toUpperCase() + descricao.slice(1);
    if (!/[.!?…]$/.test(descricao)) {
      descricao = `${descricao}.`;
    }
  }

  return {
    tituloUsuario: truncarFraseLimpa(titulo || "Nova melhoria no app", 65),
    descricaoUsuario: truncarFraseLimpa(descricao, 125),
  };
}

/**
 * Remove entregas repetidas sobre o mesmo tema mantendo a mais recente (primeiro item).
 */
export function deduplicarEntregasSimilares(
  entregas: readonly EntregaStatusBruta[],
): EntregaStatusBruta[] {
  const resultado: EntregaStatusBruta[] = [];
  const vistas = new Set<string>();

  for (const entrega of entregas) {
    const t = entrega.tituloBruto
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

    let chave = t.slice(0, 28);
    if (t.includes("mercado pago") && t.includes("pix")) {
      chave = t.includes("webhook") || t.includes("automatico") || t.includes("direto")
        ? "tema:mp-pix-auto"
        : "tema:mp-config";
    } else if (t.includes("regras da partida")) {
      chave = "tema:regras-partida";
    } else if (t.includes("offline") && (t.includes("tela") || t.includes("pwa"))) {
      chave = "tema:tela-offline";
    } else if (t.includes("mensalista") || t.includes("mensalidade")) {
      chave = "tema:mensalistas";
    } else if (t.includes("mural") && t.includes("aviso")) {
      chave = "tema:mural-avisos";
    }

    if (vistas.has(chave)) continue;
    vistas.add(chave);
    resultado.push(entrega);
  }

  return resultado;
}

/**
 * Extrai os itens recentes de funcionalidades/melhorias registrados no STATUS.md,
 * ignorando bastidores técnicos e limpando sobras de markdown.
 */
export function extrairEntregasRecentesStatusMd(
  markdown: string,
  limite = 14,
): EntregaStatusBruta[] {
  const linhas = markdown.split(/\r?\n/);
  const entregas: EntregaStatusBruta[] = [];
  let dentroSecaoRelevante = false;
  let entregaAtual: EntregaStatusBruta | null = null;

  for (const linha of linhas) {
    if (linha.startsWith("## ")) {
      const tituloSecao = linha.toLowerCase();
      dentroSecaoRelevante =
        tituloSecao.includes("correções recentes") ||
        tituloSecao.includes("alterações de interface") ||
        tituloSecao.includes("estrutura de banco");
      entregaAtual = null;
      continue;
    }

    if (!dentroSecaoRelevante) continue;

    const matchBullet = linha.match(/^- \*\*([^*]+)\*\*:?\s*(.*)$/);
    if (matchBullet) {
      const tituloLimpo = limparSobrasMarkdown(
        matchBullet[1].replace(/\s*\([^)]*\)\s*/g, " "),
      )
        .replace(/:\s*$/, "")
        .trim();

      const resumoLimpo = limparSobrasMarkdown(matchBullet[2])
        .replace(/^:\s*/, "")
        .trim();

      if (!tituloLimpo || ehEntregaTecnicaInterna(tituloLimpo, resumoLimpo)) {
        entregaAtual = null;
        continue;
      }

      entregaAtual = {
        id: `item-${entregas.length + 1}`,
        tituloBruto: truncarFraseLimpa(tituloLimpo, 120),
        resumoBruto: truncarFraseLimpa(resumoLimpo, 260),
      };
      entregas.push(entregaAtual);
      continue;
    }

    const matchSubBullet = linha.match(/^\s{2,}-\s+(.*)$/);
    if (matchSubBullet && entregaAtual) {
      const textoLimpo = limparSobrasMarkdown(matchSubBullet[1]);
      if (
        textoLimpo &&
        !/^(?:migration|validado com|alterado\s)/i.test(textoLimpo)
      ) {
        const combinado = entregaAtual.resumoBruto
          ? `${entregaAtual.resumoBruto} ${textoLimpo}`
          : textoLimpo;
        entregaAtual.resumoBruto = truncarFraseLimpa(combinado, 260);
      }
    }
  }

  return entregas.slice(-limite).reverse();
}

/**
 * Sugere a próxima versão (ex.: v1.2 -> v1.3) com base na última publicada.
 */
export function sugerirProximaVersao(ultimaVersao?: string | null): string {
  const limpa = (ultimaVersao ?? "").trim();
  const match = limpa.match(/^v?(\d+)\.(\d+)(?:\.(\d+))?$/i);
  if (!match) return "v1.1";

  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = match[3] !== undefined ? Number(match[3]) : null;

  if (patch !== null) {
    return `v${major}.${minor}.${patch + 1}`;
  }
  return `v${major}.${minor + 1}`;
}

/**
 * Inferência determinística de caminho de menu quando a IA não estiver disponível.
 */
export function inferirCaminhoMenuLocal(texto: string): {
  caminhoMenu: string;
  publicoAlvo: "jogadores" | "gestao";
} {
  const t = texto.toLowerCase();

  if (
    t.includes("regras da partida") ||
    t.includes("configura") ||
    t.includes("bot whatsapp") ||
    t.includes("lembrete") ||
    t.includes("formas de pagamento") ||
    (t.includes("mercado pago") &&
      !t.includes("caixa mensal") &&
      !t.includes("recibo"))
  ) {
    return { caminhoMenu: "Mais > Gestão > Configurações", publicoAlvo: "gestao" };
  }
  if (
    t.includes("caixa mensal") ||
    t.includes("mensalidade") ||
    t.includes("financeiro") ||
    t.includes("estorno") ||
    (t.includes("pix") && (t.includes("adm") || t.includes("conferência") || t.includes("conferencia")))
  ) {
    return { caminhoMenu: "Mais > Gestão > Financeiro", publicoAlvo: "gestao" };
  }
  if (
    t.includes("minha inscrição") ||
    t.includes("minha inscricao") ||
    t.includes("comprovante") ||
    t.includes("crédito") ||
    t.includes("credito") ||
    t.includes("recibo")
  ) {
    return { caminhoMenu: "Minha inscrição", publicoAlvo: "jogadores" };
  }
  if (t.includes("membros") || t.includes("mensalista")) {
    return { caminhoMenu: "Mais > Gestão > Membros", publicoAlvo: "gestao" };
  }
  if (t.includes("sorteio") || t.includes("colete")) {
    return { caminhoMenu: "Mais > Gestão > Sorteio", publicoAlvo: "gestao" };
  }
  if (t.includes("feedback")) {
    return { caminhoMenu: "Mais > Feedback", publicoAlvo: "jogadores" };
  }
  if (t.includes("ranking") || t.includes("carta")) {
    return { caminhoMenu: "Mais > Ranking", publicoAlvo: "jogadores" };
  }
  if (t.includes("partida") || t.includes("placar") || t.includes("voz")) {
    return { caminhoMenu: "Partidas", publicoAlvo: "jogadores" };
  }
  if (t.includes("lista") || t.includes("suplente")) {
    return { caminhoMenu: "Lista", publicoAlvo: "jogadores" };
  }
  return { caminhoMenu: "Início", publicoAlvo: "jogadores" };
}

/**
 * Monta título e mensagem diretos ao ponto para publicação a partir dos itens marcados.
 */
export function montarRascunhoNovidadeSelecionada(
  itens: SugestaoNovidadeItem[],
): { titulo: string; mensagem: string } {
  if (itens.length === 0) {
    return { titulo: "", mensagem: "" };
  }

  if (itens.length === 1) {
    const unico = itens[0];
    return {
      titulo: unico.tituloUsuario.slice(0, 120),
      mensagem: `${unico.caminhoMenu}: ${unico.descricaoUsuario}`.slice(0, 1000),
    };
  }

  const linhas = itens.map(
    (item) => `• ${item.caminhoMenu} — ${item.tituloUsuario}: ${item.descricaoUsuario}`,
  );
  return {
    titulo: "Novidades no Peneira FC",
    mensagem: linhas.join("\n").slice(0, 1000),
  };
}
