"use client";

import { useEffect, useState } from "react";
import { AutoGrowTextarea } from "@/src/components/AutoGrowTextarea";
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Shuffle,
  Trash2,
} from "lucide-react";
import {
  BOT_MENSAGENS_BOLEIRAS,
  COMANDOS_RODAPES_BOLEIROS,
  MAX_VARIANTES_MENSAGEM_BOT,
  MENSAGEM_COMANDO_APP_SISTEMA,
  PLANOS_LABEL,
  planoPermiteBotWhatsapp,
  planoPermiteEditarMensagensBot,
  planoUsaMensagensBoleiras,
  type ComandoRodapeBot,
  type EventoBotWhatsapp,
  type PlanoGrupo,
} from "@/src/domain/mensagens-catalogo";
import {
  WHATSAPP_MENSAGENS_PADRAO,
  type WhatsappComandosVariantesConfig,
  type WhatsappEventosAtivosConfig,
  type WhatsappMensagensVariantesConfig,
} from "@/src/schemas/grupos";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";

export const ITENS_FRASES_BOT: ReadonlyArray<{
  chave: EventoBotWhatsapp;
  titulo: string;
  quando: string;
  dica: string;
  temToggle: boolean;
}> = [
  {
    chave: "boas_vindas",
    titulo: "Boas-vindas na tela inicial",
    quando: "Frase exibida no card de boas-vindas ao abrir a tela Início do app.",
    dica: "Variável disponível: {grupo}",
    temToggle: false,
  },
  {
    chave: "aquecimento_vespera",
    titulo: "Aquecimento na véspera da abertura",
    quando: "Dispara um dia antes da lista abrir, lembrando a galera do horário.",
    dica: "Variáveis: {hora_abertura}, {grupo}",
    temToggle: true,
  },
  {
    chave: "pre_abertura_hoje",
    titulo: "Pré-abertura no dia da lista",
    quando:
      "Dispara 2h e 1h antes do horário programado para abrir a lista.",
    dica: "Variáveis: {contagem_regressiva}, {hora_abertura}, {grupo}",
    temToggle: true,
  },
  {
    chave: "lista_aberta",
    titulo: "Lista da partida liberada",
    quando: "Dispara quando a lista abre automaticamente ou pelo ADM.",
    dica: "Variável disponível: {grupo}",
    temToggle: true,
  },
  {
    chave: "lembrete_vagas",
    titulo: "Lembrete de vagas abertas",
    quando:
      "Manhã e tarde (antes do jogo), após a carência da abertura e tempo sem nova inscrição.",
    dica: "Variáveis: {vagas}, {titulares}, {max_titulares}, {goleiros}, {grupo}",
    temToggle: true,
  },
  {
    chave: "lista_completa_dia_jogo",
    titulo: "Lista completa no dia do jogo",
    quando:
      "Dispara no dia do jogo quando todas as vagas estão cheias, avisando sobre o prazo de pagamento.",
    dica: "Variáveis: {titulares}, {max_titulares}, {hora_prazo}, {grupo}",
    temToggle: true,
  },
  {
    chave: "lembrete_pagamento",
    titulo: "Lembrete de pagamento (pendentes)",
    quando:
      "Dispara 2h e 1h antes do prazo de pagamento se ainda houver titulares pendentes.",
    dica: "Variáveis: {jogadores}, {quantidade}, {hora_prazo}, {grupo}",
    temToggle: true,
  },
  {
    chave: "suplente_promovido",
    titulo: "Suplente promovido para titular",
    quando: "Quando um titular sai ou vence o prazo e o próximo suplente sobe.",
    dica: "Variáveis: {jogador}, {status_pagamento}, {grupo}",
    temToggle: true,
  },
  {
    chave: "times_confirmados",
    titulo: "Times confirmados",
    quando: "Quando o ADM ou Fiscal confirma o sorteio dos times.",
    dica: "Variáveis: {times}, {grupo}",
    temToggle: true,
  },
  {
    chave: "sorteio_desatualizado",
    titulo: "Alteração após sorteio",
    quando: "Quando a lista de titulares muda depois de um sorteio já gerado.",
    dica: "Variável disponível: {grupo}",
    temToggle: true,
  },
  {
    chave: "partidas_resumo",
    titulo: "Resumo final das partidas",
    quando: "Dispara quando o ADM ou Fiscal encerra o dia de jogos com o campeão.",
    dica: "Variáveis: {resumo_campeao}, {total_partidas}, {grupo}",
    temToggle: true,
  },
  {
    chave: "teste",
    titulo: "Mensagem de teste",
    quando: "Enviada ao clicar em Enviar mensagem de teste na tela do Bot.",
    dica: "Variável disponível: {grupo}",
    temToggle: false,
  },
];

type GrupoComandoId =
  | "lista"
  | "times"
  | "pix"
  | "pendentes"
  | "local"
  | "artilheiro"
  | "garcom"
  | "paredao"
  | "ranking"
  | "fregues"
  | "placar"
  | "resenha"
  | "clima";

interface SituacaoComandoItem {
  chave: ComandoRodapeBot;
  rotulo: string;
  quando: string;
}

const GRUPOS_COMANDOS_BOT: ReadonlyArray<{
  id: GrupoComandoId;
  titulo: string;
  subtitulo: string;
  situacoes: ReadonlyArray<SituacaoComandoItem>;
}> = [
  {
    id: "lista",
    titulo: "!lista",
    subtitulo: "Faltando vagas · Com pendentes · Lotada e paga",
    situacoes: [
      {
        chave: "lista_vagas",
        rotulo: "Faltando vagas",
        quando:
          "Rodapé exibido no !lista quando ainda existem vagas abertas.",
      },
      {
        chave: "lista_pendentes",
        rotulo: "Com pendentes",
        quando:
          "Rodapé exibido no !lista quando lotou, mas há jogadores com Pix pendente.",
      },
      {
        chave: "lista_lotada",
        rotulo: "Lotada e paga",
        quando:
          "Rodapé exibido no !lista quando todas as vagas estão preenchidas e confirmadas.",
      },
    ],
  },
  {
    id: "times",
    titulo: "!times",
    subtitulo: "Rodapé abaixo da escalação confirmada",
    situacoes: [
      {
        chave: "times",
        rotulo: "Times sorteados",
        quando: "Rodapé exibido abaixo da escalação confirmada no comando !times.",
      },
    ],
  },
  {
    id: "pix",
    titulo: "!pix",
    subtitulo: "Rodapé abaixo da chave Pix",
    situacoes: [
      {
        chave: "pix",
        rotulo: "Chave Pix",
        quando:
          "Rodapé exibido abaixo da chave Pix (a chave continua isolada para copiar fácil).",
      },
    ],
  },
  {
    id: "pendentes",
    titulo: "!pendentes / !caloteiros",
    subtitulo: "Com pendentes · Todos pagos",
    situacoes: [
      {
        chave: "pendentes_cobranca",
        rotulo: "Com pendentes",
        quando:
          "Zoeira exibida no rodapé de !pendentes / !caloteiros quando ainda há jogadores devendo.",
      },
      {
        chave: "pendentes_zerado",
        rotulo: "Todos pagos",
        quando:
          "Frase exibida no !pendentes / !caloteiros quando todos os titulares já pagaram.",
      },
    ],
  },
  {
    id: "local",
    titulo: "!local / !horario",
    subtitulo: "Rodapé abaixo do endereço e horário",
    situacoes: [
      {
        chave: "local",
        rotulo: "Local e horário",
        quando: "Rodapé exibido abaixo do endereço, horário e link do mapa.",
      },
    ],
  },
  {
    id: "artilheiro",
    titulo: "!artilheiro",
    subtitulo: "Rodapé do top 5 artilheiros da temporada",
    situacoes: [
      {
        chave: "artilheiro",
        rotulo: "Artilharia da temporada",
        quando: "Zoeira exibida no rodapé do comando !artilheiro / !gols.",
      },
    ],
  },
  {
    id: "garcom",
    titulo: "!garcom",
    subtitulo: "Rodapé do top 5 em assistências",
    situacoes: [
      {
        chave: "garcom",
        rotulo: "Garçons da temporada",
        quando: "Frase exibida no rodapé do comando !garcom / !assistencias.",
      },
    ],
  },
  {
    id: "paredao",
    titulo: "!paredao",
    subtitulo: "Rodapé do ranking de goleiros",
    situacoes: [
      {
        chave: "paredao",
        rotulo: "Paredões da temporada",
        quando: "Frase exibida no rodapé do comando !paredao / !goleiros.",
      },
    ],
  },
  {
    id: "ranking",
    titulo: "!ranking",
    subtitulo: "Rodapé da classificação geral",
    situacoes: [
      {
        chave: "ranking",
        rotulo: "Classificação da temporada",
        quando: "Frase exibida no rodapé do comando !ranking / !tabela.",
      },
    ],
  },
  {
    id: "fregues",
    titulo: "!fregues",
    subtitulo: "Zoeira para o time lanterna / perdedor",
    situacoes: [
      {
        chave: "fregues",
        rotulo: "Freguesia e lanterna",
        quando: "Zoeira exibida no rodapé de !fregues / !lanterna / !zoacao.",
      },
    ],
  },
  {
    id: "placar",
    titulo: "!placar",
    subtitulo: "Rodapé dos placares da última rodada",
    situacoes: [
      {
        chave: "placar",
        rotulo: "Placares da rodada",
        quando: "Frase exibida no rodapé do comando !placar / !resultados.",
      },
    ],
  },
  {
    id: "resenha",
    titulo: "!resenha",
    subtitulo: "Frases aleatórias de vestiário",
    situacoes: [
      {
        chave: "resenha",
        rotulo: "Resenha boleira",
        quando: "Frases sorteadas quando alguém manda !resenha / !boleiro.",
      },
    ],
  },
  {
    id: "clima",
    titulo: "!clima",
    subtitulo: "Temporal · Garoa · Calor · Frio · Tempo bom",
    situacoes: [
      {
        chave: "clima_temporal",
        rotulo: "Temporal / chuva forte",
        quando:
          "Frase exibida no !clima quando há previsão de chuva forte ou temporal.",
      },
      {
        chave: "clima_garoa",
        rotulo: "Garoa / chuva leve",
        quando: "Frase exibida no !clima quando há chance de garoa ou chuva leve.",
      },
      {
        chave: "clima_calor",
        rotulo: "Calor (≥ 29°C)",
        quando: "Frase exibida no !clima quando a previsão é de calor intenso.",
      },
      {
        chave: "clima_frio",
        rotulo: "Frio (≤ 16°C)",
        quando: "Frase exibida no !clima quando a previsão é de frio.",
      },
      {
        chave: "clima_bom",
        rotulo: "Tempo bom",
        quando:
          "Frase exibida no !clima quando o tempo está firme e agradável.",
      },
    ],
  },
];

type AbaFrases = "avisos" | "comandos";

interface Props {
  plano: PlanoGrupo;
  isSuperadmin?: boolean;
  eventos: WhatsappEventosAtivosConfig;
  variantes: WhatsappMensagensVariantesConfig;
  onVariantesChange: (v: WhatsappMensagensVariantesConfig) => void;
  comandosVariantes: WhatsappComandosVariantesConfig;
  onComandosVariantesChange: (v: WhatsappComandosVariantesConfig) => void;
  salvando: boolean;
  onSalvar: () => Promise<void>;
}

export function WhatsappFrasesBotCard({
  plano,
  isSuperadmin = false,
  eventos,
  variantes,
  onVariantesChange,
  comandosVariantes,
  onComandosVariantesChange,
  salvando,
  onSalvar,
}: Props) {
  const [abaAtiva, setAbaAtiva] = useState<AbaFrases>("avisos");
  const [expandidosAvisos, setExpandidosAvisos] = useState<
    Partial<Record<EventoBotWhatsapp, boolean>>
  >({});
  const [expandidosComandos, setExpandidosComandos] = useState<
    Partial<Record<GrupoComandoId, boolean>>
  >({});
  const [avisoLocal, setAvisoLocal] = useState<string | null>(null);
  const [expandidoAppSuperadmin, setExpandidoAppSuperadmin] = useState(false);
  const [mensagemApp, setMensagemApp] = useState(MENSAGEM_COMANDO_APP_SISTEMA);
  const [mensagemAppPersonalizada, setMensagemAppPersonalizada] =
    useState(false);
  const [salvandoApp, setSalvandoApp] = useState(false);
  const [copiadoApp, setCopiadoApp] = useState(false);
  const [feedbackApp, setFeedbackApp] = useState<{
    tipo: "ok" | "erro";
    texto: string;
  } | null>(null);

  useEffect(() => {
    if (!isSuperadmin) return;
    let ativo = true;
    fetch("/api/superadmin/bot-app", { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (!ativo) return;
        if (res.ok && typeof json?.mensagem === "string") {
          setMensagemApp(json.mensagem);
          setMensagemAppPersonalizada(Boolean(json.personalizada));
        }
      })
      .catch(() => {
        // Mantém fallback padrão caso falhe a leitura inicial
      });
    return () => {
      ativo = false;
    };
  }, [isSuperadmin]);

  async function salvarMensagemApp(restaurarPadrao = false) {
    setSalvandoApp(true);
    setFeedbackApp(null);
    try {
      const res = await fetch("/api/superadmin/bot-app", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          restaurarPadrao
            ? { restaurarPadrao: true }
            : { mensagem: mensagemApp },
        ),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || typeof json?.mensagem !== "string") {
        setFeedbackApp({
          tipo: "erro",
          texto: json?.erro ?? "Não foi possível salvar a mensagem.",
        });
        return;
      }
      setMensagemApp(json.mensagem);
      setMensagemAppPersonalizada(Boolean(json.personalizada));
      setFeedbackApp({
        tipo: "ok",
        texto: restaurarPadrao
          ? "Mensagem restaurada para o padrão do sistema."
          : "Mensagem do !app salva com sucesso.",
      });
    } catch {
      setFeedbackApp({
        tipo: "erro",
        texto: "Falha de conexão ao salvar a mensagem.",
      });
    } finally {
      setSalvandoApp(false);
    }
  }

  async function copiarMensagemApp() {
    try {
      await navigator.clipboard.writeText(mensagemApp);
      setCopiadoApp(true);
      setTimeout(() => setCopiadoApp(false), 2000);
    } catch {
      // ignora se clipboard não estiver disponível
    }
  }

  const permiteBot = planoPermiteBotWhatsapp(plano);
  const usaBoleiro = planoUsaMensagensBoleiras(plano);
  const permiteEditar = planoPermiteEditarMensagensBot(plano);

  const todosAvisosExpandidos =
    ITENS_FRASES_BOT.filter((item) => expandidosAvisos[item.chave]).length ===
    ITENS_FRASES_BOT.length;
  const todosComandosExpandidos =
    GRUPOS_COMANDOS_BOT.filter((grupo) => expandidosComandos[grupo.id])
      .length === GRUPOS_COMANDOS_BOT.length;
  const todosExpandidos =
    abaAtiva === "avisos" ? todosAvisosExpandidos : todosComandosExpandidos;

  const eventosConfiguraveis = ITENS_FRASES_BOT.filter((i) => i.temToggle);
  const totalEventosAtivos = eventosConfiguraveis.filter(
    (i) => eventos[i.chave as keyof WhatsappEventosAtivosConfig],
  ).length;

  function alternarTodos() {
    if (abaAtiva === "avisos") {
      if (todosAvisosExpandidos) {
        setExpandidosAvisos({});
        return;
      }
      const proximo: Partial<Record<EventoBotWhatsapp, boolean>> = {};
      for (const item of ITENS_FRASES_BOT) proximo[item.chave] = true;
      setExpandidosAvisos(proximo);
      return;
    }

    if (todosComandosExpandidos) {
      setExpandidosComandos({});
      return;
    }
    const proximo: Partial<Record<GrupoComandoId, boolean>> = {};
    for (const grupo of GRUPOS_COMANDOS_BOT) proximo[grupo.id] = true;
    setExpandidosComandos(proximo);
  }

  function obterListaVariantesAviso(chave: EventoBotWhatsapp): string[] {
    if (!usaBoleiro) return [WHATSAPP_MENSAGENS_PADRAO[chave]];
    if (permiteEditar) {
      const custom = variantes[chave];
      if (custom && custom.length > 0) return custom;
    }
    return [...BOT_MENSAGENS_BOLEIRAS[chave]];
  }

  function obterListaVariantesComando(chave: ComandoRodapeBot): string[] {
    if (!usaBoleiro) return [];
    if (permiteEditar) {
      const custom = comandosVariantes[chave];
      if (custom && custom.length > 0) return custom;
    }
    return [...COMANDOS_RODAPES_BOLEIROS[chave]];
  }

  function atualizarVarianteAviso(
    chave: EventoBotWhatsapp,
    indice: number,
    novoTexto: string,
  ) {
    const listaAtual = obterListaVariantesAviso(chave);
    onVariantesChange({
      ...variantes,
      [chave]: listaAtual.map((item, idx) =>
        idx === indice ? novoTexto : item,
      ),
    });
  }

  function adicionarVarianteAviso(chave: EventoBotWhatsapp) {
    const listaAtual = obterListaVariantesAviso(chave);
    if (listaAtual.length >= MAX_VARIANTES_MENSAGEM_BOT) return;
    onVariantesChange({ ...variantes, [chave]: [...listaAtual, ""] });
  }

  function removerVarianteAviso(chave: EventoBotWhatsapp, indice: number) {
    const listaAtual = obterListaVariantesAviso(chave);
    if (listaAtual.length <= 1) return;
    onVariantesChange({
      ...variantes,
      [chave]: listaAtual.filter((_, idx) => idx !== indice),
    });
  }

  function restaurarAvisoPadrao(chave: EventoBotWhatsapp) {
    const proximo = { ...variantes };
    delete proximo[chave];
    onVariantesChange(proximo);
    setAvisoLocal(
      "Frases originais do sistema restauradas para este evento. Clique em Salvar frases para confirmar.",
    );
  }

  function atualizarVarianteComando(
    chave: ComandoRodapeBot,
    indice: number,
    novoTexto: string,
  ) {
    const listaAtual = obterListaVariantesComando(chave);
    onComandosVariantesChange({
      ...comandosVariantes,
      [chave]: listaAtual.map((item, idx) =>
        idx === indice ? novoTexto : item,
      ),
    });
  }

  function adicionarVarianteComando(chave: ComandoRodapeBot) {
    const listaAtual = obterListaVariantesComando(chave);
    if (listaAtual.length >= MAX_VARIANTES_MENSAGEM_BOT) return;
    onComandosVariantesChange({
      ...comandosVariantes,
      [chave]: [...listaAtual, ""],
    });
  }

  function removerVarianteComando(chave: ComandoRodapeBot, indice: number) {
    const listaAtual = obterListaVariantesComando(chave);
    if (listaAtual.length <= 1) return;
    onComandosVariantesChange({
      ...comandosVariantes,
      [chave]: listaAtual.filter((_, idx) => idx !== indice),
    });
  }

  function restaurarComandoPadrao(chave: ComandoRodapeBot) {
    const proximo = { ...comandosVariantes };
    delete proximo[chave];
    onComandosVariantesChange(proximo);
    setAvisoLocal(
      "Rodapés originais do sistema restaurados para este comando. Clique em Salvar frases para confirmar.",
    );
  }

  function restaurarTudoPadrao() {
    onVariantesChange({});
    onComandosVariantesChange({});
    setAvisoLocal(
      "Todas as frases originais do sistema (avisos e comandos) foram restauradas. Clique em Salvar frases para confirmar.",
    );
  }

  if (!permiteBot) {
    return (
      <section className="space-y-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-[#1a1a2e]">
            Frases automáticas do bot
          </h2>
          <span className="rounded-full bg-[#f1f5f9] px-2.5 py-0.5 text-xs font-bold text-[#475569]">
            Plano {PLANOS_LABEL[plano]}
          </span>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
          <p className="font-bold">
            Mensagens automáticas disponíveis a partir do Plano Basic
          </p>
          <p className="mt-1 leading-relaxed text-amber-900">
            No plano <strong>Basic</strong> o bot envia as mensagens padrão; e
            no <strong>Pro</strong> sorteia frases boleiras aleatórias sem
            repetir e permite criar e editar até {MAX_VARIANTES_MENSAGEM_BOT}{" "}
            variações por evento e comando.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      {/* Cabeçalho compacto + abas Avisos / Comandos + atalho Expandir todas */}
      <div className="rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-extrabold text-[#1a1a2e]">
                Frases do Bot
              </h2>
              <span className="rounded-full bg-[#e8f4ff] px-2.5 py-0.5 text-[11px] font-bold text-[#0066e6]">
                Plano {PLANOS_LABEL[plano]} ·{" "}
                {permiteEditar
                  ? `Personalizável (até ${MAX_VARIANTES_MENSAGEM_BOT})`
                  : usaBoleiro
                    ? "Boleiro Aleatório"
                    : "Mensagens Padrão"}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#5a6270]">
              {permiteEditar
                ? `Personalize até ${MAX_VARIANTES_MENSAGEM_BOT} variações por item (exclusivo deste grupo). Você pode restaurar as frases originais do sistema a qualquer momento.`
                : usaBoleiro
                  ? "Toque em um item para ver as variações boleiras sorteadas sem repetir."
                  : "No Plano Basic o bot usa as mensagens padrão. Faça upgrade para o Pro para liberar frases boleiras aleatórias e edição livre."}
            </p>
          </div>

          {(abaAtiva === "avisos" || usaBoleiro) && (
            <button
              type="button"
              onClick={alternarTodos}
              className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2 text-xs font-bold text-[#1a1a2e] transition hover:bg-[#f1f5f9] active:scale-[0.98] sm:w-auto"
            >
              {todosExpandidos ? (
                <>
                  <ChevronsDownUp
                    size={ICON_SIZE.sm}
                    strokeWidth={ICON_STROKE}
                    aria-hidden="true"
                  />
                  <span>Recolher todas</span>
                </>
              ) : (
                <>
                  <ChevronsUpDown
                    size={ICON_SIZE.sm}
                    strokeWidth={ICON_STROKE}
                    aria-hidden="true"
                  />
                  <span>Expandir todas</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Seletor de 2 abas: Avisos automáticos vs Comandos (estilo card ativo) */}
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            aria-pressed={abaAtiva === "avisos"}
            onClick={() => setAbaAtiva("avisos")}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
              abaAtiva === "avisos"
                ? "border-[#0066e6] bg-[#f4f9ff] text-[#0066e6] ring-1 ring-[#0066e6]/20 dark:border-[#38c6ff]/75 dark:bg-[#0a214d] dark:text-white dark:ring-1 dark:ring-[#38c6ff]/25"
                : "border-[#e2e8f0] bg-white text-[#475569] hover:border-[#cbd5e1] hover:text-[#1a1a2e] dark:border-[#1e3a6e]/70 dark:bg-[#081636] dark:text-[#94a3b8] dark:hover:border-[#274884] dark:hover:text-white"
            }`}
          >
            <span>Avisos ({ITENS_FRASES_BOT.length})</span>
            {abaAtiva === "avisos" && (
              <span className="rounded-full bg-[#0066e6] px-2 py-0.5 text-[10px] font-bold text-white">
                Ativo
              </span>
            )}
          </button>
          <button
            type="button"
            aria-pressed={abaAtiva === "comandos"}
            onClick={() => setAbaAtiva("comandos")}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
              abaAtiva === "comandos"
                ? "border-[#0066e6] bg-[#f4f9ff] text-[#0066e6] ring-1 ring-[#0066e6]/20 dark:border-[#38c6ff]/75 dark:bg-[#0a214d] dark:text-white dark:ring-1 dark:ring-[#38c6ff]/25"
                : "border-[#e2e8f0] bg-white text-[#475569] hover:border-[#cbd5e1] hover:text-[#1a1a2e] dark:border-[#1e3a6e]/70 dark:bg-[#081636] dark:text-[#94a3b8] dark:hover:border-[#274884] dark:hover:text-white"
            }`}
          >
            <span>Comandos ({GRUPOS_COMANDOS_BOT.length})</span>
            {abaAtiva === "comandos" && (
              <span className="rounded-full bg-[#0066e6] px-2 py-0.5 text-[10px] font-bold text-white">
                Ativo
              </span>
            )}
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#475569]">
          {abaAtiva === "avisos" ? (
            <span className="rounded-full bg-[#f1f5f9] px-2.5 py-1">
              {totalEventosAtivos}/{eventosConfiguraveis.length} eventos ativos
            </span>
          ) : (
            <span className="rounded-full bg-[#f1f5f9] px-2.5 py-1">
              Rodapé dos comandos (!lista, !times, !pix, !pendentes, !local, !clima)
            </span>
          )}
          {usaBoleiro && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f4ff] px-2.5 py-1 text-[#0066e6]">
              <Shuffle size={12} strokeWidth={ICON_STROKE} aria-hidden="true" />
              <span>Sorteio sem repetir</span>
            </span>
          )}
        </div>

        {avisoLocal && (
          <div className="mt-3 rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-3 py-2 text-xs font-semibold text-[#0066e6]">
            {avisoLocal}
          </div>
        )}
      </div>

      {/* ABA 1: Avisos automáticos */}
      {abaAtiva === "avisos" && (
        <div className="space-y-2.5">
          {ITENS_FRASES_BOT.map((item) => {
            const aberto = Boolean(expandidosAvisos[item.chave]);
            const chaveToggle = item.chave as keyof WhatsappEventosAtivosConfig;
            const ativoEvento = item.temToggle ? eventos[chaveToggle] : true;
            const listaFrases = obterListaVariantesAviso(item.chave);
            const qtd = listaFrases.length;

            return (
              <div
                key={item.chave}
                className={`overflow-hidden rounded-2xl border bg-white transition ${
                  aberto
                    ? "border-[#93c5fd] shadow-xs"
                    : "border-[#e2e8f0] hover:border-[#cbd5e1]"
                }`}
              >
                <div className="flex items-center gap-2 p-3 sm:p-3.5">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandidosAvisos((prev) => ({
                        ...prev,
                        [item.chave]: !prev[item.chave],
                      }))
                    }
                    aria-expanded={aberto}
                    className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition ${
                        aberto
                          ? "bg-[#0066e6] text-white"
                          : "bg-[#e8f4ff] text-[#0066e6]"
                      }`}
                    >
                      {aberto ? (
                        <ChevronDown
                          size={ICON_SIZE.sm}
                          strokeWidth={ICON_STROKE}
                          aria-hidden="true"
                        />
                      ) : (
                        <ChevronRight
                          size={ICON_SIZE.sm}
                          strokeWidth={ICON_STROKE}
                          aria-hidden="true"
                        />
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-extrabold text-[#1a1a2e]">
                        {item.titulo}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                        <span className="text-[#5a6270]">
                          {permiteEditar
                            ? `${qtd}/${MAX_VARIANTES_MENSAGEM_BOT} ${qtd === 1 ? "variação" : "variações"}`
                            : usaBoleiro
                              ? `${qtd} ${qtd === 1 ? "variação" : "variações"}`
                              : "1 frase padrão"}
                        </span>
                        {item.temToggle && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              ativoEvento
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-[#f1f5f9] text-[#64748b]"
                            }`}
                          >
                            {ativoEvento ? "Ativo" : "Pausado"}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                </div>

                {aberto && (
                  <div className="space-y-3 border-t border-[#f1f5f9] bg-[#f8fafc] p-3 sm:p-4">
                    <p className="text-xs text-[#5a6270]">{item.quando}</p>

                    {permiteEditar ? (
                      <div className="space-y-2.5">
                        {listaFrases.map((textoFrase, idx) => (
                          <div
                            key={`${item.chave}-${idx}`}
                            className="space-y-1.5 rounded-xl border border-[#e2e8f0] bg-white p-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-[#0066e6]">
                                Variação {idx + 1}
                              </span>
                              {listaFrases.length > 1 && (
                                <button
                                  type="button"
                                  disabled={salvando || !ativoEvento}
                                  onClick={() =>
                                    removerVarianteAviso(item.chave, idx)
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                                >
                                  <Trash2
                                    size={12}
                                    strokeWidth={ICON_STROKE}
                                    aria-hidden="true"
                                  />
                                  <span>Remover</span>
                                </button>
                              )}
                            </div>
                            <AutoGrowTextarea
                              rows={2}
                              maxLength={500}
                              disabled={salvando || !ativoEvento}
                              value={textoFrase}
                              placeholder="Digite a frase desta variação..."
                              onChange={(e) =>
                                atualizarVarianteAviso(
                                  item.chave,
                                  idx,
                                  e.target.value,
                                )
                              }
                              className="w-full rounded-xl border border-[#cbd5e1] bg-white px-3 py-2 text-xs leading-relaxed text-[#1a1a2e] outline-none focus:border-[#0066e6] disabled:opacity-50"
                            />
                          </div>
                        ))}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          {listaFrases.length < MAX_VARIANTES_MENSAGEM_BOT ? (
                            <button
                              type="button"
                              disabled={salvando || !ativoEvento}
                              onClick={() => adicionarVarianteAviso(item.chave)}
                              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-3 py-1.5 text-xs font-bold text-[#0066e6] transition hover:bg-[#d6ebff] disabled:opacity-50"
                            >
                              <Plus
                                size={14}
                                strokeWidth={ICON_STROKE}
                                aria-hidden="true"
                              />
                              <span>
                                Adicionar variação ({listaFrases.length}/
                                {MAX_VARIANTES_MENSAGEM_BOT})
                              </span>
                            </button>
                          ) : (
                            <span className="text-[11px] font-semibold text-[#5a6270]">
                              Limite de {MAX_VARIANTES_MENSAGEM_BOT} variações
                              atingido.
                            </span>
                          )}

                          <button
                            type="button"
                            disabled={salvando}
                            onClick={() => restaurarAvisoPadrao(item.chave)}
                            className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold text-[#5a6270] hover:text-[#1a1a2e] hover:underline"
                          >
                            <RotateCcw
                              size={12}
                              strokeWidth={ICON_STROKE}
                              aria-hidden="true"
                            />
                            <span>Restaurar padrão</span>
                          </button>
                        </div>

                        <p className="text-[11px] text-[#5a6270]">{item.dica}</p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {listaFrases.map((textoFrase, idx) => (
                          <div
                            key={`${item.chave}-ro-${idx}`}
                            className="rounded-xl border border-[#e2e8f0] bg-white p-3"
                          >
                            {usaBoleiro && (
                              <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-[#0066e6]">
                                Variação {idx + 1}
                              </p>
                            )}
                            <p className="whitespace-pre-line text-xs leading-relaxed text-[#1a1a2e]">
                              {textoFrase}
                            </p>
                          </div>
                        ))}

                        <div className="flex items-center gap-2 rounded-xl border border-[#e2e8f0] bg-white/80 px-3 py-2 text-[11px] text-[#5a6270]">
                          <Lock
                            size={13}
                            strokeWidth={ICON_STROKE}
                            className="shrink-0 text-[#0066e6]"
                            aria-hidden="true"
                          />
                          <span>
                            {usaBoleiro
                              ? `Edição livre e até ${MAX_VARIANTES_MENSAGEM_BOT} variações por evento disponíveis no Plano Pro.`
                              : "Faça upgrade para o Plano Pro para liberar variações boleiras aleatórias e edição livre."}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {isSuperadmin && (
            <div className="overflow-hidden rounded-2xl border border-[#bfdbfe] bg-white shadow-xs">
              <div className="flex items-center justify-between gap-2 px-3.5 py-3">
                <button
                  type="button"
                  onClick={() => setExpandidoAppSuperadmin((prev) => !prev)}
                  aria-expanded={expandidoAppSuperadmin}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition ${
                      expandidoAppSuperadmin
                        ? "bg-[#0066e6] text-white"
                        : "bg-[#e8f4ff] text-[#0066e6]"
                    }`}
                  >
                    {expandidoAppSuperadmin ? (
                      <ChevronDown
                        size={ICON_SIZE.sm}
                        strokeWidth={ICON_STROKE}
                        aria-hidden="true"
                      />
                    ) : (
                      <ChevronRight
                        size={ICON_SIZE.sm}
                        strokeWidth={ICON_STROKE}
                        aria-hidden="true"
                      />
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-1.5 text-sm font-extrabold text-[#1a1a2e]">
                      <span className="rounded-full bg-[#e8f4ff] px-2 py-0.5 text-[10px] font-bold text-[#0066e6]">
                        Superadmin
                      </span>
                      <span className="truncate">Comando !app</span>
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                      <span className="text-[#5a6270]">
                        {mensagemAppPersonalizada
                          ? "Personalizada"
                          : "Padrão do sistema"}
                      </span>
                      <span className="text-[#94a3b8]">·</span>
                      <span className="text-[#5a6270]">
                        Oculto para ADM e Fiscal
                      </span>
                    </div>
                  </div>
                </button>
              </div>

              {expandidoAppSuperadmin && (
                <div className="space-y-3 border-t border-[#e2e8f0] bg-[#f8fafc] px-3.5 py-3">
                  <p className="text-xs text-[#475569]">
                    Enviada quando alguém digita <code>!app</code>,{" "}
                    <code>!site</code>, <code>!link</code>,{" "}
                    <code>!baixar</code> ou <code>!instalar</code> no grupo.
                  </p>

                  <AutoGrowTextarea
                    rows={6}
                    maxLength={2000}
                    disabled={salvandoApp}
                    value={mensagemApp}
                    placeholder="Digite a mensagem do comando !app..."
                    onChange={(e) => setMensagemApp(e.target.value)}
                    aria-label="Texto do comando !app"
                    className="w-full rounded-xl border border-[#cbd5e1] bg-white px-3 py-2 text-xs leading-relaxed text-[#1a1a2e] outline-none focus:border-[#0066e6] disabled:opacity-50"
                  />

                  <p className="text-[11px] text-[#5a6270]">
                    Use <code>{"{grupo}"}</code> para o nome do grupo. O link
                    oficial (<code>APP_URL</code>) é incluído automaticamente.
                  </p>

                  {feedbackApp && (
                    <p
                      className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                        feedbackApp.tipo === "ok"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-red-50 text-red-700"
                      }`}
                    >
                      {feedbackApp.texto}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={salvandoApp}
                        onClick={() => void copiarMensagemApp()}
                        className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-[#cbd5e1] bg-white px-3 py-1.5 text-xs font-bold text-[#1a1a2e] transition hover:border-[#0066e6] hover:text-[#0066e6] disabled:opacity-50"
                      >
                        {copiadoApp ? (
                          <>
                            <Check
                              size={13}
                              strokeWidth={ICON_STROKE}
                              aria-hidden="true"
                            />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy
                              size={13}
                              strokeWidth={ICON_STROKE}
                              aria-hidden="true"
                            />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>

                      {(mensagemAppPersonalizada ||
                        mensagemApp.trim() !==
                          MENSAGEM_COMANDO_APP_SISTEMA.trim()) && (
                        <button
                          type="button"
                          disabled={salvandoApp}
                          onClick={() => void salvarMensagemApp(true)}
                          className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold text-[#5a6270] hover:text-[#1a1a2e] hover:underline disabled:opacity-50"
                        >
                          <RotateCcw
                            size={12}
                            strokeWidth={ICON_STROKE}
                            aria-hidden="true"
                          />
                          <span>Restaurar padrão</span>
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={
                        salvandoApp || !mensagemApp.trim()
                      }
                      onClick={() => void salvarMensagemApp(false)}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#0066e6] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#0052bd] disabled:opacity-50"
                    >
                      <Save
                        size={13}
                        strokeWidth={ICON_STROKE}
                        aria-hidden="true"
                      />
                      <span>{salvandoApp ? "Salvando..." : "Salvar !app"}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ABA 2: Rodapé dos comandos (!lista, !times, !pix, !local) */}
      {abaAtiva === "comandos" &&
        (!usaBoleiro ? (
          <div className="rounded-2xl border border-[#e2e8f0] bg-white p-4 text-xs text-[#475569]">
            <p className="font-extrabold text-[#1a1a2e]">
              Comandos no modo limpo (Plano {PLANOS_LABEL[plano]})
            </p>
            <p className="mt-1 leading-relaxed text-[#5a6270]">
              No Plano Basic, os comandos (<code>!lista</code>,{" "}
              <code>!times</code>, <code>!pix</code>, <code>!local</code>,{" "}
              <code>!clima</code> e <code>!ajuda</code>) enviam apenas os dados estruturados da
              partida, sem frases boleiras no rodapé. No Plano{" "}
              <strong>Pro</strong> o bot sorteia rodapés boleiros e permite
              personalizar até {MAX_VARIANTES_MENSAGEM_BOT} variações por
              comando.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {GRUPOS_COMANDOS_BOT.map((grupo) => {
              const aberto = Boolean(expandidosComandos[grupo.id]);
              const totalSituacoes = grupo.situacoes.length;
              const totalVariacoes = grupo.situacoes.reduce(
                (acc, sit) => acc + obterListaVariantesComando(sit.chave).length,
                0,
              );

              return (
                <div
                  key={grupo.id}
                  className={`overflow-hidden rounded-2xl border bg-white transition ${
                    aberto
                      ? "border-[#93c5fd] shadow-xs"
                      : "border-[#e2e8f0] hover:border-[#cbd5e1]"
                  }`}
                >
                  <div className="flex items-center gap-2 p-3 sm:p-3.5">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandidosComandos((prev) => ({
                          ...prev,
                          [grupo.id]: !prev[grupo.id],
                        }))
                      }
                      aria-expanded={aberto}
                      className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition ${
                          aberto
                            ? "bg-[#0066e6] text-white"
                            : "bg-[#e8f4ff] text-[#0066e6]"
                        }`}
                      >
                        {aberto ? (
                          <ChevronDown
                            size={ICON_SIZE.sm}
                            strokeWidth={ICON_STROKE}
                            aria-hidden="true"
                          />
                        ) : (
                          <ChevronRight
                            size={ICON_SIZE.sm}
                            strokeWidth={ICON_STROKE}
                            aria-hidden="true"
                          />
                        )}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-extrabold text-[#1a1a2e]">
                            {grupo.titulo}
                          </p>
                          <span className="rounded-full bg-[#f1f5f9] px-2 py-0.5 text-[10px] font-bold text-[#475569]">
                            {totalSituacoes > 1
                              ? `${totalSituacoes} situações · ${totalVariacoes} variações`
                              : `${totalVariacoes}/${MAX_VARIANTES_MENSAGEM_BOT} ${totalVariacoes === 1 ? "variação" : "variações"}`}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] font-semibold text-[#5a6270]">
                          {grupo.subtitulo}
                        </p>
                      </div>
                    </button>
                  </div>

                  {aberto && (
                    <div className="divide-y divide-[#cbd5e1] border-t border-[#f1f5f9] bg-[#f8fafc] dark:divide-[#1e3a6e]">
                      {grupo.situacoes.map((sit) => {
                        const listaFrases = obterListaVariantesComando(
                          sit.chave,
                        );
                        return (
                          <div
                            key={sit.chave}
                            className="space-y-3 p-3 sm:p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="min-w-0">
                                {totalSituacoes > 1 && (
                                  <span className="inline-flex rounded-full bg-[#e8f4ff] px-2.5 py-0.5 text-[11px] font-extrabold text-[#0066e6]">
                                    {sit.rotulo}
                                  </span>
                                )}
                                <p
                                  className={`${totalSituacoes > 1 ? "mt-1.5" : ""} text-xs text-[#5a6270]`}
                                >
                                  {sit.quando}
                                </p>
                              </div>
                              {totalSituacoes > 1 && (
                                <span className="text-[11px] font-bold text-[#5a6270]">
                                  {listaFrases.length}/{MAX_VARIANTES_MENSAGEM_BOT}{" "}
                                  {listaFrases.length === 1
                                    ? "variação"
                                    : "variações"}
                                </span>
                              )}
                            </div>

                            {permiteEditar ? (
                              <div className="space-y-2.5">
                                {listaFrases.map((textoFrase, idx) => (
                                  <div
                                    key={`${sit.chave}-${idx}`}
                                    className="space-y-1.5 rounded-xl border border-[#e2e8f0] bg-white p-2.5"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[11px] font-bold text-[#0066e6]">
                                        Variação {idx + 1}
                                      </span>
                                      {listaFrases.length > 1 && (
                                        <button
                                          type="button"
                                          disabled={salvando}
                                          onClick={() =>
                                            removerVarianteComando(
                                              sit.chave,
                                              idx,
                                            )
                                          }
                                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                                        >
                                          <Trash2
                                            size={12}
                                            strokeWidth={ICON_STROKE}
                                            aria-hidden="true"
                                          />
                                          <span>Remover</span>
                                        </button>
                                      )}
                                    </div>
                                    <AutoGrowTextarea
                                      rows={2}
                                      maxLength={300}
                                      disabled={salvando}
                                      value={textoFrase}
                                      placeholder="Digite o rodapé desta variação..."
                                      onChange={(e) =>
                                        atualizarVarianteComando(
                                          sit.chave,
                                          idx,
                                          e.target.value,
                                        )
                                      }
                                      className="w-full rounded-xl border border-[#cbd5e1] bg-white px-3 py-2 text-xs leading-relaxed text-[#1a1a2e] outline-none focus:border-[#0066e6] disabled:opacity-50"
                                    />
                                  </div>
                                ))}

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                                  {listaFrases.length <
                                  MAX_VARIANTES_MENSAGEM_BOT ? (
                                    <button
                                      type="button"
                                      disabled={salvando}
                                      onClick={() =>
                                        adicionarVarianteComando(sit.chave)
                                      }
                                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-3 py-1.5 text-xs font-bold text-[#0066e6] transition hover:bg-[#d6ebff] disabled:opacity-50"
                                    >
                                      <Plus
                                        size={14}
                                        strokeWidth={ICON_STROKE}
                                        aria-hidden="true"
                                      />
                                      <span>
                                        Adicionar variação ({listaFrases.length}
                                        /{MAX_VARIANTES_MENSAGEM_BOT})
                                      </span>
                                    </button>
                                  ) : (
                                    <span className="text-[11px] font-semibold text-[#5a6270]">
                                      Limite de {MAX_VARIANTES_MENSAGEM_BOT}{" "}
                                      variações atingido.
                                    </span>
                                  )}

                                  <button
                                    type="button"
                                    disabled={salvando}
                                    onClick={() =>
                                      restaurarComandoPadrao(sit.chave)
                                    }
                                    className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold text-[#5a6270] hover:text-[#1a1a2e] hover:underline"
                                  >
                                    <RotateCcw
                                      size={12}
                                      strokeWidth={ICON_STROKE}
                                      aria-hidden="true"
                                    />
                                    <span>Restaurar padrão</span>
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="space-y-2">
                                {listaFrases.map((textoFrase, idx) => (
                                  <div
                                    key={`${sit.chave}-ro-${idx}`}
                                    className="rounded-xl border border-[#e2e8f0] bg-white p-3"
                                  >
                                    <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-[#0066e6]">
                                      Variação {idx + 1}
                                    </p>
                                    <p className="whitespace-pre-line text-xs leading-relaxed text-[#1a1a2e]">
                                      {textoFrase}
                                    </p>
                                  </div>
                                ))}

                                <div className="flex items-center gap-2 rounded-xl border border-[#e2e8f0] bg-white/80 px-3 py-2 text-[11px] text-[#5a6270]">
                                  <Lock
                                    size={13}
                                    strokeWidth={ICON_STROKE}
                                    className="shrink-0 text-[#0066e6]"
                                    aria-hidden="true"
                                  />
                                  <span>
                                    Edição livre e até{" "}
                                    {MAX_VARIANTES_MENSAGEM_BOT} variações por
                                    comando disponíveis no Plano Pro.
                                  </span>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}

      {/* Rodapé de ações (edição liberada no Plano Pro) */}
      {permiteEditar && (
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            disabled={salvando}
            onClick={restaurarTudoPadrao}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#e2e8f0] bg-white px-4 py-2 text-xs font-bold text-[#5a6270] transition hover:bg-[#f8fafc] hover:text-[#1a1a2e] disabled:opacity-50"
          >
            <RotateCcw
              size={ICON_SIZE.sm}
              strokeWidth={ICON_STROKE}
              aria-hidden="true"
            />
            <span>Restaurar tudo</span>
          </button>

          <button
            type="button"
            disabled={salvando}
            onClick={() => {
              setAvisoLocal(null);
              void onSalvar();
            }}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#0066e6] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60 sm:w-auto"
          >
            {salvando ? "Salvando..." : "Salvar frases"}
          </button>
        </div>
      )}
    </section>
  );
}
