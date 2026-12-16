export type ChavePermissaoGestao =
  | "tela.gestao"
  | "tela.pendentes"
  | "tela.sorteio"
  | "tela.membros"
  | "tela.presenca"
  | "tela.financeiro"
  | "tela.logs"
  | "lista.liberar"
  | "lista.fechar"
  | "lista.inscrever_outro"
  | "lista.remover_outro"
  | "lista.promover"
  | "lista.trocar_pgto"
  | "jogo.cancelar"
  | "fin.aprovar_pix"
  | "fin.contestar_estornar"
  | "fin.caixa"
  | "pend.gerenciar"
  | "mem.editar"
  | "mem.papeis"
  | "mem.senha_inativar"
  | "mem.advertencias"
  | "sort.gerar"
  | "sort.extras_confirmar"
  | "sort.estrelas_jogo"
  | "col.editar"
  | "col.excluir"
  | "part.operar"
  | "cfg.dados"
  | "cfg.lista"
  | "cfg.convidados"
  | "cfg.partida"
  | "cfg.bot"
  | "cfg.convite"
  | "cfg.editar_jogador";

export type ChavePermissaoJogador =
  | "jog.ranking"
  | "jog.historico"
  | "jog.partidas"
  | "jog.mural_carta"
  | "jog.pix_valor"
  | "jog.status_pgto_lista"
  | "jog.compartilhar_wpp";

export type MapaPermissoesGestao = Record<ChavePermissaoGestao, boolean>;
export type MapaPermissoesJogador = Record<ChavePermissaoJogador, boolean>;

export interface PermissoesGrupoConfig {
  adm: MapaPermissoesGestao;
  fiscal: MapaPermissoesGestao;
  jogador: MapaPermissoesJogador;
}

export interface ItemCatalogoGestao {
  key: ChavePermissaoGestao;
  label: string;
  padraoAdm: boolean;
  padraoFiscal: boolean;
}

export interface GrupoCatalogoGestao {
  id: string;
  titulo: string;
  itens: ItemCatalogoGestao[];
}

export interface ItemCatalogoJogador {
  key: ChavePermissaoJogador;
  label: string;
  padrao: boolean;
}

export interface GrupoCatalogoJogador {
  id: string;
  titulo: string;
  itens: ItemCatalogoJogador[];
}

export const CATALOGO_PERMISSOES_GESTAO: GrupoCatalogoGestao[] = [
  {
    id: "telas",
    titulo: "Telas de Gestão",
    itens: [
      { key: "tela.gestao", label: "Acessar Painel de Gestão (/gestao)", padraoAdm: true, padraoFiscal: true },
      { key: "tela.pendentes", label: "Acessar Pendentes (/gestao/pendentes)", padraoAdm: true, padraoFiscal: true },
      { key: "tela.sorteio", label: "Acessar Sorteio (/gestao/sorteio)", padraoAdm: true, padraoFiscal: true },
      { key: "tela.membros", label: "Acessar Membros (/gestao/membros)", padraoAdm: true, padraoFiscal: false },
      { key: "tela.presenca", label: "Acessar Presença (/gestao/presenca)", padraoAdm: true, padraoFiscal: true },
      { key: "tela.financeiro", label: "Acessar Financeiro (/gestao/financeiro)", padraoAdm: true, padraoFiscal: true },
      { key: "tela.logs", label: "Acessar Logs (/gestao/logs)", padraoAdm: true, padraoFiscal: true },
    ],
  },
  {
    id: "lista",
    titulo: "Lista e Jogo",
    itens: [
      { key: "lista.liberar", label: "Liberar lista manualmente antes do horário", padraoAdm: true, padraoFiscal: true },
      { key: "lista.fechar", label: "Fechar ou reabrir lista manualmente", padraoAdm: true, padraoFiscal: true },
      { key: "lista.inscrever_outro", label: "Inscrever membro manualmente na lista", padraoAdm: true, padraoFiscal: false },
      { key: "lista.remover_outro", label: "Remover outro jogador da lista", padraoAdm: true, padraoFiscal: false },
      { key: "lista.promover", label: "Promover suplente manualmente na lista", padraoAdm: true, padraoFiscal: true },
      { key: "lista.trocar_pgto", label: "Alterar forma de pagamento de terceiros", padraoAdm: true, padraoFiscal: false },
      { key: "jogo.cancelar", label: "Cancelar jogo do dia (emergência)", padraoAdm: true, padraoFiscal: false },
    ],
  },
  {
    id: "financeiro",
    titulo: "Financeiro e Caixa",
    itens: [
      { key: "fin.aprovar_pix", label: "Aprovar Pix manualmente (lista e alerta)", padraoAdm: true, padraoFiscal: false },
      { key: "fin.contestar_estornar", label: "Contestar ou estornar pagamento", padraoAdm: true, padraoFiscal: false },
      { key: "fin.caixa", label: "Movimentar, fechar e reabrir Caixa Mensal", padraoAdm: true, padraoFiscal: false },
    ],
  },
  {
    id: "membros",
    titulo: "Membros e Pendentes",
    itens: [
      { key: "pend.gerenciar", label: "Aprovar, recusar ou adiar pendentes", padraoAdm: true, padraoFiscal: true },
      { key: "mem.editar", label: "Editar dados, apelido, posição e estrelas", padraoAdm: true, padraoFiscal: false },
      { key: "mem.papeis", label: "Alterar papéis (promover/rebaixar ADM/Fiscal)", padraoAdm: true, padraoFiscal: false },
      { key: "mem.senha_inativar", label: "Resetar senha ou inativar membro", padraoAdm: true, padraoFiscal: false },
      { key: "mem.advertencias", label: "Aplicar e revogar advertências", padraoAdm: true, padraoFiscal: false },
    ],
  },
  {
    id: "sorteio_partidas",
    titulo: "Sorteio, Coletes e Partidas",
    itens: [
      { key: "sort.gerar", label: "Gerar sorteio automático e montagem manual", padraoAdm: true, padraoFiscal: true },
      { key: "sort.extras_confirmar", label: "Liberar +2 sorteios extras e confirmar times", padraoAdm: true, padraoFiscal: true },
      { key: "sort.estrelas_jogo", label: "Ajustar estrelas pontuais na inscrição", padraoAdm: true, padraoFiscal: true },
      { key: "col.editar", label: "Criar e editar cores de coletes", padraoAdm: true, padraoFiscal: true },
      { key: "col.excluir", label: "Excluir cores de coletes", padraoAdm: true, padraoFiscal: false },
      { key: "part.operar", label: "Iniciar, pausar, registrar gols e encerrar dia", padraoAdm: true, padraoFiscal: true },
    ],
  },
  {
    id: "config",
    titulo: "Configurações do Grupo",
    itens: [
      { key: "cfg.dados", label: "Editar Dados do Grupo (Pix, local, horário)", padraoAdm: true, padraoFiscal: false },
      { key: "cfg.lista", label: "Editar regras de Lista e Convidados (geral)", padraoAdm: true, padraoFiscal: false },
      { key: "cfg.convidados", label: "Ajustar apenas regra de convidados", padraoAdm: true, padraoFiscal: true },
      { key: "cfg.partida", label: "Editar Regras da Partida", padraoAdm: true, padraoFiscal: false },
      { key: "cfg.bot", label: "Configurar Bot WhatsApp", padraoAdm: true, padraoFiscal: false },
      { key: "cfg.convite", label: "Renovar link de convite do grupo", padraoAdm: true, padraoFiscal: false },
      { key: "cfg.editar_jogador", label: "Configurar o que o Jogador pode ver", padraoAdm: true, padraoFiscal: false },
    ],
  },
];

export const CATALOGO_PERMISSOES_JOGADOR: GrupoCatalogoJogador[] = [
  {
    id: "jog_nav",
    titulo: "Abas e Telas Visíveis",
    itens: [
      { key: "jog.ranking", label: "Ver aba Ranking e perfil público dos colegas", padrao: true },
      { key: "jog.historico", label: "Ver aba Histórico de rodadas anteriores", padrao: true },
      { key: "jog.partidas", label: "Ver placar ao vivo e estatísticas em Partidas", padrao: true },
    ],
  },
  {
    id: "jog_inicio",
    titulo: "Tela Início e Lista",
    itens: [
      { key: "jog.mural_carta", label: "Ver Mural de Avisos e Carta do Jogador", padrao: true },
      { key: "jog.pix_valor", label: "Ver chave Pix e valor do jogo no Início", padrao: true },
      { key: "jog.status_pgto_lista", label: "Ver status de pagamento dos colegas na Lista", padrao: true },
      { key: "jog.compartilhar_wpp", label: "Ver botão de compartilhar lista no WhatsApp", padrao: true },
    ],
  },
];

function criarMapaPadraoGestao(papel: "adm" | "fiscal"): MapaPermissoesGestao {
  const mapa = {} as MapaPermissoesGestao;
  for (const grupo of CATALOGO_PERMISSOES_GESTAO) {
    for (const item of grupo.itens) {
      mapa[item.key] = papel === "adm" ? item.padraoAdm : item.padraoFiscal;
    }
  }
  return mapa;
}

function criarMapaPadraoJogador(): MapaPermissoesJogador {
  const mapa = {} as MapaPermissoesJogador;
  for (const grupo of CATALOGO_PERMISSOES_JOGADOR) {
    for (const item of grupo.itens) {
      mapa[item.key] = item.padrao;
    }
  }
  return mapa;
}

export function criarPermissoesPadrao(): PermissoesGrupoConfig {
  return {
    adm: criarMapaPadraoGestao("adm"),
    fiscal: criarMapaPadraoGestao("fiscal"),
    jogador: criarMapaPadraoJogador(),
  };
}

export const PERMISSOES_PADRAO: PermissoesGrupoConfig = criarPermissoesPadrao();

/**
 * Mescla permissões salvas no JSONB do grupo com os valores padrão atuais.
 */
export function resolverPermissoesGrupo(raw: unknown): PermissoesGrupoConfig {
  const padrao = criarPermissoesPadrao();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return padrao;
  }

  const obj = raw as Record<string, unknown>;
  const admRaw =
    obj.adm && typeof obj.adm === "object" && !Array.isArray(obj.adm)
      ? (obj.adm as Record<string, unknown>)
      : {};
  const fiscalRaw =
    obj.fiscal && typeof obj.fiscal === "object" && !Array.isArray(obj.fiscal)
      ? (obj.fiscal as Record<string, unknown>)
      : {};
  const jogadorRaw =
    obj.jogador && typeof obj.jogador === "object" && !Array.isArray(obj.jogador)
      ? (obj.jogador as Record<string, unknown>)
      : {};

  for (const chave of Object.keys(padrao.adm) as ChavePermissaoGestao[]) {
    if (typeof admRaw[chave] === "boolean") {
      padrao.adm[chave] = admRaw[chave] as boolean;
    }
    if (typeof fiscalRaw[chave] === "boolean") {
      padrao.fiscal[chave] = fiscalRaw[chave] as boolean;
    }
  }

  for (const chave of Object.keys(padrao.jogador) as ChavePermissaoJogador[]) {
    if (typeof jogadorRaw[chave] === "boolean") {
      padrao.jogador[chave] = jogadorRaw[chave] as boolean;
    }
  }

  return padrao;
}

export type PapelEditorPermissoes = "superadmin" | "adm" | "fiscal";

/**
 * Aplica a trava hierárquica:
 * - Superadmin edita adm, fiscal e jogador.
 * - ADM edita apenas fiscal (limitado ao que o ADM possui) e jogador (se cfg.editar_jogador).
 * - Fiscal edita apenas jogador (se cfg.editar_jogador estiver ativo para ADM e Fiscal).
 */
export function aplicarCascataHierarquia(
  atual: PermissoesGrupoConfig,
  entrada: Partial<{
    adm: Partial<Record<ChavePermissaoGestao, boolean>>;
    fiscal: Partial<Record<ChavePermissaoGestao, boolean>>;
    jogador: Partial<Record<ChavePermissaoJogador, boolean>>;
  }>,
  papelEditor: PapelEditorPermissoes,
): PermissoesGrupoConfig {
  const proximo: PermissoesGrupoConfig = {
    adm: { ...atual.adm },
    fiscal: { ...atual.fiscal },
    jogador: { ...atual.jogador },
  };

  if (papelEditor === "superadmin" && entrada.adm) {
    for (const chave of Object.keys(proximo.adm) as ChavePermissaoGestao[]) {
      if (typeof entrada.adm[chave] === "boolean") {
        proximo.adm[chave] = entrada.adm[chave] as boolean;
      }
    }
  }

  if ((papelEditor === "superadmin" || papelEditor === "adm") && entrada.fiscal) {
    for (const chave of Object.keys(proximo.fiscal) as ChavePermissaoGestao[]) {
      if (typeof entrada.fiscal[chave] === "boolean") {
        const valor = entrada.fiscal[chave] as boolean;
        proximo.fiscal[chave] = papelEditor === "adm" ? valor && proximo.adm[chave] : valor;
      }
    }
  }

  const admPodeEditarJogador = proximo.adm["cfg.editar_jogador"];
  const fiscalPodeEditarJogador = admPodeEditarJogador && proximo.fiscal["cfg.editar_jogador"];
  const podeEditarJogador =
    papelEditor === "superadmin" ||
    (papelEditor === "adm" && admPodeEditarJogador) ||
    (papelEditor === "fiscal" && fiscalPodeEditarJogador);

  if (podeEditarJogador && entrada.jogador) {
    for (const chave of Object.keys(proximo.jogador) as ChavePermissaoJogador[]) {
      if (typeof entrada.jogador[chave] === "boolean") {
        proximo.jogador[chave] = entrada.jogador[chave] as boolean;
      }
    }
  }

  return proximo;
}

export function temPermissaoGestao(
  opcoes: {
    isSuperadmin?: boolean;
    modoJogadorSimulado?: boolean;
    papelAdm?: boolean;
    papelFiscal?: boolean;
    permissoes: PermissoesGrupoConfig;
  },
  chave: ChavePermissaoGestao,
): boolean {
  if (opcoes.modoJogadorSimulado) {
    return false;
  }
  if (opcoes.isSuperadmin) {
    return true;
  }
  if (opcoes.papelAdm) {
    return Boolean(opcoes.permissoes.adm[chave]);
  }
  if (opcoes.papelFiscal) {
    return Boolean(opcoes.permissoes.adm[chave] && opcoes.permissoes.fiscal[chave]);
  }
  return false;
}

export function temVisibilidadeJogador(
  opcoes: {
    isSuperadmin?: boolean;
    modoJogadorSimulado?: boolean;
    papelAdm?: boolean;
    papelFiscal?: boolean;
    permissoes: PermissoesGrupoConfig;
  },
  chave: ChavePermissaoJogador,
): boolean {
  if (!opcoes.modoJogadorSimulado && (opcoes.isSuperadmin || opcoes.papelAdm || opcoes.papelFiscal)) {
    return true;
  }
  return Boolean(opcoes.permissoes.jogador[chave]);
}
