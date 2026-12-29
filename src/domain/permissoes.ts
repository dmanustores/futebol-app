export type ChavePermissaoGestao =
  | "pend.gerenciar"
  | "grupo.convidar"
  | "lista.controle"
  | "lista.inscritos"
  | "jogo.cancelar"
  | "tela.financeiro"
  | "fin.aprovar_pix"
  | "fin.contestar_estornar"
  | "fin.caixa"
  | "fin.caixa_excluir"
  | "tela.membros"
  | "mem.estrelas"
  | "mem.editar"
  | "mem.admin"
  | "tela.presenca"
  | "mem.advertencias"
  | "sorteio.gerenciar"
  | "sort.estrelas_jogo"
  | "sort.ver_estrelas"
  | "col.gerenciar"
  | "part.operar"
  | "tela.logs"
  | "cfg.grupo"
  | "cfg.convidados"
  | "cfg.bot"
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
    id: "lista",
    titulo: "Lista e Pendentes",
    itens: [
      { key: "pend.gerenciar", label: "Pendentes: visualizar e aprovar/recusar cadastros", padraoAdm: true, padraoFiscal: true },
      { key: "grupo.convidar", label: "Convidar: copiar e compartilhar link de convite do grupo", padraoAdm: true, padraoFiscal: true },
      { key: "lista.controle", label: "Abrir, fechar, reabrir lista e promover suplentes", padraoAdm: true, padraoFiscal: true },
      { key: "lista.inscritos", label: "Inscrever, remover jogadores e trocar pagamento", padraoAdm: true, padraoFiscal: false },
      { key: "jogo.cancelar", label: "Cancelar jogo do dia (emergência)", padraoAdm: true, padraoFiscal: false },
    ],
  },
  {
    id: "sorteio_partidas",
    titulo: "Sorteio, Coletes e Partidas",
    itens: [
      { key: "sorteio.gerenciar", label: "Acessar Sorteio, sortear/ajustar manual, +2 extras e confirmar", padraoAdm: true, padraoFiscal: true },
      { key: "sort.estrelas_jogo", label: "Ajustar estrelas pontuais na inscrição", padraoAdm: true, padraoFiscal: true },
      { key: "sort.ver_estrelas", label: "Ver estrelas e distribuição nos times (desligue para ocultar)", padraoAdm: true, padraoFiscal: true },
      { key: "col.gerenciar", label: "Criar, editar e excluir cores de coletes", padraoAdm: true, padraoFiscal: true },
      { key: "part.operar", label: "Iniciar, pausar, registrar gols, encerrar e reabrir dia", padraoAdm: true, padraoFiscal: true },
    ],
  },
  {
    id: "financeiro",
    titulo: "Financeiro e Caixa",
    itens: [
      { key: "tela.financeiro", label: "Acessar Financeiro e rodadas (/gestao/financeiro)", padraoAdm: true, padraoFiscal: true },
      { key: "fin.aprovar_pix", label: "Aprovar Pix manualmente (lista e alerta)", padraoAdm: true, padraoFiscal: false },
      { key: "fin.contestar_estornar", label: "Contestar ou estornar pagamento", padraoAdm: true, padraoFiscal: false },
      { key: "fin.caixa", label: "Movimentar, fechar e reabrir Caixa Mensal", padraoAdm: true, padraoFiscal: false },
      { key: "fin.caixa_excluir", label: "Excluir lançamentos manuais e abertura de caixa (de qualquer membro)", padraoAdm: true, padraoFiscal: false },
    ],
  },
  {
    id: "membros_presenca",
    titulo: "Membros, Presença e Logs",
    itens: [
      { key: "tela.membros", label: "Acessar Membros (/gestao/membros — vê telefones e estrelas)", padraoAdm: true, padraoFiscal: false },
      { key: "mem.estrelas", label: "Editar estrelas dos membros", padraoAdm: true, padraoFiscal: false },
      { key: "mem.editar", label: "Editar nome, apelido, telefone e posição", padraoAdm: true, padraoFiscal: false },
      { key: "mem.admin", label: "Resetar senha e inativar membros", padraoAdm: true, padraoFiscal: false },
      { key: "tela.presenca", label: "Acessar Presença e marcar faltas (/gestao/presenca)", padraoAdm: true, padraoFiscal: true },
      { key: "mem.advertencias", label: "Aplicar e revogar advertências", padraoAdm: true, padraoFiscal: false },
      { key: "tela.logs", label: "Acessar Logs de auditoria (/gestao/logs)", padraoAdm: true, padraoFiscal: true },
    ],
  },
  {
    id: "config",
    titulo: "Configurações do Grupo",
    itens: [
      { key: "cfg.grupo", label: "Editar Dados do Grupo, Lista, Partida e Convite", padraoAdm: true, padraoFiscal: false },
      { key: "cfg.convidados", label: "Ajustar apenas regra de convidados", padraoAdm: true, padraoFiscal: true },
      { key: "cfg.bot", label: "Configurar Bot WhatsApp", padraoAdm: true, padraoFiscal: false },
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
      { key: "jog.mural_carta", label: "Ver Mural de Avisos no Início", padrao: true },
      { key: "jog.pix_valor", label: "Ver chave Pix e valor do jogo no Início e Lista", padrao: true },
      { key: "jog.status_pgto_lista", label: "Ver status de pagamento dos colegas na Lista", padrao: true },
      { key: "jog.compartilhar_wpp", label: "Ver botão de compartilhar lista no WhatsApp", padrao: true },
    ],
  },
];

export type IdPresetFiscal = "operacao_dia" | "so_campo" | "somente_leitura";

export interface PresetFiscalDefinicao {
  id: IdPresetFiscal;
  label: string;
  descricao: string;
  chavesAtivas: ChavePermissaoGestao[];
}

export const PRESETS_FISCAL: PresetFiscalDefinicao[] = [
  {
    id: "operacao_dia",
    label: "Operação do dia (Padrão)",
    descricao: "Lista, Sorteio, Partidas, Presença, Pendentes, Convidados, Financeiro e Logs",
    chavesAtivas: [
      "pend.gerenciar",
      "grupo.convidar",
      "lista.controle",
      "sorteio.gerenciar",
      "sort.estrelas_jogo",
      "col.gerenciar",
      "part.operar",
      "tela.financeiro",
      "tela.presenca",
      "tela.logs",
      "cfg.convidados",
    ],
  },
  {
    id: "so_campo",
    label: "Só Campo",
    descricao: "Lista (abrir/fechar/promover), Convidados, Sorteio, Coletes e Partidas",
    chavesAtivas: [
      "lista.controle",
      "sorteio.gerenciar",
      "col.gerenciar",
      "part.operar",
      "cfg.convidados",
    ],
  },
  {
    id: "somente_leitura",
    label: "Apenas Leitura",
    descricao: "Visualizar Financeiro e Logs sem alterar lista, sorteio ou membros",
    chavesAtivas: ["tela.financeiro", "tela.logs"],
  },
];

export function aplicarPresetFiscal(
  permissoesAdm: MapaPermissoesGestao,
  presetId: IdPresetFiscal,
): MapaPermissoesGestao {
  const preset = PRESETS_FISCAL.find((p) => p.id === presetId) ?? PRESETS_FISCAL[0];
  const ativas = new Set(preset.chavesAtivas);
  const mapa = {} as MapaPermissoesGestao;
  for (const grupo of CATALOGO_PERMISSOES_GESTAO) {
    for (const item of grupo.itens) {
      mapa[item.key] = ativas.has(item.key) && Boolean(permissoesAdm[item.key]);
    }
  }
  return mapa;
}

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

const TODAS_CHAVES_GESTAO: ChavePermissaoGestao[] = CATALOGO_PERMISSOES_GESTAO.flatMap(
  (g) => g.itens.map((i) => i.key),
);

function resolverValorGestaoComLegado(
  rawMap: Record<string, unknown>,
  chave: ChavePermissaoGestao,
  padrao: boolean,
): boolean {
  if (typeof rawMap[chave] === "boolean") {
    if (
      chave === "pend.gerenciar" &&
      rawMap["sorteio.gerenciar"] === undefined &&
      typeof rawMap["tela.pendentes"] === "boolean"
    ) {
      return Boolean(rawMap["pend.gerenciar"]) && Boolean(rawMap["tela.pendentes"]);
    }
    return rawMap[chave] as boolean;
  }

  const algumDe = (chaves: string[]): boolean | undefined => {
    const presentes = chaves.filter((k) => typeof rawMap[k] === "boolean");
    if (presentes.length === 0) return undefined;
    return presentes.some((k) => rawMap[k] === true);
  };

  switch (chave) {
    case "pend.gerenciar":
      return algumDe(["pend.gerenciar", "tela.pendentes"]) ?? padrao;
    case "lista.controle":
      return algumDe(["lista.liberar", "lista.fechar", "lista.promover"]) ?? padrao;
    case "lista.inscritos":
      return (
        algumDe(["lista.inscrever_outro", "lista.remover_outro", "lista.trocar_pgto"]) ??
        padrao
      );
    case "fin.caixa":
      return typeof rawMap["fin.caixa"] === "boolean"
        ? (rawMap["fin.caixa"] as boolean)
        : padrao;
    case "fin.caixa_excluir":
      if (typeof rawMap["fin.caixa_excluir"] === "boolean") {
        return rawMap["fin.caixa_excluir"] as boolean;
      }
      return typeof rawMap["fin.caixa"] === "boolean"
        ? (rawMap["fin.caixa"] as boolean)
        : padrao;
    case "mem.estrelas":
      return typeof rawMap["mem.editar"] === "boolean"
        ? (rawMap["mem.editar"] as boolean)
        : padrao;
    case "mem.admin":
      return algumDe(["mem.senha_inativar", "mem.papeis"]) ?? padrao;
    case "sorteio.gerenciar": {
      if (rawMap["tela.sorteio"] === false) return false;
      const acao = algumDe(["sort.gerar", "sort.extras_confirmar"]);
      if (acao !== undefined) return acao;
      return typeof rawMap["tela.sorteio"] === "boolean"
        ? (rawMap["tela.sorteio"] as boolean)
        : padrao;
    }
    case "col.gerenciar":
      return algumDe(["col.editar", "col.excluir"]) ?? padrao;
    case "cfg.grupo":
      return (
        algumDe(["cfg.dados", "cfg.lista", "cfg.partida", "cfg.convite"]) ?? padrao
      );
    default:
      return padrao;
  }
}

/**
 * Mescla permissões salvas no JSONB do grupo com os valores padrão atuais,
 * migrando chaves legadas quando o grupo ainda tiver o formato antigo.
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

  for (const chave of TODAS_CHAVES_GESTAO) {
    padrao.adm[chave] = resolverValorGestaoComLegado(
      admRaw,
      chave,
      padrao.adm[chave],
    );
    padrao.fiscal[chave] = resolverValorGestaoComLegado(
      fiscalRaw,
      chave,
      padrao.fiscal[chave],
    );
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
    for (const chave of TODAS_CHAVES_GESTAO) {
      if (typeof entrada.adm[chave] === "boolean") {
        proximo.adm[chave] = entrada.adm[chave] as boolean;
      }
    }
  }

  if ((papelEditor === "superadmin" || papelEditor === "adm") && entrada.fiscal) {
    for (const chave of TODAS_CHAVES_GESTAO) {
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

export interface ContextoPermissaoGrupo {
  isSuperadmin?: boolean;
  modoJogadorSimulado?: boolean;
  papelAdm?: boolean;
  papelFiscal?: boolean;
  permissoes: PermissoesGrupoConfig;
}

export function temPermissaoGestao(
  opcoes: ContextoPermissaoGrupo,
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

export function temAlgumaPermissaoGestao(
  opcoes: ContextoPermissaoGrupo,
): boolean {
  if (opcoes.modoJogadorSimulado) {
    return false;
  }
  if (opcoes.isSuperadmin) {
    return true;
  }
  return TODAS_CHAVES_GESTAO.some((chave) => temPermissaoGestao(opcoes, chave));
}

export function temAcessoTelaMembros(opcoes: ContextoPermissaoGrupo): boolean {
  return (
    temPermissaoGestao(opcoes, "tela.membros") ||
    temPermissaoGestao(opcoes, "mem.estrelas") ||
    temPermissaoGestao(opcoes, "mem.editar") ||
    temPermissaoGestao(opcoes, "mem.admin")
  );
}

export function temAcessoTelaFinanceiro(
  opcoes: ContextoPermissaoGrupo,
): boolean {
  return (
    temPermissaoGestao(opcoes, "tela.financeiro") ||
    temPermissaoGestao(opcoes, "fin.aprovar_pix") ||
    temPermissaoGestao(opcoes, "fin.contestar_estornar") ||
    temPermissaoGestao(opcoes, "fin.caixa") ||
    temPermissaoGestao(opcoes, "fin.caixa_excluir")
  );
}

export function temAcessoTelaPresenca(opcoes: ContextoPermissaoGrupo): boolean {
  return (
    temPermissaoGestao(opcoes, "tela.presenca") ||
    temPermissaoGestao(opcoes, "mem.advertencias")
  );
}

export function temAcessoTelaSorteio(opcoes: ContextoPermissaoGrupo): boolean {
  return (
    temPermissaoGestao(opcoes, "sorteio.gerenciar") ||
    temPermissaoGestao(opcoes, "sort.estrelas_jogo") ||
    temPermissaoGestao(opcoes, "col.gerenciar")
  );
}

export function temAcessoTelaConfiguracoes(
  opcoes: ContextoPermissaoGrupo,
): boolean {
  if (opcoes.modoJogadorSimulado) {
    return false;
  }
  if (opcoes.isSuperadmin || opcoes.papelAdm) {
    return true;
  }
  return (
    temPermissaoGestao(opcoes, "cfg.grupo") ||
    temPermissaoGestao(opcoes, "cfg.convidados") ||
    temPermissaoGestao(opcoes, "cfg.bot") ||
    temPermissaoGestao(opcoes, "cfg.editar_jogador")
  );
}

export function temVisibilidadeJogador(
  opcoes: ContextoPermissaoGrupo,
  chave: ChavePermissaoJogador,
): boolean {
  if (!opcoes.modoJogadorSimulado && (opcoes.isSuperadmin || opcoes.papelAdm || opcoes.papelFiscal)) {
    return true;
  }
  return Boolean(opcoes.permissoes.jogador[chave]);
}

export interface VisibilidadeGestaoPapeis {
  adm: boolean;
  fiscal: boolean;
}

/**
 * Indica quais papéis de gestão locais do grupo (ADM / Fiscal) têm acesso a uma chave,
 * respeitando a hierarquia em que o Fiscal só possui a permissão se o ADM também possuir.
 */
export function obterVisibilidadePapeisPermissao(
  permissoes: PermissoesGrupoConfig,
  chave: ChavePermissaoGestao,
): VisibilidadeGestaoPapeis {
  const adm = Boolean(permissoes.adm[chave]);
  const fiscal = adm && Boolean(permissoes.fiscal[chave]);
  return { adm, fiscal };
}

/**
 * Formata o rótulo textual de quem pode operar determinada ação no grupo
 * ("ADM ou Fiscal", "ADM" ou "Superadmin") para mensagens e avisos na UI.
 */
export function formatarResponsaveisPermissao(
  visibilidade: VisibilidadeGestaoPapeis | null | undefined,
  opcoes?: { fiscalMaiusculo?: boolean; fallback?: string },
): string {
  if (!visibilidade) return opcoes?.fallback ?? "ADM";
  const labelFiscal = opcoes?.fiscalMaiusculo ? "FISCAL" : "Fiscal";
  if (visibilidade.adm && visibilidade.fiscal) return `ADM ou ${labelFiscal}`;
  if (visibilidade.adm) return "ADM";
  return "Superadmin";
}
