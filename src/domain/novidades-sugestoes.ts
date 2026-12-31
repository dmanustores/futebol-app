import { criarDataNoFuso } from "./tempo.ts";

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

export type CategoriaSugestaoNovidade = "uso" | "sistema";

export const LIMITE_CHARS_PUBLICACAO_CONFORTO = 420;
export const MAX_ITENS_USO_POR_PUBLICACAO = 3;

const ORDEM_PREFERENCIA_PROVEDORES: readonly ProvedorIaTexto[] = [
  "groq",
  "openrouter",
  "gemini",
];

export interface EntregaStatusBruta {
  id: string;
  tituloBruto: string;
  resumoBruto: string;
  categoriaSugerida: CategoriaSugestaoNovidade;
  areaSistema: string;
  dataIso?: string;
}

export interface SugestaoNovidadeItem {
  id: string;
  tituloUsuario: string;
  descricaoUsuario: string;
  caminhoMenu: string;
  publicoAlvo: "jogadores" | "gestao";
  categoria: CategoriaSugestaoNovidade;
  areaSistema?: string;
  selecionadoPadrao: boolean;
}

export interface RascunhoPublicacaoNovidade {
  titulo: string;
  mensagem: string;
  categoria: CategoriaSugestaoNovidade;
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

const PADROES_RUIDO_DESCARTAVEL: readonly RegExp[] = [
  /valida[çc][ãa]o p[óo]s-edi[çc][ãa]o/i,
  /\btypecheck\b/i,
  /\beslint\b/i,
  /skills?\s+do\s+agente/i,
  /auditoria\s+de\s+layout/i,
  /skill\s+security-audit/i,
];

const PADROES_CATEGORIA_SISTEMA: readonly RegExp[] = [
  /\bhardening\b/i,
  /\bhmac\b/i,
  /\bfail-closed\b/i,
  /\brate limit\b/i,
  /\bmigration\b/i,
  /\brls\b/i,
  /\brefatora[çc][ãa]o\b/i,
  /\bblindagem\b/i,
  /\bvarredura\b/i,
  /try\/catch/i,
  /bloqueio de pagamento/i,
  /compacta[çc][ãa]o real/i,
  /ephemeralmessage/i,
  /mensagens tempor[áa]rias/i,
  /oculta[çc][ãa]o da mensagem vazia/i,
  /auditoria visual/i,
  /corre[çc][õo]es de seguran[çc]a/i,
  /permiss[ãa]o granular/i,
  /\bhealthcheck\b/i,
  /\bhead\b/i,
  /webhook idempotente/i,
  /deriva[çc][ãa]o hmac/i,
  /segrega[çc][ãa]o da chave/i,
  /ssrf/i,
  /backup e restaura/i,
];

/**
 * Descarta apenas ruídos internos de desenvolvimento/pipeline que nunca viram aviso.
 */
export function ehRuidoInternoDescartavel(
  titulo: string,
  resumo = "",
): boolean {
  const alvo = `${titulo}`.trim();
  if (!alvo) return true;
  if (PADROES_RUIDO_DESCARTAVEL.some((re) => re.test(alvo))) {
    return true;
  }
  const combinado = `${alvo} ${resumo}`;
  return /apenas testes unit[áa]rios|sem altera[çc][ãa]o visual/i.test(combinado);
}

/**
 * Infere a área amigável do app beneficiada por um ajuste interno de sistema/segurança.
 */
export function inferirAreaSistema(texto: string): string {
  const t = texto.toLowerCase();
  if (
    t.includes("partida") ||
    t.includes("placar") ||
    t.includes("evento") ||
    t.includes("goleiro")
  ) {
    return "Partidas";
  }
  if (
    t.includes("lista") ||
    t.includes("suplente") ||
    t.includes("convidado") ||
    t.includes("ordem")
  ) {
    return "Lista";
  }
  if (
    t.includes("pix") ||
    t.includes("mercado pago") ||
    t.includes("pagamento") ||
    t.includes("financeiro") ||
    t.includes("comprovante") ||
    t.includes("caixa") ||
    t.includes("webhook")
  ) {
    return "Pagamentos";
  }
  if (t.includes("bot") || t.includes("whatsapp") || t.includes("ephemeral") || t.includes("clima")) {
    return "Bot WhatsApp";
  }
  if (
    t.includes("tema") ||
    t.includes("dark") ||
    t.includes("escuro") ||
    t.includes("claro") ||
    t.includes("visual") ||
    t.includes("contraste") ||
    t.includes("responsiv")
  ) {
    return "Visual e Tema";
  }
  return "Segurança";
}

/**
 * Classifica uma entrega entre novidade de uso visível ao usuário ("uso")
 * e ajuste interno de estabilidade/segurança ("sistema").
 */
export function classificarCategoriaEntrega(
  titulo: string,
  resumo = "",
): CategoriaSugestaoNovidade {
  const t = titulo.trim();
  if (PADROES_CATEGORIA_SISTEMA.some((re) => re.test(t))) {
    return "sistema";
  }
  // Entregas de uso explícitas mesmo que mencionem termos técnicos no resumo
  const ehUsoExplicito =
    /ilha flutuante|barra inferior|barra de menus|2 goleiros fixos|goleiros fixos|substitui[çc][ãa]o do pix manual|redesign da tela offline|regras da partida|mensalistas|plano semanal|compacta[çc][ãa]o em linha/i.test(
      t,
    );
  if (ehUsoExplicito) return "uso";

  if (/\b(?:hardening|hmac|fail-closed|rate limit|rls|ssrf)\b/i.test(`${t} ${resumo}`)) {
    return "sistema";
  }
  return "uso";
}

/**
 * Mantida por compatibilidade: indica se o item é ruído descartável ou bastidor técnico ("sistema").
 */
export function ehEntregaTecnicaInterna(
  titulo: string,
  resumo = "",
): boolean {
  if (ehRuidoInternoDescartavel(titulo, resumo)) return true;
  return classificarCategoriaEntrega(titulo, resumo) === "sistema";
}

/**
 * Remove sobras de markdown, tags de status, preposições órfãs e parênteses vazios/quebrados
 * deixados após retirar nomes de código ou arquivos.
 */
function limparSobrasMarkdown(texto: string): string {
  let limpo = texto
    .replace(/`?\[(?:CONCLU[IÍ]DO|EM ANDAMENTO)\]`?/gi, "")
    .replace(/`[^`]+`/g, "")
    .replace(/`/g, "")
    .replace(/\*\*/g, "")
    .replace(/\s*Validado com .*$/i, "");

  // Remove parênteses vazios ou com sobras quebradas após remoção de backticks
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
    if (/\b(?:em|de|da|do|no|na)\s+(?:e|ou)\s*$/i.test(interno)) {
      return "";
    }
    return match;
  });

  // Limpa preposições órfãs deixadas onde havia `arquivo/identificador`
  limpo = limpo
    .replace(/\b(?:em|no|na|de|da|do|via|para)\s+(?=[,.;:!?)]|$)/gi, "")
    .replace(/\bem\s+e\s+/gi, "e ")
    .replace(/\b(?:de|da|do|em|no|na)\s+e\s+(?=[a-z])/gi, (m) => {
      const prep = m.split(/\s+/)[0];
      return `${prep} `;
    })
    .replace(/\bem\s+para\b/gi, "para")
    .replace(/\bCriada\s+e\s+migration\s+incremental\b/gi, "Criado ajuste interno")
    .replace(/\bCriada\s+em\s+e\b/gi, "Criado ajuste");

  return limpo
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/,\s*,+/g, ",")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .replace(/\(\s*\)/g, "")
    .replace(/:\s*,/g, ":")
    .replace(/\s*→\s*/g, " > ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Fecha um texto dentro do limite como frase completa, sem nunca terminar em "..." ou "…".
 */
export function fecharFraseCompleta(
  texto: string,
  limite: number,
  adicionarPontoFinal = true,
): string {
  const limpo = texto.replace(/\s+/g, " ").replace(/[…]+$/g, "").replace(/\.{3,}$/g, "").trim();
  if (!limpo) return "";

  const finalizar = (t: string) => {
    const semSobra = t
      .replace(/[\s,.;:/\\\-–—]+$/, "")
      .replace(/\s+\b(?:e|ou|de|da|do|das|dos|em|no|na|nos|nas|com|para|por|que|a|o|as|os)$/i, "")
      .replace(/[\s,.;:/\\\-–—]+$/, "")
      .trim();
    if (!semSobra) return "";
    if (!adicionarPontoFinal) return semSobra;
    return /[.!?]$/.test(semSobra) ? semSobra : `${semSobra}.`;
  };

  if (limpo.length <= limite) {
    if (!adicionarPontoFinal) return limpo;
    return /[.!?]$/.test(limpo) ? limpo : `${limpo}.`;
  }

  const margem = adicionarPontoFinal ? Math.max(10, limite - 1) : limite;
  const trecho = limpo.slice(0, margem);

  // 1. Tenta fechar no fim de uma frase inteira dentro do limite
  const ultimoPonto = Math.max(
    trecho.lastIndexOf(". "),
    trecho.lastIndexOf("! "),
    trecho.lastIndexOf("? "),
    trecho.endsWith(".") ? trecho.length - 1 : -1,
  );
  if (ultimoPonto >= 28) {
    return trecho.slice(0, ultimoPonto + 1).trim();
  }

  // 2. Tenta fechar antes de uma vírgula, travessão ou ponto e vírgula
  const ultimaPausa = Math.max(
    trecho.lastIndexOf(", "),
    trecho.lastIndexOf("; "),
    trecho.lastIndexOf(" — "),
    trecho.lastIndexOf(" - "),
  );
  if (ultimaPausa >= 32) {
    return finalizar(trecho.slice(0, ultimaPausa));
  }

  // 3. Recua até o último espaço e limpa conectivos finais soltos
  const ultimoEspaco = trecho.lastIndexOf(" ");
  const corte = ultimoEspaco > 20 ? trecho.slice(0, ultimoEspaco) : trecho;
  return finalizar(corte);
}

/**
 * Mantida por compatibilidade: agora fecha frase completa sem reticências.
 */
export function truncarFraseLimpa(texto: string, limite: number): string {
  return fecharFraseCompleta(texto, limite, false);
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
      .replace(/ilha flutuante retr[áa]til(?:\s*\(?liquid glass\)?)?/gi, "barra de menus flutuante")
      .replace(/liquid glass/gi, "visual translúcido")
      .replace(/barra inferior mobile/gi, "barra de menus no celular")
      .replace(/barra inferior/gi, "barra de menus")
      .replace(/\bephemeralMessage\b/gi, "mensagens temporárias")
      .replace(/\btry\/catch\b/gi, "tratamento de erros")
      .replace(/\bmigration(?:s)?\s+incremental\b/gi, "ajuste interno")
      .replace(/\bmigrations?\b/gi, "atualização interna")
      .replace(/\bdas?\s+\d+\s+rotas?\b/gi, "do sistema")
      .replace(/\bnas?\s+rotas?\b/gi, "no sistema")
      .replace(/\brotas?\s+(?:cr[íi]ticas?|de)\b/gi, "áreas de")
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
    tituloUsuario: fecharFraseCompleta(titulo || "Nova melhoria no app", 65, false),
    descricaoUsuario: fecharFraseCompleta(descricao, 145, true),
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
 * descartando apenas ruído de pipeline/dev e classificando cada item entre "uso" e "sistema".
 */
export function extrairEntregasRecentesStatusMd(
  markdown: string,
  limite = 28,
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
      const matchDataBr = `${matchBullet[1]} ${matchBullet[2]}`.match(
        /\b(\d{2})\/(\d{2})\/(\d{4})\b/,
      );
      const dataIso = matchDataBr
        ? `${matchDataBr[3]}-${matchDataBr[2]}-${matchDataBr[1]}`
        : undefined;

      const tituloLimpo = limparSobrasMarkdown(
        matchBullet[1].replace(/\s*\([^)]*\)\s*/g, " "),
      )
        .replace(/:\s*$/, "")
        .trim();

      const resumoLimpo = limparSobrasMarkdown(matchBullet[2])
        .replace(/^:\s*/, "")
        .trim();

      if (!tituloLimpo || ehRuidoInternoDescartavel(tituloLimpo, resumoLimpo)) {
        entregaAtual = null;
        continue;
      }

      const categoriaSugerida = classificarCategoriaEntrega(
        tituloLimpo,
        resumoLimpo,
      );
      const areaSistema = inferirAreaSistema(`${tituloLimpo} ${resumoLimpo}`);

      entregaAtual = {
        id: `item-${entregas.length + 1}`,
        tituloBruto: fecharFraseCompleta(tituloLimpo, 120, false),
        resumoBruto: fecharFraseCompleta(resumoLimpo, 260, Boolean(resumoLimpo)),
        categoriaSugerida,
        areaSistema,
        dataIso,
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
        entregaAtual.resumoBruto = fecharFraseCompleta(combinado, 260, true);
        entregaAtual.categoriaSugerida = classificarCategoriaEntrega(
          entregaAtual.tituloBruto,
          entregaAtual.resumoBruto,
        );
        entregaAtual.areaSistema = inferirAreaSistema(
          `${entregaAtual.tituloBruto} ${entregaAtual.resumoBruto}`,
        );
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
    t.includes("ilha flutuante") ||
    t.includes("barra inferior") ||
    t.includes("barra de menus") ||
    t.includes("navegação") ||
    t.includes("navegacao")
  ) {
    return { caminhoMenu: "Início", publicoAlvo: "jogadores" };
  }
  if (t.includes("goleiros fixos") || t.includes("goleiro fixo")) {
    return { caminhoMenu: "Partidas", publicoAlvo: "jogadores" };
  }
  if (
    t.includes("regras da partida") ||
    t.includes("configura") ||
    t.includes("bot whatsapp") ||
    t.includes("whatsapp") ||
    t.includes("ephemeral") ||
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
  if (t.includes("lista") || t.includes("suplente") || t.includes("convidado")) {
    return { caminhoMenu: "Lista", publicoAlvo: "jogadores" };
  }
  return { caminhoMenu: "Início", publicoAlvo: "jogadores" };
}

function formatarListaPortugues(itens: readonly string[]): string {
  if (itens.length === 0) return "";
  if (itens.length === 1) return itens[0];
  if (itens.length === 2) return `${itens[0]} e ${itens[1]}`;
  return `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}`;
}

/**
 * Condensa 1 ou mais ajustes internos de sistema/segurança em um único comunicado
 * limpo e amigável, sem expor termos técnicos ao usuário final.
 */
export function montarResumoSistemaSemJargao(
  itensSistema: readonly SugestaoNovidadeItem[],
): RascunhoPublicacaoNovidade | null {
  if (itensSistema.length === 0) return null;

  const areasUnicas: string[] = [];
  for (const item of itensSistema) {
    const area =
      item.areaSistema?.trim() ||
      inferirAreaSistema(`${item.tituloUsuario} ${item.descricaoUsuario} ${item.caminhoMenu}`);
    if (area && !areasUnicas.includes(area)) {
      areasUnicas.push(area);
    }
  }

  const areasFormatadas = formatarListaPortugues(
    areasUnicas.length > 0 ? areasUnicas : ["Segurança"],
  );

  if (itensSistema.length === 1) {
    return {
      titulo: "Melhoria de segurança e estabilidade",
      mensagem: `Fizemos ajustes internos de segurança e estabilidade em ${areasFormatadas} para deixar o app mais rápido e confiável no dia a dia.`,
      categoria: "sistema",
    };
  }

  return {
    titulo: "Melhorias de segurança e estabilidade",
    mensagem: `Realizamos ajustes internos de segurança, correções e estabilidade nas áreas de ${areasFormatadas} para deixar o Peneira FC mais rápido e confiável. Recomendamos atualizar o app.`,
    categoria: "sistema",
  };
}

/**
 * Monta 1 ou mais publicações prontas a partir dos itens marcados:
 * - Separa novidades de uso e ajustes de sistema (resumidos sem jargões em 1 publicação única)
 * - Quebra novidades de uso em mais publicações quando passar do limite confortável no celular
 */
export function montarPublicacoesNovidadeSelecionada(
  itens: readonly SugestaoNovidadeItem[],
): RascunhoPublicacaoNovidade[] {
  if (itens.length === 0) return [];

  const itensUso = itens.filter((i) => i.categoria !== "sistema");
  const itensSistema = itens.filter((i) => i.categoria === "sistema");
  const publicacoes: RascunhoPublicacaoNovidade[] = [];

  if (itensUso.length === 1) {
    const unico = itensUso[0];
    publicacoes.push({
      titulo: unico.tituloUsuario.slice(0, 120),
      mensagem: `${unico.caminhoMenu}: ${unico.descricaoUsuario}`.slice(0, 1000),
      categoria: "uso",
    });
  } else if (itensUso.length > 1) {
    const blocos: SugestaoNovidadeItem[][] = [];
    let blocoAtual: SugestaoNovidadeItem[] = [];
    let tamanhoAtual = 0;

    for (const item of itensUso) {
      const linha = `• ${item.caminhoMenu} — ${item.tituloUsuario}: ${item.descricaoUsuario}`;
      const novoTamanho =
        blocoAtual.length === 0 ? linha.length : tamanhoAtual + 1 + linha.length;

      if (
        blocoAtual.length > 0 &&
        (blocoAtual.length >= MAX_ITENS_USO_POR_PUBLICACAO ||
          novoTamanho > LIMITE_CHARS_PUBLICACAO_CONFORTO)
      ) {
        blocos.push(blocoAtual);
        blocoAtual = [item];
        tamanhoAtual = linha.length;
      } else {
        blocoAtual.push(item);
        tamanhoAtual = novoTamanho;
      }
    }
    if (blocoAtual.length > 0) {
      blocos.push(blocoAtual);
    }

    const totalUso = blocos.length;
    blocos.forEach((bloco, idx) => {
      if (bloco.length === 1) {
        const unico = bloco[0];
        publicacoes.push({
          titulo: unico.tituloUsuario.slice(0, 120),
          mensagem: `${unico.caminhoMenu}: ${unico.descricaoUsuario}`.slice(0, 1000),
          categoria: "uso",
        });
        return;
      }

      const linhas = bloco.map(
        (item) =>
          `• ${item.caminhoMenu} — ${item.tituloUsuario}: ${item.descricaoUsuario}`,
      );
      publicacoes.push({
        titulo:
          totalUso === 1
            ? "Novidades no Peneira FC"
            : `Novidades no Peneira FC (Parte ${idx + 1}/${totalUso})`,
        mensagem: linhas.join("\n").slice(0, 1000),
        categoria: "uso",
      });
    });
  }

  const resumoSistema = montarResumoSistemaSemJargao(itensSistema);
  if (resumoSistema) {
    publicacoes.push(resumoSistema);
  }

  return publicacoes;
}

/**
 * Monta título e mensagem diretos ao ponto para publicação a partir dos itens marcados.
 * Mantida para compatibilidade com chamadas legadas; retorna a primeira publicação gerada.
 */
export function montarRascunhoNovidadeSelecionada(
  itens: SugestaoNovidadeItem[],
): { titulo: string; mensagem: string } {
  const primeira = montarPublicacoesNovidadeSelecionada(itens)[0];
  if (!primeira) {
    return { titulo: "", mensagem: "" };
  }
  return { titulo: primeira.titulo, mensagem: primeira.mensagem };
}

/**
 * Gera sugestão curta, completa (sem "...") e curiosa para notificação Web Push no celular
 * a partir dos rascunhos prontos para publicação.
 */
export function sugerirTextoPushNovidade(
  rascunhos: ReadonlyArray<{ titulo: string; mensagem: string }>,
): { titulo: string; mensagem: string } {
  const validos = rascunhos.filter(
    (r) => r.titulo.trim().length > 0 || r.mensagem.trim().length > 0,
  );
  if (validos.length === 0) {
    return { titulo: "", mensagem: "" };
  }

  if (validos.length === 1) {
    const unico = validos[0];
    const tituloBase = unico.titulo.trim() || "Novidade no Peneira FC";
    const tituloComEmoji = tituloBase.startsWith("✨")
      ? tituloBase
      : `✨ ${tituloBase}`;

    const partes = unico.mensagem.split(":");
    const caminho = partes.length > 1 ? partes[0].trim() : "";
    const msgCurta =
      caminho && caminho.length <= 35
        ? `Tem novidade esperando por você em ${caminho}. Toque para conferir!`
        : "Acabou de chegar novidade no Peneira FC pra melhorar sua pelada. Toque e veja!";

    return {
      titulo: fecharFraseCompleta(tituloComEmoji, 60, false),
      mensagem: fecharFraseCompleta(msgCurta, 130, true),
    };
  }

  return {
    titulo: `✨ ${validos.length} novidades fresquinhas no app!`,
    mensagem: `Acabamos de liberar ${validos.length} melhorias no Peneira FC pra deixar a pelada ainda melhor. Toque para conferir!`,
  };
}

/**
 * Converte data (YYYY-MM-DD) e hora (HH:mm) no fuso informado para ISO UTC.
 * Retorna null se o formato for inválido.
 */
export function converterDataHoraFusoParaIso(
  data: string,
  hora: string,
  fuso = "America/Sao_Paulo",
): string | null {
  const mData = data.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const mHora = hora.trim().match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!mData || !mHora) return null;

  const ano = Number(mData[1]);
  const mes = Number(mData[2]);
  const dia = Number(mData[3]);
  const h = Number(mHora[1]);
  const min = Number(mHora[2]);

  const dt = criarDataNoFuso(ano, mes, dia, h, min, fuso);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toISOString();
}
