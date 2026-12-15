export const VERSAO_TERMO_LGPD = "2026-12-v2";
export const CONTROLADOR_LGPD = "DmanuStores/Peneira-FC";
export const CANAL_PRIVACIDADE_TELEFONE = "(14) 99615-8430";
export const CANAL_PRIVACIDADE_WHATSAPP_URL =
  "https://wa.me/5514996158430?text=Ol%C3%A1%2C%20preciso%20de%20atendimento%20sobre%20privacidade%20e%20LGPD%20no%20Peneira%20FC.";

export function verificarTermoAtualizado(
  aceitouEm: string | null,
  termoVersao: string | null,
): { aceito: boolean; versaoAtualizada: boolean } {
  const aceito = Boolean(aceitouEm);
  const versaoAtualizada = aceito && termoVersao === VERSAO_TERMO_LGPD;
  return { aceito, versaoAtualizada };
}

export interface EntradaExportacaoLgpd {
  geradoEm: string;
  usuario: {
    id: string;
    nome: string;
    telefone: string;
    email: string | null;
    status: string;
    aceitou_termo_em: string | null;
    termo_versao: string | null;
    google_vinculado: boolean;
    criado_em: string;
  };
  vinculos: Array<{
    id: string;
    grupo_id: string;
    grupo_nome: string | null;
    apelido: string;
    posicao: string;
    status: string;
    mostrar_no_ranking: boolean;
    numero_camisa: number | null;
    criado_em: string;
  }>;
  inscricoes: Array<{
    id: string;
    jogo_id: string;
    grupo_nome: string | null;
    data_jogo: string | null;
    status_jogo: string | null;
    tipo: string;
    situacao: string;
    forma_pagamento: string;
    status_pagamento: string;
    presenca: string | null;
    criado_em: string;
  }>;
  pagamentos: Array<{
    id: string;
    inscricao_id: string;
    valor: number;
    codigo_transacao: string;
    data_hora_pix: string;
    contestado: boolean;
    estornado: boolean;
    criado_em: string;
  }>;
  creditos: Array<{
    id: string;
    grupo_nome: string | null;
    valor: number;
    status: string;
    motivo: string;
    criado_em: string;
    utilizado_em: string | null;
  }>;
  estatisticas: Array<{
    grupo_nome: string | null;
    data_jogo: string;
    posicao: string;
    partidas: number;
    vitorias: number;
    empates: number;
    derrotas: number;
    gols: number;
    assistencias: number;
    gols_sofridos: number;
  }>;
  feedbacks: Array<{
    id: string;
    tipo: string;
    mensagem: string;
    status: string;
    criado_em: string;
  }>;
  dispositivosPushAtivos: number;
}

export function montarPacoteExportacaoLgpd(entrada: EntradaExportacaoLgpd) {
  return {
    metadados: {
      controlador: CONTROLADOR_LGPD,
      canal_privacidade: CANAL_PRIVACIDADE_TELEFONE,
      versao_termo_atual: VERSAO_TERMO_LGPD,
      gerado_em: entrada.geradoEm,
      base_legal_exportacao: "LGPD Art. 18, II e V",
    },
    titular: {
      id: entrada.usuario.id,
      nome: entrada.usuario.nome,
      telefone: entrada.usuario.telefone,
      email: entrada.usuario.email,
      status: entrada.usuario.status,
      aceitou_termo_em: entrada.usuario.aceitou_termo_em,
      termo_versao: entrada.usuario.termo_versao,
      google_vinculado: Boolean(entrada.usuario.google_vinculado),
      criado_em: entrada.usuario.criado_em,
    },
    grupos: entrada.vinculos.map((v) => ({
      id: v.id,
      grupo_id: v.grupo_id,
      grupo_nome: v.grupo_nome,
      apelido: v.apelido,
      posicao: v.posicao,
      status: v.status,
      mostrar_no_ranking: Boolean(v.mostrar_no_ranking),
      numero_camisa: v.numero_camisa,
      criado_em: v.criado_em,
    })),
    inscricoes: entrada.inscricoes.map((i) => ({
      id: i.id,
      jogo_id: i.jogo_id,
      grupo_nome: i.grupo_nome,
      data_jogo: i.data_jogo,
      status_jogo: i.status_jogo,
      tipo: i.tipo,
      situacao: i.situacao,
      forma_pagamento: i.forma_pagamento,
      status_pagamento: i.status_pagamento,
      presenca: i.presenca,
      criado_em: i.criado_em,
    })),
    pagamentos: entrada.pagamentos.map((p) => ({
      id: p.id,
      inscricao_id: p.inscricao_id,
      valor: p.valor,
      codigo_transacao: p.codigo_transacao,
      data_hora_pix: p.data_hora_pix,
      contestado: Boolean(p.contestado),
      estornado: Boolean(p.estornado),
      criado_em: p.criado_em,
    })),
    creditos: entrada.creditos.map((c) => ({
      id: c.id,
      grupo_nome: c.grupo_nome,
      valor: c.valor,
      status: c.status,
      motivo: c.motivo,
      criado_em: c.criado_em,
      utilizado_em: c.utilizado_em,
    })),
    estatisticas_esportivas: entrada.estatisticas.map((e) => ({
      grupo_nome: e.grupo_nome,
      data_jogo: e.data_jogo,
      posicao: e.posicao,
      partidas: e.partidas,
      vitorias: e.vitorias,
      empates: e.empates,
      derrotas: e.derrotas,
      gols: e.gols,
      assistencias: e.assistencias,
      gols_sofridos: e.gols_sofridos,
    })),
    relatos_suporte: entrada.feedbacks.map((f) => ({
      id: f.id,
      tipo: f.tipo,
      mensagem: f.mensagem,
      status: f.status,
      criado_em: f.criado_em,
    })),
    notificacoes_push: {
      dispositivos_ativos: entrada.dispositivosPushAtivos,
    },
  };
}

export function nomeArquivoExportacaoLgpd(agora = new Date()): string {
  const ano = agora.getUTCFullYear();
  const mes = String(agora.getUTCMonth() + 1).padStart(2, "0");
  const dia = String(agora.getUTCDate()).padStart(2, "0");
  return `peneira-fc-meus-dados-${ano}-${mes}-${dia}.json`;
}
