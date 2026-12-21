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
 * Extrai os itens recentes de funcionalidades/melhorias registrados no STATUS.md.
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
      const tituloLimpo = matchBullet[1]
        .replace(/\s*\([^)]*\)\s*/g, " ")
        .replace(/`?\[(?:CONCLU[IÍ]DO|EM ANDAMENTO)\]`?/gi, "")
        .replace(/`/g, "")
        .replace(/:\s*$/, "")
        .replace(/\s+/g, " ")
        .trim();

      const resumoLimpo = matchBullet[2]
        .replace(/`?\[(?:CONCLU[IÍ]DO|EM ANDAMENTO)\]`?/gi, "")
        .replace(/`[^`]+`/g, "")
        .replace(/\*\*/g, "")
        .replace(/\s*Validado com .*$/i, "")
        .replace(/^:\s*/, "")
        .replace(/\s+/g, " ")
        .trim();

      if (
        !tituloLimpo ||
        tituloLimpo.toLowerCase().includes("validação pós-edição")
      ) {
        entregaAtual = null;
        continue;
      }

      entregaAtual = {
        id: `item-${entregas.length + 1}`,
        tituloBruto: tituloLimpo.slice(0, 120),
        resumoBruto: resumoLimpo.slice(0, 320),
      };
      entregas.push(entregaAtual);
      continue;
    }

    const matchSubBullet = linha.match(/^\s{2,}-\s+(.*)$/);
    if (matchSubBullet && entregaAtual) {
      const textoLimpo = matchSubBullet[1]
        .replace(/`[^`]+`/g, "")
        .replace(/\*\*/g, "")
        .replace(/\s*Validado com .*$/i, "")
        .replace(/\(\s*\)/g, "")
        .replace(/\s+/g, " ")
        .trim();

      if (textoLimpo && !/^migration\s/i.test(textoLimpo)) {
        const combinado = entregaAtual.resumoBruto
          ? `${entregaAtual.resumoBruto} ${textoLimpo}`
          : textoLimpo;
        entregaAtual.resumoBruto = combinado.slice(0, 320);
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
  if (t.includes("pix") && (t.includes("adm") || t.includes("financeiro"))) {
    return { caminhoMenu: "Mais > Gestão > Financeiro", publicoAlvo: "gestao" };
  }
  if (t.includes("comprovante") || t.includes("pagamento")) {
    return { caminhoMenu: "Minha inscrição", publicoAlvo: "jogadores" };
  }
  if (t.includes("sorteio") || t.includes("colete")) {
    return { caminhoMenu: "Mais > Gestão > Sorteio", publicoAlvo: "gestao" };
  }
  if (t.includes("configura") || t.includes("bot whatsapp") || t.includes("lembrete")) {
    return { caminhoMenu: "Mais > Gestão > Configurações", publicoAlvo: "gestao" };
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
 * Monta título e mensagem prontos para publicação a partir dos itens marcados pelo Superadmin.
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
      mensagem: `${unico.descricaoUsuario}\nOnde acessar: ${unico.caminhoMenu}`.slice(
        0,
        1000,
      ),
    };
  }

  const linhas = itens.map(
    (item) => `• ${item.tituloUsuario} (${item.caminhoMenu}): ${item.descricaoUsuario}`,
  );
  return {
    titulo: `Novidades no Peneira FC (${itens.length} melhorias)`,
    mensagem: linhas.join("\n").slice(0, 1000),
  };
}
