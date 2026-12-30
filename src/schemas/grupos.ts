import { z } from "zod";
import { validarRegrasHorariosGrupo } from "@/src/domain/cronograma";
import {
  extrairConfigLembreteVagas,
  type LembreteVagasConfig,
} from "@/src/domain/lembrete-vagas";
import {
  MAX_VARIANTES_MENSAGEM_BOT,
  normalizarPlanoGrupo,
  type ComandoRodapeBot,
  type EventoBotWhatsapp,
  type PlanoGrupo,
} from "@/src/domain/mensagens-catalogo";
import {
  resolverPermissoesGrupo,
  type PermissoesGrupoConfig,
} from "@/src/domain/permissoes";

export const DIAS_SEMANA = [
  { valor: 0, label: "Domingo" },
  { valor: 1, label: "Segunda-feira" },
  { valor: 2, label: "Terça-feira" },
  { valor: 3, label: "Quarta-feira" },
  { valor: 4, label: "Quinta-feira" },
  { valor: 5, label: "Sexta-feira" },
  { valor: 6, label: "Sábado" },
] as const;

export type RegraEmpateGrupo =
  | "sai_quem_estava_ganhando"
  | "sai_quem_entrou_por_ultimo"
  | "saem_os_dois"
  | "manual";

export type FormaPagamentoGrupo = "pix" | "dinheiro" | "cartao";

export const FORMAS_PAGAMENTO_ORDEM: FormaPagamentoGrupo[] = [
  "pix",
  "dinheiro",
  "cartao",
];

export const FORMAS_PAGAMENTO_PADRAO: FormaPagamentoGrupo[] = [
  "pix",
  "dinheiro",
  "cartao",
];

export function normalizarFormasPagamentoAceitas(
  raw: unknown,
): FormaPagamentoGrupo[] {
  if (!Array.isArray(raw)) return [...FORMAS_PAGAMENTO_PADRAO];
  const conjunto = new Set<FormaPagamentoGrupo>();
  for (const item of raw) {
    if (item === "pix" || item === "dinheiro" || item === "cartao") {
      conjunto.add(item);
    }
  }
  const ordenadas = FORMAS_PAGAMENTO_ORDEM.filter((f) => conjunto.has(f));
  return ordenadas.length > 0 ? ordenadas : [...FORMAS_PAGAMENTO_PADRAO];
}

export interface WhatsappMensagensConfig {
  teste: string;
  boas_vindas: string;
  aquecimento_vespera: string;
  pre_abertura_hoje: string;
  lista_aberta: string;
  lembrete_vagas: string;
  lista_completa_dia_jogo: string;
  lembrete_pagamento: string;
  suplente_promovido: string;
  times_confirmados: string;
  sorteio_desatualizado: string;
  partidas_resumo: string;
}

export type WhatsappMensagensVariantesConfig = Partial<
  Record<EventoBotWhatsapp, string[]>
>;

export type WhatsappComandosVariantesConfig = Partial<
  Record<ComandoRodapeBot, string[]>
>;

export interface WhatsappEventosAtivosConfig {
  aquecimento_vespera: boolean;
  pre_abertura_hoje: boolean;
  lista_aberta: boolean;
  lembrete_vagas: boolean;
  lista_completa_dia_jogo: boolean;
  lembrete_pagamento: boolean;
  suplente_promovido: boolean;
  times_confirmados: boolean;
  sorteio_desatualizado: boolean;
  partidas_resumo: boolean;
}

export const WHATSAPP_MENSAGENS_PADRAO: WhatsappMensagensConfig = {
  teste:
    "🤖 Teste do bot {grupo}!\nOs avisos automáticos da partida estão conectados a este grupo.",
  boas_vindas:
    "Acompanhe a lista da semana, confirme sua vaga e veja os times sorteados em um só lugar.",
  aquecimento_vespera:
    "⚽ Amanhã às {hora_abertura} abre a lista de {grupo}! Fiquem atentos para garantir a vaga.",
  pre_abertura_hoje:
    "⏳ {contagem_regressiva} para abrir a lista de {grupo} (às {hora_abertura})! Fique pronto para confirmar sua vaga.",
  lista_aberta:
    "⚽ A lista da partida foi liberada! Acesse o app para garantir sua vaga.",
  lembrete_vagas:
    "📢 Ainda temos {vagas} vaga(s) aberta(s) para a partida! ({titulares}/{max_titulares} inscritos · 🧤 {goleiros} goleiro(s)). Garanta sua vaga na lista!",
  lista_completa_dia_jogo:
    "✅ Lista completa para o jogo de hoje ({titulares}/{max_titulares} confirmados)! Caso haja inadimplentes até as {hora_prazo}, novas vagas poderão ser liberadas para a suplência.",
  lembrete_pagamento:
    "💸 Atenção ao pagamento! O prazo vai até as {hora_prazo}. Ainda estão pendentes ({quantidade}):\n{jogadores}",
  suplente_promovido:
    "🔄 {jogador} foi promovido(a) da suplência para a lista titular da partida! {status_pagamento}",
  times_confirmados: "🏆 Times confirmados para a partida!\n{times}",
  sorteio_desatualizado:
    "⚠️ Houve alteração na lista após o sorteio. O sorteio da partida precisa ser revisado.",
  partidas_resumo:
    "🏆 Fim de jogo em {grupo}! {resumo_campeao} ({total_partidas} partida(s) disputada(s)).",
};

export const WHATSAPP_EVENTOS_PADRAO: WhatsappEventosAtivosConfig = {
  aquecimento_vespera: true,
  pre_abertura_hoje: true,
  lista_aberta: true,
  lembrete_vagas: true,
  lista_completa_dia_jogo: true,
  lembrete_pagamento: true,
  suplente_promovido: true,
  times_confirmados: true,
  sorteio_desatualizado: true,
  partidas_resumo: true,
};

export function renderizarMensagemWhatsapp(
  template: string,
  variaveis: Record<string, string | undefined>,
): string {
  return template
    .replace(/\{([a-z_]+)\}/g, (match, chave: string) => {
      const val = variaveis[chave];
      return val !== undefined ? val : match;
    })
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

export interface LocalSalvoGrupo {
  id: string;
  nome: string;
  url: string;
  lat: number | null;
  lng: number | null;
}

export interface GrupoConfigDados {
  chave_pix: string;
  formas_pagamento_aceitas?: FormaPagamentoGrupo[];
  dia_jogo: number | null;
  hora_jogo: string;
  hora_fim_jogo?: string;
  dias_abertura_lista?: number;
  hora_prazo_pagamento?: string;
  hora_fechamento_lista?: string;
  hora_sorteio?: string;
  local_nome: string;
  local_url: string;
  local_lat: number | null;
  local_lng: number | null;
  locais_salvos?: LocalSalvoGrupo[];
  tempo_partida_minutos?: number;
  limite_gols?: number | null;
  retencao_logs_dias?: number;
  regra_empate?: RegraEmpateGrupo;
  ordem_inicio_partidas?: "sequencial" | "aleatorio";
  quantidade_times?: number;
  jogadores_linha_por_time?: number;
  vagas_suplentes?: number;
  promover_suplente_antes_prazo?: boolean;
  credito_cancelamento_ativo?: boolean;
  mensalidade_ativa?: boolean;
  valor_mensalidade?: number | null;
  dia_vencimento_mensalidade?: number;
  mp_pix_ativo?: boolean;
  mp_cartao_ativo?: boolean;
  mp_taxa_modo?: "absorver" | "repassar";
  convidados_ativo?: boolean;
  convidados_limite_total?: number | null;
  convidados_limite_por_membro?: number | null;
  whatsapp_bot_ativo?: boolean;
  whatsapp_comandos_ativos?: boolean;
  whatsapp_grupo_jid?: string;
  whatsapp_mensagens?: WhatsappMensagensConfig;
  whatsapp_mensagens_variantes?: WhatsappMensagensVariantesConfig;
  whatsapp_comandos_variantes?: WhatsappComandosVariantesConfig;
  whatsapp_eventos?: WhatsappEventosAtivosConfig;
  whatsapp_lembrete_config?: LembreteVagasConfig;
  responsavel_nome?: string;
  responsavel_telefone?: string;
  plano?: PlanoGrupo;
  permissoes?: PermissoesGrupoConfig;
}

export function gerarUrlGoogleMaps(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

export function gerarUrlWaze(lat: number, lng: number): string {
  return `https://waze.com/ul?ll=${lat.toFixed(6)},${lng.toFixed(6)}&navigate=yes`;
}

function isUrlWaze(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "waze.com" || host.endsWith(".waze.com");
  } catch {
    return false;
  }
}

export function obterLinksMapa({
  localUrl,
  localLat,
  localLng,
  localNome,
}: {
  localUrl?: string | null;
  localLat?: number | null;
  localLng?: number | null;
  localNome?: string | null;
}): { googleMapsUrl: string | null; wazeUrl: string | null } {
  const url = localUrl?.trim() || "";
  const nome = localNome?.trim() || "";
  const temCoords = typeof localLat === "number" && typeof localLng === "number";

  if (temCoords) {
    const waze = url && isUrlWaze(url) ? url : gerarUrlWaze(localLat, localLng);
    const maps =
      url && !isUrlWaze(url) ? url : gerarUrlGoogleMaps(localLat, localLng);
    return { googleMapsUrl: maps, wazeUrl: waze };
  }

  if (!url) {
    return { googleMapsUrl: null, wazeUrl: null };
  }

  if (isUrlWaze(url)) {
    return {
      googleMapsUrl: nome
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(nome)}`
        : null,
      wazeUrl: url,
    };
  }

  return {
    googleMapsUrl: url,
    wazeUrl: nome
      ? `https://waze.com/ul?q=${encodeURIComponent(nome)}&navigate=yes`
      : null,
  };
}

const stringOpcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo de ${max} caracteres.`)
    .optional()
    .transform((v) => v ?? "");

const horaJogoSchema = z
  .string()
  .trim()
  .optional()
  .transform((v) => v ?? "")
  .refine((v) => v === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(v), {
    message: "Informe a hora do jogo no formato HH:MM (ex.: 19:00).",
  });

const localUrlSchema = z
  .string()
  .trim()
  .max(500, "Link de localização muito longo.")
  .optional()
  .transform((v) => v ?? "")
  .refine(
    (v) => {
      if (!v) return true;
      try {
        const parsed = new URL(v);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
      } catch {
        return false;
      }
    },
    {
      message:
        "Informe uma URL válida começando com http:// ou https:// (ex.: link do Google Maps).",
    },
  );

const diaJogoSchema = z
  .union([z.number().int().min(0).max(6), z.null(), z.literal("")])
  .optional()
  .transform((v) => (typeof v === "number" ? v : null));

const coordenadaSchema = (min: number, max: number) =>
  z
    .union([z.number().min(min).max(max), z.null()])
    .optional()
    .transform((v) => (typeof v === "number" && Number.isFinite(v) ? v : null));

export const camposConfigGrupoSchema = z.object({
  chave_pix: stringOpcional(140),
  formas_pagamento_aceitas: z
    .array(z.enum(["pix", "dinheiro", "cartao"]))
    .min(1, "Selecione pelo menos uma forma de pagamento aceita pelo grupo.")
    .transform((arr) => normalizarFormasPagamentoAceitas(arr))
    .optional()
    .default(FORMAS_PAGAMENTO_PADRAO),
  dia_jogo: diaJogoSchema,
  hora_jogo: horaJogoSchema,
  hora_fim_jogo: horaJogoSchema,
  hora_prazo_pagamento: z
    .string()
    .trim()
    .optional()
    .transform((v) => (!v || v === "" ? "16:00" : v))
    .refine((v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v), {
      message: "Informe o horário limite do Pix no formato HH:MM (ex.: 16:00).",
    }),
  hora_fechamento_lista: z
    .string()
    .trim()
    .optional()
    .transform((v) => (!v || v === "" ? "16:30" : v))
    .refine((v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v), {
      message: "Informe o horário de fechamento da lista no formato HH:MM (ex.: 16:30).",
    }),
  hora_sorteio: z
    .string()
    .trim()
    .optional()
    .transform((v) => (!v || v === "" ? "16:30" : v))
    .refine((v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v), {
      message: "Informe o horário do sorteio no formato HH:MM (ex.: 16:30).",
    }),
  local_nome: stringOpcional(160),
  local_url: localUrlSchema,
  local_lat: coordenadaSchema(-90, 90),
  local_lng: coordenadaSchema(-180, 180),
  locais_salvos: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(64),
        nome: z.string().trim().min(1, "Informe o nome do local.").max(160),
        url: localUrlSchema,
        lat: coordenadaSchema(-90, 90),
        lng: coordenadaSchema(-180, 180),
      }),
    )
    .max(15, "Limite de 15 locais salvos por grupo.")
    .optional(),
  tempo_partida_minutos: z
    .number()
    .int()
    .min(1, "Tempo mínimo de 1 minuto.")
    .max(60, "Tempo máximo de 60 minutos.")
    .optional()
    .default(10),
  limite_gols: z
    .union([z.number().int().min(1).max(20), z.null()])
    .optional()
    .default(2),
  retencao_logs_dias: z
    .number()
    .int("Informe um número inteiro de dias para retenção de logs.")
    .min(7, "Retenção mínima de 7 dias.")
    .max(365, "Retenção máxima de 365 dias.")
    .optional()
    .default(30),
  regra_empate: z
    .enum([
      "sai_quem_estava_ganhando",
      "sai_quem_entrou_por_ultimo",
      "saem_os_dois",
      "manual",
    ])
    .optional()
    .default("sai_quem_estava_ganhando"),
  ordem_inicio_partidas: z
    .enum(["sequencial", "aleatorio"])
    .optional()
    .default("sequencial"),
  quantidade_times: z
    .number()
    .int("Informe um número inteiro de times.")
    .min(2, "Mínimo de 2 times.")
    .max(4, "Máximo de 4 times.")
    .optional()
    .default(3),
  jogadores_linha_por_time: z
    .number()
    .int("Informe um número inteiro de jogadores de linha por time.")
    .min(3, "Mínimo de 3 jogadores de linha por time.")
    .max(10, "Máximo de 10 jogadores de linha por time.")
    .optional()
    .default(4),
  vagas_suplentes: z
    .number()
    .int("Informe um número inteiro de vagas de suplentes.")
    .min(0, "Mínimo de 0 vagas de suplentes.")
    .max(15, "Máximo de 15 vagas de suplentes.")
    .optional()
    .default(5),
  dias_abertura_lista: z
    .number()
    .int("Informe um número inteiro de dias para liberar a lista.")
    .min(3, "Mínimo de 3 dias antes do jogo.")
    .max(7, "Máximo de 7 dias antes do jogo.")
    .optional()
    .default(3),
  promover_suplente_antes_prazo: z.boolean().optional().default(false),
  credito_cancelamento_ativo: z.boolean().optional().default(true),
  mensalidade_ativa: z.boolean().optional().default(false),
  valor_mensalidade: z
    .union([
      z.number().min(0, "Valor da mensalidade inválido.").max(2000, "Valor da mensalidade muito alto."),
      z.null(),
    ])
    .optional()
    .default(null),
  dia_vencimento_mensalidade: z
    .number()
    .int("Informe um dia inteiro entre 1 e 28.")
    .min(1, "Dia mínimo é 1.")
    .max(28, "Dia máximo é 28.")
    .optional()
    .default(10),
  mp_pix_ativo: z.boolean().optional().default(false),
  mp_cartao_ativo: z.boolean().optional().default(false),
  mp_taxa_modo: z
    .enum(["absorver", "repassar"])
    .optional()
    .default("absorver"),
  convidados_ativo: z.boolean().optional().default(true),
  convidados_limite_total: z
    .union([
      z
        .number()
        .int("Informe um número inteiro.")
        .min(1, "Limite mínimo é 1 convidado.")
        .max(30, "Limite máximo é 30 convidados."),
      z.null(),
    ])
    .optional()
    .default(5),
  convidados_limite_por_membro: z
    .union([
      z
        .number()
        .int("Informe um número inteiro.")
        .min(1, "Limite mínimo é 1.")
        .max(5, "Limite máximo é 5."),
      z.null(),
    ])
    .optional()
    .default(null),
  whatsapp_bot_ativo: z.boolean().optional().default(false),
  whatsapp_comandos_ativos: z.boolean().optional().default(true),
  whatsapp_grupo_jid: z
    .string()
    .trim()
    .max(120, "ID do grupo WhatsApp muito longo.")
    .optional()
    .transform((v) => v ?? "")
    .refine((v) => v === "" || /^[0-9-]+@g\.us$/.test(v), {
      message:
        "Informe um ID de grupo válido do WhatsApp (ex.: 120363000000000000@g.us).",
    }),
  whatsapp_mensagens: z
    .object({
      teste: z.string().trim().max(500).optional(),
      boas_vindas: z.string().trim().max(500).optional(),
      aquecimento_vespera: z.string().trim().max(500).optional(),
      pre_abertura_hoje: z.string().trim().max(500).optional(),
      lista_aberta: z.string().trim().max(500).optional(),
      lembrete_vagas: z.string().trim().max(500).optional(),
      lista_completa_dia_jogo: z.string().trim().max(500).optional(),
      lembrete_pagamento: z.string().trim().max(500).optional(),
      suplente_promovido: z.string().trim().max(500).optional(),
      times_confirmados: z.string().trim().max(500).optional(),
      sorteio_desatualizado: z.string().trim().max(500).optional(),
      partidas_resumo: z.string().trim().max(500).optional(),
    })
    .optional(),
  whatsapp_mensagens_variantes: z
    .object({
      teste: z
        .array(z.string().trim().min(1).max(500))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      boas_vindas: z
        .array(z.string().trim().min(1).max(500))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      aquecimento_vespera: z
        .array(z.string().trim().min(1).max(500))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      pre_abertura_hoje: z
        .array(z.string().trim().min(1).max(500))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      lista_aberta: z
        .array(z.string().trim().min(1).max(500))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      lembrete_vagas: z
        .array(z.string().trim().min(1).max(500))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      lista_completa_dia_jogo: z
        .array(z.string().trim().min(1).max(500))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      lembrete_pagamento: z
        .array(z.string().trim().min(1).max(500))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      suplente_promovido: z
        .array(z.string().trim().min(1).max(500))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      times_confirmados: z
        .array(z.string().trim().min(1).max(500))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      sorteio_desatualizado: z
        .array(z.string().trim().min(1).max(500))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      partidas_resumo: z
        .array(z.string().trim().min(1).max(500))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
    })
    .optional(),
  whatsapp_comandos_variantes: z
    .object({
      lista_vagas: z
        .array(z.string().trim().min(1).max(300))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      lista_pendentes: z
        .array(z.string().trim().min(1).max(300))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      lista_lotada: z
        .array(z.string().trim().min(1).max(300))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      times: z
        .array(z.string().trim().min(1).max(300))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      pix: z
        .array(z.string().trim().min(1).max(300))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      pendentes_cobranca: z
        .array(z.string().trim().min(1).max(300))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      pendentes_zerado: z
        .array(z.string().trim().min(1).max(300))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      local: z
        .array(z.string().trim().min(1).max(300))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      artilheiro: z
        .array(z.string().trim().min(1).max(300))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      garcom: z
        .array(z.string().trim().min(1).max(300))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      paredao: z
        .array(z.string().trim().min(1).max(300))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      ranking: z
        .array(z.string().trim().min(1).max(300))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      fregues: z
        .array(z.string().trim().min(1).max(300))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      placar: z
        .array(z.string().trim().min(1).max(300))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      resenha: z
        .array(z.string().trim().min(1).max(300))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      clima_temporal: z
        .array(z.string().trim().min(1).max(300))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      clima_garoa: z
        .array(z.string().trim().min(1).max(300))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      clima_calor: z
        .array(z.string().trim().min(1).max(300))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      clima_frio: z
        .array(z.string().trim().min(1).max(300))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
      clima_bom: z
        .array(z.string().trim().min(1).max(300))
        .max(MAX_VARIANTES_MENSAGEM_BOT)
        .optional(),
    })
    .optional(),
  whatsapp_eventos: z
    .object({
      aquecimento_vespera: z.boolean().optional(),
      pre_abertura_hoje: z.boolean().optional(),
      lista_aberta: z.boolean().optional(),
      lembrete_vagas: z.boolean().optional(),
      lista_completa_dia_jogo: z.boolean().optional(),
      lembrete_pagamento: z.boolean().optional(),
      suplente_promovido: z.boolean().optional(),
      times_confirmados: z.boolean().optional(),
      sorteio_desatualizado: z.boolean().optional(),
      partidas_resumo: z.boolean().optional(),
    })
    .optional(),
  whatsapp_lembrete_config: z
    .object({
      horas_sem_inscricao: z
        .union([z.literal(2), z.literal(3), z.literal(4), z.literal(6)])
        .optional(),
      max_por_dia: z
        .union([z.literal(2), z.literal(3), z.literal(4)])
        .optional(),
      enviar_manha: z.boolean().optional(),
      enviar_tarde: z.boolean().optional(),
      enviar_noite: z.boolean().optional(),
    })
    .optional(),
});

function aplicarValidacaoHorarios(
  data: {
    formas_pagamento_aceitas?: string[];
    hora_prazo_pagamento?: string;
    hora_fechamento_lista?: string;
    hora_sorteio?: string;
    hora_jogo?: string;
    hora_fim_jogo?: string;
  },
  ctx: z.RefinementCtx,
) {
  const res = validarRegrasHorariosGrupo({
    aceitaPix: (data.formas_pagamento_aceitas ?? ["pix"]).includes("pix"),
    horaPrazoPagamento: data.hora_prazo_pagamento,
    horaFechamentoLista: data.hora_fechamento_lista,
    horaSorteio: data.hora_sorteio,
    horaJogo: data.hora_jogo,
    horaFimJogo: data.hora_fim_jogo,
  });
  for (const err of res.erros) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: [err.campo],
      message: err.mensagem,
    });
  }
}

export const criarGrupoComConfigSchema = camposConfigGrupoSchema
  .extend({
    nome: z.string().trim().min(2, "Informe o nome do grupo.").max(100),
    fuso: z.string().trim().min(1).default("America/Sao_Paulo"),
  })
  .superRefine(aplicarValidacaoHorarios);

export const criarGrupoRapidoSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(2, "O nome do grupo deve ter pelo menos 2 caracteres.")
    .max(100, "O nome do grupo deve ter no máximo 100 caracteres."),
  responsavel_nome: z
    .string()
    .trim()
    .min(2, "Informe o nome do responsável (mínimo 2 caracteres).")
    .max(100, "Nome do responsável muito longo."),
  responsavel_telefone: z
    .string()
    .trim()
    .transform((v) => v.replace(/\D/g, ""))
    .refine((v) => v.length === 10 || v.length === 11, {
      message: "Informe um telefone válido com DDD (10 ou 11 dígitos).",
    }),
  plano: z.enum(["free", "basic", "pro"]).optional().default("pro"),
  fuso: z.string().trim().min(1).default("America/Sao_Paulo"),
});

export const atualizarGrupoConfigSchema = camposConfigGrupoSchema
  .extend({
    nome: z
      .string()
      .trim()
      .min(2, "O nome do grupo deve ter pelo menos 2 caracteres.")
      .max(100, "O nome do grupo deve ter no máximo 100 caracteres."),
    confirmar_zerar_sorteio: z.boolean().optional().default(false),
    acao_horario_jogo: z.enum(["manter", "nova_lista"]).optional(),
  })
  .superRefine(aplicarValidacaoHorarios);

export const atualizarRegraConvidadosSchema = z.object({
  convidados_ativo: z.boolean(),
  convidados_limite_total: z
    .union([
      z
        .number()
        .int("Informe um número inteiro.")
        .min(1, "Limite mínimo é 1 convidado.")
        .max(30, "Limite máximo é 30 convidados."),
      z.null(),
    ])
    .optional()
    .default(5),
  convidados_limite_por_membro: z.union([
    z
      .number()
      .int("Informe um número inteiro.")
      .min(1, "Limite mínimo é 1.")
      .max(5, "Limite máximo é 5."),
    z.null(),
  ]),
  promover_suplente_antes_prazo: z.boolean().optional(),
  quantidade_times: z
    .number()
    .int("Informe um número inteiro de times.")
    .min(2, "Mínimo de 2 times.")
    .max(4, "Máximo de 4 times.")
    .optional(),
  vagas_suplentes: z
    .number()
    .int("Informe um número inteiro de vagas de suplentes.")
    .min(0, "Mínimo de 0 vagas de suplentes.")
    .max(15, "Máximo de 15 vagas de suplentes.")
    .optional(),
  confirmar_zerar_sorteio: z.boolean().optional().default(false),
});

export function extrairConfigGrupo(raw: unknown): GrupoConfigDados {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  const dia =
    typeof obj.dia_jogo === "number" &&
    Number.isInteger(obj.dia_jogo) &&
    obj.dia_jogo >= 0 &&
    obj.dia_jogo <= 6
      ? obj.dia_jogo
      : null;

  const lat =
    typeof obj.local_lat === "number" &&
    Number.isFinite(obj.local_lat) &&
    obj.local_lat >= -90 &&
    obj.local_lat <= 90
      ? obj.local_lat
      : null;

  const lng =
    typeof obj.local_lng === "number" &&
    Number.isFinite(obj.local_lng) &&
    obj.local_lng >= -180 &&
    obj.local_lng <= 180
      ? obj.local_lng
      : null;

  const tempoPartida =
    typeof obj.tempo_partida_minutos === "number" &&
    Number.isInteger(obj.tempo_partida_minutos) &&
    obj.tempo_partida_minutos >= 1 &&
    obj.tempo_partida_minutos <= 60
      ? obj.tempo_partida_minutos
      : 10;

  let limiteGols: number | null = 2;
  if (obj.limite_gols === null || obj.limite_gols === 0) {
    limiteGols = null;
  } else if (
    typeof obj.limite_gols === "number" &&
    Number.isInteger(obj.limite_gols) &&
    obj.limite_gols >= 1 &&
    obj.limite_gols <= 20
  ) {
    limiteGols = obj.limite_gols;
  }

  const ordemInicioPartidas: "sequencial" | "aleatorio" =
    obj.ordem_inicio_partidas === "aleatorio" ? "aleatorio" : "sequencial";

  const quantidadeTimes =
    typeof obj.quantidade_times === "number" &&
    Number.isInteger(obj.quantidade_times) &&
    obj.quantidade_times >= 2 &&
    obj.quantidade_times <= 4
      ? obj.quantidade_times
      : 3;

  const regraEmpate: RegraEmpateGrupo =
    obj.regra_empate === "sai_quem_estava_ganhando" ||
    obj.regra_empate === "sai_quem_entrou_por_ultimo" ||
    obj.regra_empate === "saem_os_dois" ||
    obj.regra_empate === "manual"
      ? obj.regra_empate === "saem_os_dois" && quantidadeTimes < 4
        ? "sai_quem_estava_ganhando"
        : obj.regra_empate
      : "sai_quem_estava_ganhando";

  const jogadoresLinhaPorTime =
    typeof obj.jogadores_linha_por_time === "number" &&
    Number.isInteger(obj.jogadores_linha_por_time) &&
    obj.jogadores_linha_por_time >= 3 &&
    obj.jogadores_linha_por_time <= 10
      ? obj.jogadores_linha_por_time
      : 4;

  const vagasSuplentes =
    typeof obj.vagas_suplentes === "number" &&
    Number.isInteger(obj.vagas_suplentes) &&
    obj.vagas_suplentes >= 0 &&
    obj.vagas_suplentes <= 15
      ? obj.vagas_suplentes
      : 5;

  const promoverSuplenteAntesPrazo =
    typeof obj.promover_suplente_antes_prazo === "boolean"
      ? obj.promover_suplente_antes_prazo
      : false;

  const creditoCancelamentoAtivo =
    typeof obj.credito_cancelamento_ativo === "boolean"
      ? obj.credito_cancelamento_ativo
      : true;

  const mensalidadeAtiva =
    typeof obj.mensalidade_ativa === "boolean" ? obj.mensalidade_ativa : false;

  let valorMensalidade: number | null = null;
  if (
    typeof obj.valor_mensalidade === "number" &&
    Number.isFinite(obj.valor_mensalidade) &&
    obj.valor_mensalidade >= 0 &&
    obj.valor_mensalidade <= 2000
  ) {
    valorMensalidade = Math.round(obj.valor_mensalidade * 100) / 100;
  }

  let diaVencimentoMensalidade = 10;
  if (
    typeof obj.dia_vencimento_mensalidade === "number" &&
    Number.isInteger(obj.dia_vencimento_mensalidade) &&
    obj.dia_vencimento_mensalidade >= 1 &&
    obj.dia_vencimento_mensalidade <= 28
  ) {
    diaVencimentoMensalidade = obj.dia_vencimento_mensalidade;
  }

  const mpPixAtivo =
    typeof obj.mp_pix_ativo === "boolean" ? obj.mp_pix_ativo : false;
  const mpCartaoAtivo =
    typeof obj.mp_cartao_ativo === "boolean" ? obj.mp_cartao_ativo : false;
  const mpTaxaModo: "absorver" | "repassar" =
    obj.mp_taxa_modo === "repassar" ? "repassar" : "absorver";

  const convidadosAtivo =
    typeof obj.convidados_ativo === "boolean" ? obj.convidados_ativo : true;

  let convidadosLimiteTotal: number | null = 5;
  if (
    typeof obj.convidados_limite_total === "number" &&
    Number.isInteger(obj.convidados_limite_total) &&
    obj.convidados_limite_total >= 1 &&
    obj.convidados_limite_total <= 30
  ) {
    convidadosLimiteTotal = obj.convidados_limite_total;
  }

  let convidadosLimite: number | null = null;
  if (
    typeof obj.convidados_limite_por_membro === "number" &&
    Number.isInteger(obj.convidados_limite_por_membro) &&
    obj.convidados_limite_por_membro >= 1 &&
    obj.convidados_limite_por_membro <= 5
  ) {
    convidadosLimite = obj.convidados_limite_por_membro;
  }

  const msgRaw =
    obj.whatsapp_mensagens &&
    typeof obj.whatsapp_mensagens === "object" &&
    !Array.isArray(obj.whatsapp_mensagens)
      ? (obj.whatsapp_mensagens as Record<string, unknown>)
      : {};

  const lerMsg = (chave: keyof WhatsappMensagensConfig): string => {
    const val = msgRaw[chave];
    return typeof val === "string" && val.trim().length > 0
      ? val.trim()
      : WHATSAPP_MENSAGENS_PADRAO[chave];
  };

  const varRaw =
    obj.whatsapp_mensagens_variantes &&
    typeof obj.whatsapp_mensagens_variantes === "object" &&
    !Array.isArray(obj.whatsapp_mensagens_variantes)
      ? (obj.whatsapp_mensagens_variantes as Record<string, unknown>)
      : {};

  const extrairVariantesEvento = (
    chave: EventoBotWhatsapp,
  ): string[] | undefined => {
    const bruto = varRaw[chave];
    if (Array.isArray(bruto)) {
      const limpas = bruto
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter((item) => item.length > 0)
        .slice(0, MAX_VARIANTES_MENSAGEM_BOT);
      if (limpas.length > 0) return limpas;
    }
    // Compatibilidade retroativa: texto único customizado salvo anteriormente
    const legado = msgRaw[chave];
    if (
      typeof legado === "string" &&
      legado.trim().length > 0 &&
      legado.trim() !== WHATSAPP_MENSAGENS_PADRAO[chave]
    ) {
      return [legado.trim()];
    }
    return undefined;
  };

  const whatsappMensagensVariantes: WhatsappMensagensVariantesConfig = {};
  const chavesEventosBot: EventoBotWhatsapp[] = [
    "teste",
    "boas_vindas",
    "aquecimento_vespera",
    "pre_abertura_hoje",
    "lista_aberta",
    "lembrete_vagas",
    "lista_completa_dia_jogo",
    "lembrete_pagamento",
    "suplente_promovido",
    "times_confirmados",
    "sorteio_desatualizado",
    "partidas_resumo",
  ];
  for (const chave of chavesEventosBot) {
    const v = extrairVariantesEvento(chave);
    if (v && v.length > 0) {
      whatsappMensagensVariantes[chave] = v;
    }
  }

  const cmdVarRaw =
    obj.whatsapp_comandos_variantes &&
    typeof obj.whatsapp_comandos_variantes === "object" &&
    !Array.isArray(obj.whatsapp_comandos_variantes)
      ? (obj.whatsapp_comandos_variantes as Record<string, unknown>)
      : {};

  const whatsappComandosVariantes: WhatsappComandosVariantesConfig = {};
  const chavesComandosBot: ComandoRodapeBot[] = [
    "lista_vagas",
    "lista_pendentes",
    "lista_lotada",
    "times",
    "pix",
    "pendentes_cobranca",
    "pendentes_zerado",
    "local",
    "artilheiro",
    "garcom",
    "paredao",
    "ranking",
    "fregues",
    "placar",
    "resenha",
    "clima_temporal",
    "clima_garoa",
    "clima_calor",
    "clima_frio",
    "clima_bom",
  ];
  for (const chave of chavesComandosBot) {
    const bruto = cmdVarRaw[chave];
    if (Array.isArray(bruto)) {
      const limpas = bruto
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter((item) => item.length > 0)
        .slice(0, MAX_VARIANTES_MENSAGEM_BOT);
      if (limpas.length > 0) {
        whatsappComandosVariantes[chave] = limpas;
      }
    }
  }

  const evRaw =
    obj.whatsapp_eventos &&
    typeof obj.whatsapp_eventos === "object" &&
    !Array.isArray(obj.whatsapp_eventos)
      ? (obj.whatsapp_eventos as Record<string, unknown>)
      : {};

  const lerEv = (chave: keyof WhatsappEventosAtivosConfig): boolean => {
    const val = evRaw[chave];
    return typeof val === "boolean" ? val : WHATSAPP_EVENTOS_PADRAO[chave];
  };

  const diasAberturaLista =
    typeof obj.dias_abertura_lista === "number" &&
    Number.isInteger(obj.dias_abertura_lista) &&
    obj.dias_abertura_lista >= 3 &&
    obj.dias_abertura_lista <= 7
      ? obj.dias_abertura_lista
      : 3;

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

  const retencaoLogsDias =
    typeof obj.retencao_logs_dias === "number" &&
    Number.isInteger(obj.retencao_logs_dias) &&
    obj.retencao_logs_dias >= 7 &&
    obj.retencao_logs_dias <= 365
      ? obj.retencao_logs_dias
      : 30;

  return {
    chave_pix: typeof obj.chave_pix === "string" ? obj.chave_pix : "",
    formas_pagamento_aceitas: normalizarFormasPagamentoAceitas(
      obj.formas_pagamento_aceitas,
    ),
    dia_jogo: dia,
    hora_jogo: typeof obj.hora_jogo === "string" ? obj.hora_jogo : "",
    hora_fim_jogo:
      typeof obj.hora_fim_jogo === "string" ? obj.hora_fim_jogo : "",
    dias_abertura_lista: diasAberturaLista,
    hora_prazo_pagamento: horaPrazoPagamento,
    hora_fechamento_lista: horaFechamentoLista,
    hora_sorteio: horaSorteio,
    local_nome: typeof obj.local_nome === "string" ? obj.local_nome : "",
    local_url: typeof obj.local_url === "string" ? obj.local_url : "",
    local_lat: lat,
    local_lng: lng,
    locais_salvos: normalizarLocaisSalvos(obj.locais_salvos),
    tempo_partida_minutos: tempoPartida,
    limite_gols: limiteGols,
    retencao_logs_dias: retencaoLogsDias,
    regra_empate: regraEmpate,
    ordem_inicio_partidas: ordemInicioPartidas,
    quantidade_times: quantidadeTimes,
    jogadores_linha_por_time: jogadoresLinhaPorTime,
    vagas_suplentes: vagasSuplentes,
    promover_suplente_antes_prazo: promoverSuplenteAntesPrazo,
    credito_cancelamento_ativo: creditoCancelamentoAtivo,
    mensalidade_ativa: mensalidadeAtiva,
    valor_mensalidade: valorMensalidade,
    dia_vencimento_mensalidade: diaVencimentoMensalidade,
    mp_pix_ativo: mpPixAtivo,
    mp_cartao_ativo: mpCartaoAtivo,
    mp_taxa_modo: mpTaxaModo,
    convidados_ativo: convidadosAtivo,
    convidados_limite_total: convidadosLimiteTotal,
    convidados_limite_por_membro: convidadosLimite,
    whatsapp_bot_ativo: Boolean(obj.whatsapp_bot_ativo),
    whatsapp_comandos_ativos:
      typeof obj.whatsapp_comandos_ativos === "boolean"
        ? obj.whatsapp_comandos_ativos
        : true,
    whatsapp_grupo_jid:
      typeof obj.whatsapp_grupo_jid === "string" ? obj.whatsapp_grupo_jid : "",
    whatsapp_mensagens: {
      teste: lerMsg("teste"),
      boas_vindas: lerMsg("boas_vindas"),
      aquecimento_vespera: lerMsg("aquecimento_vespera"),
      pre_abertura_hoje: lerMsg("pre_abertura_hoje"),
      lista_aberta: lerMsg("lista_aberta"),
      lembrete_vagas: lerMsg("lembrete_vagas"),
      lista_completa_dia_jogo: lerMsg("lista_completa_dia_jogo"),
      lembrete_pagamento: lerMsg("lembrete_pagamento"),
      suplente_promovido: lerMsg("suplente_promovido"),
      times_confirmados: lerMsg("times_confirmados"),
      sorteio_desatualizado: lerMsg("sorteio_desatualizado"),
      partidas_resumo: lerMsg("partidas_resumo"),
    },
    whatsapp_mensagens_variantes: whatsappMensagensVariantes,
    whatsapp_comandos_variantes: whatsappComandosVariantes,
    whatsapp_eventos: {
      aquecimento_vespera: lerEv("aquecimento_vespera"),
      pre_abertura_hoje: lerEv("pre_abertura_hoje"),
      lista_aberta: lerEv("lista_aberta"),
      lembrete_vagas: lerEv("lembrete_vagas"),
      lista_completa_dia_jogo: lerEv("lista_completa_dia_jogo"),
      lembrete_pagamento: lerEv("lembrete_pagamento"),
      suplente_promovido: lerEv("suplente_promovido"),
      times_confirmados: lerEv("times_confirmados"),
      sorteio_desatualizado: lerEv("sorteio_desatualizado"),
      partidas_resumo: lerEv("partidas_resumo"),
    },
    whatsapp_lembrete_config: extrairConfigLembreteVagas(
      obj.whatsapp_lembrete_config,
    ),
    plano: normalizarPlanoGrupo(obj.plano),
    responsavel_nome:
      typeof obj.responsavel_nome === "string"
        ? obj.responsavel_nome.trim()
        : undefined,
    responsavel_telefone:
      typeof obj.responsavel_telefone === "string"
        ? obj.responsavel_telefone.trim()
        : undefined,
    permissoes: resolverPermissoesGrupo(obj.permissoes),
  };
}

export function normalizarLocaisSalvos(raw: unknown): LocalSalvoGrupo[] {
  if (!Array.isArray(raw)) return [];
  const saida: LocalSalvoGrupo[] = [];
  const vistos = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const o = item as Record<string, unknown>;
    const id = typeof o.id === "string" ? o.id.trim() : "";
    const nome = typeof o.nome === "string" ? o.nome.trim() : "";
    if (!id || !nome || vistos.has(id)) continue;
    vistos.add(id);
    saida.push({
      id: id.slice(0, 64),
      nome: nome.slice(0, 160),
      url: typeof o.url === "string" ? o.url.trim() : "",
      lat: typeof o.lat === "number" && Number.isFinite(o.lat) ? o.lat : null,
      lng: typeof o.lng === "number" && Number.isFinite(o.lng) ? o.lng : null,
    });
    if (saida.length >= 15) break;
  }
  return saida;
}

export interface LocalOverrideJogoInput {
  local_override_nome?: string | null;
  local_override_url?: string | null;
  local_override_lat?: number | null;
  local_override_lng?: number | null;
}

export interface LocalEfetivoJogo {
  local_nome: string;
  local_url: string;
  local_lat: number | null;
  local_lng: number | null;
  ehOverride: boolean;
}

export function resolverLocalEfetivoJogo(
  configGrupo: Pick<
    GrupoConfigDados,
    "local_nome" | "local_url" | "local_lat" | "local_lng"
  >,
  jogo?: LocalOverrideJogoInput | null,
): LocalEfetivoJogo {
  const overrideNome =
    typeof jogo?.local_override_nome === "string"
      ? jogo.local_override_nome.trim()
      : "";
  const overrideUrl =
    typeof jogo?.local_override_url === "string"
      ? jogo.local_override_url.trim()
      : "";
  const overrideLat =
    typeof jogo?.local_override_lat === "number" &&
    Number.isFinite(jogo.local_override_lat)
      ? jogo.local_override_lat
      : null;
  const overrideLng =
    typeof jogo?.local_override_lng === "number" &&
    Number.isFinite(jogo.local_override_lng)
      ? jogo.local_override_lng
      : null;

  if (overrideNome || overrideUrl || (overrideLat !== null && overrideLng !== null)) {
    return {
      local_nome: overrideNome,
      local_url: overrideUrl,
      local_lat: overrideLat,
      local_lng: overrideLng,
      ehOverride: true,
    };
  }

  return {
    local_nome: configGrupo.local_nome ?? "",
    local_url: configGrupo.local_url ?? "",
    local_lat: configGrupo.local_lat ?? null,
    local_lng: configGrupo.local_lng ?? null,
    ehOverride: false,
  };
}

export function formatarDiaSemana(dia: number | null): string | null {
  if (dia === null) return null;
  return DIAS_SEMANA.find((d) => d.valor === dia)?.label ?? null;
}

export interface LimitesListaGrupo {
  quantidadeTimes: number;
  jogadoresLinhaPorTime: number;
  jogadoresPorTime: number;
  vagasTitulares: number;
  vagasSuplentes: number;
  vagasTotais: number;
}

export function calcularLimitesListaGrupo(
  config:
    | Pick<
        GrupoConfigDados,
        "quantidade_times" | "jogadores_linha_por_time" | "vagas_suplentes"
      >
    | unknown,
): LimitesListaGrupo {
  const c =
    config &&
    typeof config === "object" &&
    ("jogadores_linha_por_time" in config || "quantidade_times" in config)
      ? (config as Pick<
          GrupoConfigDados,
          "quantidade_times" | "jogadores_linha_por_time" | "vagas_suplentes"
        >)
      : extrairConfigGrupo(config);
  const quantidadeTimes =
    typeof c.quantidade_times === "number" &&
    Number.isInteger(c.quantidade_times) &&
    c.quantidade_times >= 2 &&
    c.quantidade_times <= 4
      ? c.quantidade_times
      : 3;
  const jogadoresLinhaPorTime =
    typeof c.jogadores_linha_por_time === "number" &&
    Number.isInteger(c.jogadores_linha_por_time) &&
    c.jogadores_linha_por_time >= 3 &&
    c.jogadores_linha_por_time <= 10
      ? c.jogadores_linha_por_time
      : 4;
  const vagasSuplentes =
    typeof c.vagas_suplentes === "number" &&
    Number.isInteger(c.vagas_suplentes) &&
    c.vagas_suplentes >= 0 &&
    c.vagas_suplentes <= 15
      ? c.vagas_suplentes
      : 5;
  const jogadoresPorTime = jogadoresLinhaPorTime + 1;
  const vagasTitulares = quantidadeTimes * jogadoresPorTime;
  return {
    quantidadeTimes,
    jogadoresLinhaPorTime,
    jogadoresPorTime,
    vagasTitulares,
    vagasSuplentes,
    vagasTotais: vagasTitulares + vagasSuplentes,
  };
}
