"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  MessageSquare,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { AcordeaoConfig } from "@/src/components/AcordeaoConfig";
import { AppLoader } from "@/src/components/AppLoader";
import { ConfirmDialog } from "@/src/components/ConfirmDialog";
import { Toast } from "@/src/components/Toast";
import { useGestaoVoltarOverride } from "@/src/components/GestaoTabs";
import { useSelecaoGrupoSincronizada } from "@/src/components/GrupoSeletorTopo";
import { useGrupos } from "@/src/components/GruposProvider";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import { avaliarPendenciasSetupGrupo } from "@/src/domain/grupo-setup";
import {
  sugerirAjusteHorariosGrupo,
  validarRegrasHorariosGrupo,
  type CampoHorarioGrupo,
} from "@/src/domain/cronograma";
import {
  LEMBRETE_VAGAS_CONFIG_PADRAO,
  type LembreteVagasConfig,
} from "@/src/domain/lembrete-vagas";
import type {
  ComandoRodapeBot,
  EventoBotWhatsapp,
  PlanoGrupo,
} from "@/src/domain/mensagens-catalogo";
import {
  WHATSAPP_EVENTOS_PADRAO,
  WHATSAPP_MENSAGENS_PADRAO,
  type GrupoConfigDados,
  type WhatsappComandosVariantesConfig,
  type WhatsappEventosAtivosConfig,
  type WhatsappMensagensConfig,
  type WhatsappMensagensVariantesConfig,
} from "@/src/schemas/grupos";
import {
  GRUPO_FORM_INICIAL,
  GrupoDadosFields,
  type GrupoFormValores,
} from "@/src/components/GrupoDadosFields";
import { MercadoPagoConfigCard } from "@/src/components/MercadoPagoConfigCard";
import {
  WhatsappBotConfigCard,
  type SubsecaoBot,
} from "@/src/components/WhatsappBotConfigCard";
import { PermissoesGrupoCard } from "@/src/components/PermissoesGrupoCard";
import {
  resolverPermissoesGrupo,
  temAcessoTelaConfiguracoes,
  temPermissaoGestao,
} from "@/src/domain/permissoes";

interface GrupoItem {
  id: string;
  nome: string;
  papel_adm: boolean;
  papel_fiscal?: boolean;
  is_superadmin?: boolean;
  config?: GrupoConfigDados;
}

type SecaoConfig =
  | "dados"
  | "financeiro"
  | "lista"
  | "bot"
  | "permissoes";

interface HorariosConfigSnapshot {
  hora_prazo_pagamento: string;
  hora_fechamento_lista: string;
  hora_sorteio: string;
  hora_jogo: string;
  hora_fim_jogo: string;
}

interface ModalAjusteHorariosState {
  titulo: string;
  descricao: string;
  camposEditaveis: Array<{
    campo: CampoHorarioGrupo;
    label: string;
    anterior: string;
  }>;
  valores: HorariosConfigSnapshot;
  fechamentoVinculadoAoSorteio: boolean;
}

function resolverSecaoInicial(param: string | null): SecaoConfig | null {
  if (param === "dados" || param === "geral") return "dados";
  if (param === "partida") return "lista";
  if (
    param === "financeiro" ||
    param === "lista" ||
    param === "bot" ||
    param === "permissoes"
  ) {
    return param;
  }
  return null;
}

export function ConfiguracoesGrupoClient() {
  const searchParams = useSearchParams();
  const grupoParam = searchParams.get("grupoId");
  const abaParam = searchParams.get("aba");

  const [secaoAtiva, setSecaoAtiva] = useState<SecaoConfig | null>(() =>
    resolverSecaoInicial(abaParam),
  );
  const [subsecaoBot, setSubsecaoBot] = useState<SubsecaoBot | null>(null);
  const [acordeaoSuplentesAberto, setAcordeaoSuplentesAberto] = useState(false);
  const { grupos: gruposCtx, inicializado: gruposInicializados } = useGrupos();
  const gruposPermitidos = useMemo(
    () =>
      (gruposCtx as GrupoItem[]).filter((g) =>
        temAcessoTelaConfiguracoes({
          isSuperadmin: Boolean(g.is_superadmin),
          papelAdm: Boolean(g.papel_adm),
          papelFiscal: Boolean(g.papel_fiscal),
          permissoes: resolverPermissoesGrupo(g.config?.permissoes),
        }),
      ),
    [gruposCtx],
  );
  const [gruposExtras, setGruposExtras] = useState<GrupoItem[] | null>(null);
  const grupos = gruposExtras ?? gruposPermitidos;
  const setGrupos = (updater: (prev: GrupoItem[]) => GrupoItem[]) =>
    setGruposExtras((prev) => updater(prev ?? gruposPermitidos));
  const [grupoId] = useSelecaoGrupoSincronizada(grupos, grupoParam);
  const [grupoCarregadoId, setGrupoCarregadoId] = useState<string>("");
  const [form, setForm] = useState<GrupoFormValores>(GRUPO_FORM_INICIAL);
  const [podeEditar, setPodeEditar] = useState(false);
  const [podeEditarDados, setPodeEditarDados] = useState(false);
  const [podeEditarLista, setPodeEditarLista] = useState(false);
  const [podeEditarPartida, setPodeEditarPartida] = useState(false);
  const [podeEditarBot, setPodeEditarBot] = useState(false);
  const [ehSuperadmin, setEhSuperadmin] = useState(false);

  // Regra de convidados (ADM e Fiscal podem ajustar a qualquer momento)
  const [podeConfigurarConvidados, setPodeConfigurarConvidados] =
    useState(false);
  const [convidadosAtivo, setConvidadosAtivo] = useState(true);
  const [convidadosLimiteTotal, setConvidadosLimiteTotal] = useState<
    number | null
  >(5);
  const [convidadosLimite, setConvidadosLimite] = useState<number | null>(null);
  const [promoverSuplenteAntesPrazo, setPromoverSuplenteAntesPrazo] =
    useState(false);
  const [creditoCancelamentoAtivo, setCreditoCancelamentoAtivo] =
    useState(true);
  const [salvandoConvidados, setSalvandoConvidados] = useState(false);
  const [msgConvidados, setMsgConvidados] = useState<string | null>(null);
  const [erroConvidados, setErroConvidados] = useState<string | null>(null);

  // Bot de WhatsApp (Baileys)
  const [planoGrupo, setPlanoGrupo] = useState<PlanoGrupo>("pro");
  const [whatsappServidorConfigurado, setWhatsappServidorConfigurado] =
    useState(false);
  const [whatsappBotAtivo, setWhatsappBotAtivo] = useState(false);
  const [whatsappComandosAtivos, setWhatsappComandosAtivos] = useState(true);
  const [whatsappGrupoJid, setWhatsappGrupoJid] = useState("");
  const [whatsappMensagens, setWhatsappMensagens] =
    useState<WhatsappMensagensConfig>({ ...WHATSAPP_MENSAGENS_PADRAO });
  const [whatsappVariantes, setWhatsappVariantes] =
    useState<WhatsappMensagensVariantesConfig>({});
  const [whatsappComandosVariantes, setWhatsappComandosVariantes] =
    useState<WhatsappComandosVariantesConfig>({});
  const [whatsappEventos, setWhatsappEventos] =
    useState<WhatsappEventosAtivosConfig>({ ...WHATSAPP_EVENTOS_PADRAO });
  const [whatsappLembreteConfig, setWhatsappLembreteConfig] =
    useState<LembreteVagasConfig>({ ...LEMBRETE_VAGAS_CONFIG_PADRAO });

  const carregandoGrupos = !gruposInicializados;
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [avisoListaAberta, setAvisoListaAberta] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTipo, setToastTipo] = useState<"sucesso" | "erro">("sucesso");
  const [partidaEmAndamento, setPartidaEmAndamento] = useState(false);
  const [confirmarZerarSorteioMsg, setConfirmarZerarSorteioMsg] = useState<string | null>(null);
  const [confirmarHorarioJogoMsg, setConfirmarHorarioJogoMsg] = useState<string | null>(null);
  const [confirmouZerarNaSessao, setConfirmouZerarNaSessao] = useState(false);
  const [horariosIniciais, setHorariosIniciais] = useState<HorariosConfigSnapshot>({
    hora_prazo_pagamento: "16:00",
    hora_fechamento_lista: "16:30",
    hora_sorteio: "16:30",
    hora_jogo: "",
    hora_fim_jogo: "",
  });
  const [modalAjusteHorarios, setModalAjusteHorarios] =
    useState<ModalAjusteHorariosState | null>(null);

  const { setVoltarOverride } = useGestaoVoltarOverride();
  const carregandoConfig = Boolean(grupoId) && grupoCarregadoId !== grupoId;
  const grupoAtualObj = grupos.find((g) => g.id === grupoId);
  const permsGrupo = resolverPermissoesGrupo(grupoAtualObj?.config?.permissoes);
  const podeVerCardPermissoes =
    Boolean(grupoAtualObj?.is_superadmin) ||
    Boolean(grupoAtualObj?.papel_adm) ||
    temPermissaoGestao(
      {
        isSuperadmin: Boolean(grupoAtualObj?.is_superadmin),
        papelAdm: Boolean(grupoAtualObj?.papel_adm),
        papelFiscal: Boolean(grupoAtualObj?.papel_fiscal),
        permissoes: permsGrupo,
      },
      "cfg.editar_jogador",
    );

  const secaoEfetiva: SecaoConfig | null =
    (secaoAtiva === "dados" || secaoAtiva === "financeiro") && !podeEditarDados
      ? null
      : secaoAtiva === "lista" &&
          !podeEditarLista &&
          !podeConfigurarConvidados &&
          !podeEditarPartida
        ? null
        : secaoAtiva === "bot" && !podeEditarBot
          ? null
          : secaoAtiva === "permissoes" && !podeVerCardPermissoes
            ? null
            : secaoAtiva;
  const dentroSubsecaoBot = secaoEfetiva === "bot" && subsecaoBot !== null;

  useEffect(() => {
    if (secaoEfetiva === null) {
      setVoltarOverride(null);
      return;
    }

    if (dentroSubsecaoBot) {
      setVoltarOverride({
        label: "Voltar para o Bot",
        onVoltar: () => {
          setErro(null);
          setMensagem(null);
          setSubsecaoBot(null);
        },
      });
    } else {
      setVoltarOverride({
        label: "Voltar para Configurações",
        onVoltar: () => {
          setErro(null);
          setMensagem(null);
          setSecaoAtiva(null);
        },
      });
    }

    return () => setVoltarOverride(null);
  }, [secaoEfetiva, dentroSubsecaoBot, setVoltarOverride]);

  useEffect(() => {
    if (!grupoId) return;
    const controller = new AbortController();

    fetch(`/api/grupos/${grupoId}/config`, { signal: controller.signal })
      .then(async (res) => {
        const data = await res.json();
        if (controller.signal.aborted) return;
        if (!res.ok) {
          setErro(data.erro || "Erro ao carregar dados do grupo.");
          return;
        }
        const g = data.grupo;
        setPartidaEmAndamento(Boolean(data.partidaEmAndamento));
        setForm({
          nome: g.nome ?? "",
          chave_pix: g.config?.chave_pix ?? "",
          formas_pagamento_aceitas:
            g.config?.formas_pagamento_aceitas ?? ["pix", "dinheiro", "cartao"],
          dia_jogo: g.config?.dia_jogo ?? null,
          hora_jogo: g.config?.hora_jogo ?? "",
          hora_fim_jogo: g.config?.hora_fim_jogo ?? "",
          dias_abertura_lista: g.config?.dias_abertura_lista ?? 3,
          hora_prazo_pagamento: g.config?.hora_prazo_pagamento ?? "16:00",
          hora_fechamento_lista:
            g.config?.hora_fechamento_lista ?? g.config?.hora_sorteio ?? "16:30",
          hora_sorteio: g.config?.hora_sorteio ?? "16:30",
          local_nome: g.config?.local_nome ?? "",
          local_url: g.config?.local_url ?? "",
          mensalidade_ativa: Boolean(g.config?.mensalidade_ativa),
          valor_mensalidade: g.config?.valor_mensalidade ?? null,
          dia_vencimento_mensalidade: g.config?.dia_vencimento_mensalidade ?? 10,
          mp_pix_ativo: Boolean(g.config?.mp_pix_ativo),
          mp_cartao_ativo: Boolean(g.config?.mp_cartao_ativo),
          mp_taxa_modo:
            g.config?.mp_taxa_modo === "repassar" ? "repassar" : "absorver",
          local_lat: g.config?.local_lat ?? null,
          local_lng: g.config?.local_lng ?? null,
          locais_salvos: g.config?.locais_salvos ?? [],
          tempo_partida_minutos: g.config?.tempo_partida_minutos ?? 10,
          limite_gols:
            g.config?.limite_gols === undefined ? 2 : g.config.limite_gols,
          retencao_logs_dias: g.config?.retencao_logs_dias ?? 30,
          regra_empate: g.config?.regra_empate ?? "sai_quem_estava_ganhando",
          ordem_inicio_partidas: g.config?.ordem_inicio_partidas ?? "sequencial",
          quantidade_times: g.config?.quantidade_times ?? 3,
          jogadores_linha_por_time: g.config?.jogadores_linha_por_time ?? 4,
          vagas_suplentes: g.config?.vagas_suplentes ?? 5,
        });
        setHorariosIniciais({
          hora_prazo_pagamento: g.config?.hora_prazo_pagamento ?? "16:00",
          hora_fechamento_lista:
            g.config?.hora_fechamento_lista ?? g.config?.hora_sorteio ?? "16:30",
          hora_sorteio: g.config?.hora_sorteio ?? "16:30",
          hora_jogo: g.config?.hora_jogo ?? "",
          hora_fim_jogo: g.config?.hora_fim_jogo ?? "",
        });
        setPodeEditar(Boolean(data.permissoes?.podeEditar));
        setPodeEditarDados(
          data.permissoes?.podeEditarDados ?? Boolean(data.permissoes?.podeEditar),
        );
        setPodeEditarLista(
          data.permissoes?.podeEditarLista ?? Boolean(data.permissoes?.podeEditar),
        );
        setPodeEditarPartida(
          data.permissoes?.podeEditarPartida ?? Boolean(data.permissoes?.podeEditar),
        );
        setPodeEditarBot(
          data.permissoes?.podeEditarBot ?? Boolean(data.permissoes?.podeEditar),
        );
        setEhSuperadmin(Boolean(data.permissoes?.isSuperadmin));
        setPodeConfigurarConvidados(
          Boolean(data.permissoes?.podeConfigurarConvidados),
        );
        setConvidadosAtivo(
          typeof g.config?.convidados_ativo === "boolean"
            ? g.config.convidados_ativo
            : true,
        );
        setConvidadosLimiteTotal(
          typeof g.config?.convidados_limite_total === "number" &&
            g.config.convidados_limite_total >= 1
            ? g.config.convidados_limite_total
            : 5,
        );
        setConvidadosLimite(
          typeof g.config?.convidados_limite_por_membro === "number"
            ? g.config.convidados_limite_por_membro
            : null,
        );
        setPromoverSuplenteAntesPrazo(
          Boolean(g.config?.promover_suplente_antes_prazo),
        );
        setCreditoCancelamentoAtivo(
          typeof g.config?.credito_cancelamento_ativo === "boolean"
            ? g.config.credito_cancelamento_ativo
            : true,
        );
        setMsgConvidados(null);
        setErroConvidados(null);
        setPlanoGrupo(g.config?.plano ?? "pro");
        setWhatsappServidorConfigurado(
          Boolean(data.whatsappBot?.servidorConfigurado),
        );
        setWhatsappBotAtivo(Boolean(g.config?.whatsapp_bot_ativo));
        setWhatsappComandosAtivos(
          g.config?.whatsapp_comandos_ativos !== false,
        );
        setWhatsappGrupoJid(g.config?.whatsapp_grupo_jid ?? "");
        setWhatsappMensagens({
          ...WHATSAPP_MENSAGENS_PADRAO,
          ...(g.config?.whatsapp_mensagens ?? {}),
        });
        setWhatsappVariantes(g.config?.whatsapp_mensagens_variantes ?? {});
        setWhatsappComandosVariantes(
          g.config?.whatsapp_comandos_variantes ?? {},
        );
        setWhatsappEventos({
          ...WHATSAPP_EVENTOS_PADRAO,
          ...(g.config?.whatsapp_eventos ?? {}),
        });
        setWhatsappLembreteConfig({
          ...LEMBRETE_VAGAS_CONFIG_PADRAO,
          ...(g.config?.whatsapp_lembrete_config ?? {}),
        });
        setGrupoCarregadoId(grupoId);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (!controller.signal.aborted) setErro("Erro de conexão.");
      });

    return () => {
      controller.abort();
    };
  }, [grupoId]);

  async function salvarConfigGrupo(
    confirmarZerarSorteio = false,
    acaoHorarioJogo?: "manter" | "nova_lista",
    overrideHorarios?: HorariosConfigSnapshot,
  ) {
    if (!grupoId || !podeEditar) return;

    const dadosParaSalvar: GrupoFormValores = overrideHorarios
      ? { ...form, ...overrideHorarios }
      : form;
    const aceitaPixAtual =
      Boolean(dadosParaSalvar.mp_pix_ativo) ||
      (dadosParaSalvar.formas_pagamento_aceitas ?? ["pix"]).includes("pix");

    const validacaoHorarios = validarRegrasHorariosGrupo({
      aceitaPix: aceitaPixAtual,
      horaPrazoPagamento: dadosParaSalvar.hora_prazo_pagamento,
      horaFechamentoLista: dadosParaSalvar.hora_fechamento_lista,
      horaSorteio: dadosParaSalvar.hora_sorteio,
      horaJogo: dadosParaSalvar.hora_jogo,
      horaFimJogo: dadosParaSalvar.hora_fim_jogo,
    });
    if (!validacaoHorarios.valido) {
      if (!overrideHorarios) {
        const referencia =
          secaoEfetiva === "dados" ||
          secaoEfetiva === "financeiro" ||
          secaoEfetiva === "lista"
            ? secaoEfetiva
            : "auto";
        const sugestao = sugerirAjusteHorariosGrupo({
          aceitaPix: aceitaPixAtual,
          horaPrazoPagamento: dadosParaSalvar.hora_prazo_pagamento,
          horaFechamentoLista: dadosParaSalvar.hora_fechamento_lista,
          horaSorteio: dadosParaSalvar.hora_sorteio,
          horaJogo: dadosParaSalvar.hora_jogo,
          horaJogoAnterior: horariosIniciais.hora_jogo,
          horaFimJogo: dadosParaSalvar.hora_fim_jogo,
          horaFimJogoAnterior: horariosIniciais.hora_fim_jogo,
          referencia,
        });
        if (
          sugestao.precisaAjuste &&
          !sugestao.impossivelMesmoDia &&
          sugestao.camposAlterados.length > 0
        ) {
          const fechAtual =
            dadosParaSalvar.hora_fechamento_lista ||
            dadosParaSalvar.hora_sorteio ||
            "16:30";
          const sortAtual = dadosParaSalvar.hora_sorteio || "16:30";
          setErro(null);
          setToastMsg(null);
          setModalAjusteHorarios({
            titulo: "Ajustar horários juntos?",
            descricao:
              referencia === "dados" && dadosParaSalvar.hora_jogo
                ? `O horário do jogo (${dadosParaSalvar.hora_jogo}) entrou em conflito com etapas já configuradas. Deseja ajustar esses horários simultaneamente para salvar?`
                : `${sugestao.mensagemOriginal ?? "Os horários configurados entraram em conflito."} Deseja ajustar esses horários simultaneamente para salvar?`,
            camposEditaveis: sugestao.camposAlterados.map((c) => ({
              campo: c.campo,
              label: c.label,
              anterior: c.anterior,
            })),
            valores: sugestao.valoresSugeridos,
            fechamentoVinculadoAoSorteio: fechAtual === sortAtual,
          });
          return;
        }
      }

      const msg =
        validacaoHorarios.erros[0]?.mensagem ??
        "Conflito nos horários configurados.";
      setErro(msg);
      setToastTipo("erro");
      setToastMsg(msg);
      return;
    }

    setErro(null);
    setMensagem(null);
    setAvisoListaAberta(null);
    setSalvando(true);

    try {
      const variantesSanitizadas: WhatsappMensagensVariantesConfig = {};
      for (const [chave, lista] of Object.entries(whatsappVariantes)) {
        if (!Array.isArray(lista)) continue;
        const limpas = lista.map((t) => t.trim()).filter((t) => t.length > 0);
        if (limpas.length > 0) {
          variantesSanitizadas[chave as EventoBotWhatsapp] = limpas;
        }
      }

      const comandosVariantesSanitizadas: WhatsappComandosVariantesConfig = {};
      for (const [chave, lista] of Object.entries(whatsappComandosVariantes)) {
        if (!Array.isArray(lista)) continue;
        const limpas = lista.map((t) => t.trim()).filter((t) => t.length > 0);
        if (limpas.length > 0) {
          comandosVariantesSanitizadas[chave as ComandoRodapeBot] = limpas;
        }
      }

      const res = await fetch(`/api/grupos/${grupoId}/config`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...dadosParaSalvar,
          confirmar_zerar_sorteio: confirmarZerarSorteio,
          ...(acaoHorarioJogo ? { acao_horario_jogo: acaoHorarioJogo } : {}),
          convidados_ativo: convidadosAtivo,
          convidados_limite_total: convidadosLimiteTotal ?? 5,
          convidados_limite_por_membro: convidadosLimite,
          promover_suplente_antes_prazo: promoverSuplenteAntesPrazo,
          credito_cancelamento_ativo: creditoCancelamentoAtivo,
          whatsapp_bot_ativo: whatsappBotAtivo,
          whatsapp_comandos_ativos: whatsappComandosAtivos,
          whatsapp_grupo_jid: whatsappGrupoJid,
          whatsapp_mensagens: whatsappMensagens,
          whatsapp_mensagens_variantes: variantesSanitizadas,
          whatsapp_comandos_variantes: comandosVariantesSanitizadas,
          whatsapp_eventos: whatsappEventos,
          whatsapp_lembrete_config: whatsappLembreteConfig,
        }),
      });
      const data = await res.json();
      if (res.status === 409 && data.codigo === "requer_confirmacao_zerar_sorteio") {
        setConfirmarZerarSorteioMsg(
          data.error ||
            "Este jogo já possui sorteios gerados. Alterar os times vai zerar os sorteios atuais.",
        );
        return;
      }
      if (res.status === 409 && data.codigo === "requer_confirmacao_horario_jogo") {
        setConfirmarHorarioJogoMsg(
          data.error ||
            "Existem jogadores cadastrados na lista atual. Deseja manter os jogadores no novo horário?",
        );
        return;
      }
      if (!res.ok) {
        const msgErro =
          data.error || data.erro || "Não foi possível salvar os dados do grupo.";
        setErro(msgErro);
        setToastTipo("erro");
        setToastMsg(msgErro);
        return;
      }
      setConfirmarZerarSorteioMsg(null);
      setConfirmarHorarioJogoMsg(null);
      setConfirmouZerarNaSessao(false);

      setWhatsappVariantes(
        data.grupo?.config?.whatsapp_mensagens_variantes ??
          variantesSanitizadas,
      );
      setWhatsappComandosVariantes(
        data.grupo?.config?.whatsapp_comandos_variantes ??
          comandosVariantesSanitizadas,
      );
      setGrupos((prev) =>
        prev.map((g) =>
          g.id === grupoId ? { ...g, nome: data.grupo.nome } : g,
        ),
      );
      const avisoLista =
        typeof data.avisoListaAberta === "string" && data.avisoListaAberta
          ? data.avisoListaAberta
          : null;
      const avisoPartida =
        typeof data.avisoPartidaEmAndamento === "string" &&
        data.avisoPartidaEmAndamento
          ? data.avisoPartidaEmAndamento
          : null;
      setPartidaEmAndamento(Boolean(data.partidaEmAndamento));
      setHorariosIniciais({
        hora_prazo_pagamento:
          data.grupo?.config?.hora_prazo_pagamento ??
          dadosParaSalvar.hora_prazo_pagamento ??
          "16:00",
        hora_fechamento_lista:
          data.grupo?.config?.hora_fechamento_lista ??
          data.grupo?.config?.hora_sorteio ??
          dadosParaSalvar.hora_fechamento_lista ??
          "16:30",
        hora_sorteio:
          data.grupo?.config?.hora_sorteio ??
          dadosParaSalvar.hora_sorteio ??
          "16:30",
        hora_jogo:
          data.grupo?.config?.hora_jogo ?? dadosParaSalvar.hora_jogo ?? "",
        hora_fim_jogo:
          data.grupo?.config?.hora_fim_jogo ??
          dadosParaSalvar.hora_fim_jogo ??
          "",
      });
      if (data.grupo?.config?.regra_empate) {
        setForm((prev) => ({
          ...prev,
          regra_empate: data.grupo.config.regra_empate,
        }));
      }
      setAvisoListaAberta(avisoPartida ?? avisoLista);
      setMensagem(avisoPartida ?? "Configurações salvas com sucesso!");
      setToastTipo("sucesso");
      setToastMsg(
        avisoPartida
          ? "Regras salvas! Valem a partir da próxima partida."
          : avisoLista
            ? "Salvo! Atenção: lista aberta mantém inscritos anteriores."
            : "Configurações salvas com sucesso!",
      );
      if ((avisoPartida || avisoLista) && typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch {
      setErro("Erro de conexão.");
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setSalvando(false);
    }
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    await salvarConfigGrupo();
  }

  async function salvarRegraConvidados() {
    if (!grupoId || !podeConfigurarConvidados) return;
    setSalvandoConvidados(true);
    setMsgConvidados(null);
    setErroConvidados(null);
    try {
      const res = await fetch(`/api/grupos/${grupoId}/config/convidados`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          convidados_ativo: convidadosAtivo,
          convidados_limite_total: convidadosLimiteTotal ?? 5,
          convidados_limite_por_membro: convidadosLimite,
          promover_suplente_antes_prazo: promoverSuplenteAntesPrazo,
          credito_cancelamento_ativo: creditoCancelamentoAtivo,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErroConvidados(
          data.erro || "Não foi possível salvar a regra de convidados.",
        );
        return;
      }
      setMsgConvidados("Regra de convidados atualizada!");
    } catch {
      setErroConvidados("Erro de conexão.");
    } finally {
      setSalvandoConvidados(false);
    }
  }

  async function salvarListaEConvidados(e: React.FormEvent) {
    e.preventDefault();
    if (podeEditarLista || podeEditarPartida) {
      await salvarConfigGrupo();
      return;
    }
    await salvarRegraConvidados();
  }

  const tituloPagina =
    dentroSubsecaoBot && subsecaoBot === "eventos"
      ? "Eventos do Bot"
      : dentroSubsecaoBot && subsecaoBot === "frases"
        ? "Frases do Bot"
        : secaoEfetiva === "bot"
          ? "Bot WhatsApp"
          : secaoEfetiva === "dados"
            ? "Dados do Grupo"
            : secaoEfetiva === "financeiro"
              ? "Dados Financeiros"
              : secaoEfetiva === "lista"
                ? "Listas, Regras e Convidados"
                : secaoEfetiva === "permissoes"
                  ? "Permissões e Acessos"
                  : "Configurações do Grupo";

  const subtituloPagina =
    dentroSubsecaoBot && subsecaoBot === "eventos"
      ? "Escolha quais avisos automáticos o bot envia no grupo."
      : dentroSubsecaoBot && subsecaoBot === "frases"
        ? "Personalize os textos enviados pelo bot de WhatsApp."
        : secaoEfetiva === "bot"
          ? "Conexão com o WhatsApp, eventos automáticos e frases."
          : secaoEfetiva === "dados"
            ? "Ajustes do grupo, horários, limpeza de logs e local."
            : secaoEfetiva === "financeiro"
              ? "Chave Pix, formas de pagamento aceitas e prazo."
              : secaoEfetiva === "lista"
                ? "Formação dos times, vagas, horários, regras da partida, suplentes e convidados."
                : secaoEfetiva === "permissoes"
                  ? "Defina o que cada perfil pode acessar, fazer ou visualizar."
                  : "Escolha a área que deseja configurar no seu grupo.";

  return (
    <div className="space-y-6">
      <Toast
        mensagem={toastMsg}
        tipo={toastTipo}
        onFechar={() => setToastMsg(null)}
      />
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
          {tituloPagina}
        </h1>
        <p className="mt-1 text-sm text-[#5a6270]">{subtituloPagina}</p>
      </div>

      {/* Seções de Configurações do Grupo no padrão de cards do Painel de Gestão */}
      {(() => {
        const cardsSecoes: Array<{
          id: SecaoConfig;
          label: string;
          descricao: string;
        }> = [
          ...(podeEditarDados
            ? [
                {
                  id: "dados" as const,
                  label: "Dados do Grupo",
                  descricao: "Ajustes do grupo, dia, horários, logs e local",
                },
                {
                  id: "financeiro" as const,
                  label: "Dados Financeiros",
                  descricao: "Chave Pix, formas de pagamento e prazo",
                },
              ]
            : []),
          ...(podeEditarLista || podeConfigurarConvidados || podeEditarPartida
            ? [
                {
                  id: "lista" as const,
                  label: "Listas, Regras e Convidados",
                  descricao: "Formação, horários, partida, suplentes e convidados",
                },
              ]
            : []),
          ...(podeEditarBot
            ? [
                {
                  id: "bot" as const,
                  label: "Bot WhatsApp",
                  descricao: "Conexão, eventos e frases",
                },
              ]
            : []),
          ...(podeVerCardPermissoes
            ? [
                {
                  id: "permissoes" as const,
                  label: "Permissões e Acessos",
                  descricao: "Regras de ADM, Fiscal e o que o Jogador vê",
                },
              ]
            : []),
        ];

        function renderIconeSecao(id: SecaoConfig) {
          switch (id) {
            case "dados":
              return (
                <SlidersHorizontal
                  size={ICON_SIZE.md}
                  strokeWidth={ICON_STROKE}
                  aria-hidden="true"
                />
              );
            case "financeiro":
              return (
                <Wallet
                  size={ICON_SIZE.md}
                  strokeWidth={ICON_STROKE}
                  aria-hidden="true"
                />
              );
            case "lista":
              return (
                <Users
                  size={ICON_SIZE.md}
                  strokeWidth={ICON_STROKE}
                  aria-hidden="true"
                />
              );
            case "bot":
              return (
                <MessageSquare
                  size={ICON_SIZE.md}
                  strokeWidth={ICON_STROKE}
                  aria-hidden="true"
                />
              );
            case "permissoes":
              return (
                <ShieldCheck
                  size={ICON_SIZE.md}
                  strokeWidth={ICON_STROKE}
                  aria-hidden="true"
                />
              );
          }
        }

        return (
          <>
            {avisoListaAberta && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-amber-950 shadow-sm dark:border-amber-500/80 dark:bg-[#2a1f07] dark:text-amber-100"
              >
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-200/80 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                  <AlertTriangle
                    size={ICON_SIZE.md}
                    strokeWidth={ICON_STROKE}
                    aria-hidden="true"
                  />
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-extrabold text-amber-950 dark:text-amber-200">
                    Regra alterada com lista aberta
                  </p>
                  <p className="text-xs leading-relaxed font-medium text-amber-900 dark:text-amber-100">
                    {avisoListaAberta}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAvisoListaAberta(null)}
                  aria-label="Fechar aviso"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-amber-800 transition hover:bg-amber-200/70 dark:text-amber-300 dark:hover:bg-amber-500/20"
                >
                  <X size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
                </button>
              </div>
            )}
            {mensagem && (
              <div className="rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-3.5 py-2.5 text-sm font-semibold text-[#0066e6]">
                {mensagem}
              </div>
            )}
            {erro && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
                {erro}
              </div>
            )}

            {carregandoGrupos || carregandoConfig ? (
              <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
                <AppLoader mensagem="Carregando configurações..." />
              </section>
            ) : !grupoId ? (
              <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
                <p className="text-sm text-[#5a6270]">
                  Nenhum grupo disponível.
                </p>
              </section>
            ) : secaoEfetiva === null ? (
              <div className="space-y-4">
                {(() => {
                  const setupGrupo = avaliarPendenciasSetupGrupo(
                    { ...form, whatsapp_bot_ativo: whatsappBotAtivo },
                    planoGrupo,
                  );
                  if (setupGrupo.completo) return null;
                  return (
                    <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-amber-950 dark:border-amber-500/80 dark:bg-[#2a1f07] dark:text-amber-100">
                      <p className="text-sm font-extrabold">
                        Primeiros passos do grupo (obrigatório para liberar a 1ª lista)
                      </p>
                      <p className="mt-0.5 text-xs">
                        Preencha os itens abaixo para que a lista semanal possa ser aberta:
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {setupGrupo.pendencias.map((p) => (
                          <button
                            key={p.chave}
                            type="button"
                            onClick={() => setSecaoAtiva(p.secao)}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-950 transition hover:bg-amber-100 dark:border-amber-500/40 dark:bg-[#1a1304] dark:text-amber-100"
                          >
                            <span>• {p.label}</span>
                            <span className="text-[#0066e6] dark:text-[#38c6ff]">
                              Configurar →
                            </span>
                          </button>
                        ))}
                      </div>
                      {setupGrupo.sugestoesPlano.length > 0 && (
                        <div className="mt-2.5 border-t border-amber-300/60 pt-2 text-[11px]">
                          <span className="font-bold">Recursos do seu plano: </span>
                          {setupGrupo.sugestoesPlano.map((s) => s.label).join(" · ")}
                        </div>
                      )}
                    </div>
                  );
                })()}

                <section className="grid grid-cols-2 gap-3 xl:grid-cols-3">
                  {cardsSecoes.map((card, idx) => {
                    const expandirUltimaLinhaMobile =
                      cardsSecoes.length % 2 === 1 &&
                      idx === cardsSecoes.length - 1;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => {
                          setErro(null);
                          setMensagem(null);
                          setMsgConvidados(null);
                          setErroConvidados(null);
                          setSubsecaoBot(null);
                          setAcordeaoSuplentesAberto(false);
                          setSecaoAtiva(card.id);
                        }}
                        className={`group relative flex flex-col justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 text-left transition hover:border-[#cbd5e1] active:scale-[0.98] ${
                          expandirUltimaLinhaMobile
                            ? "col-span-2 xl:col-span-1"
                            : ""
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e8f4ff] text-[#0066e6]">
                            {renderIconeSecao(card.id)}
                          </span>
                          <span className="text-xs font-bold text-[#475569] transition group-hover:translate-x-0.5 group-hover:text-[#0066e6]">
                            →
                          </span>
                        </div>

                        <div className="min-w-0">
                          <p className="text-sm leading-snug font-extrabold text-[#1a1a2e]">
                            {card.label}
                          </p>
                          <p className="mt-0.5 text-xs leading-snug text-[#5a6270]">
                            {card.descricao}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </section>
              </div>
            ) : (
              <>
                {secaoEfetiva === "dados" && podeEditarDados && (
                  <form onSubmit={salvar} className="space-y-4">
                    <GrupoDadosFields
                      valores={form}
                      onChange={setForm}
                      disabled={salvando}
                      idPrefixo="gestao-config-dados"
                      secao="dados"
                      suportaAjusteSimultaneo
                    />

                    <button
                      type="submit"
                      disabled={salvando}
                      className="min-h-11 w-full rounded-xl bg-[#0066e6] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
                    >
                      {salvando ? "Salvando..." : "Salvar dados do grupo"}
                    </button>
                  </form>
                )}

                {secaoEfetiva === "financeiro" && podeEditarDados && (
                  <form onSubmit={salvar} className="space-y-4">
                    <GrupoDadosFields
                      valores={form}
                      onChange={setForm}
                      disabled={salvando}
                      idPrefixo="gestao-config-financeiro"
                      secao="financeiro"
                      mpPixAtivo={Boolean(form.mp_pix_ativo)}
                      suportaAjusteSimultaneo
                      mercadoPagoSlot={
                        <MercadoPagoConfigCard
                          grupoId={grupoId}
                          disabled={salvando}
                          mpPixAtivo={Boolean(form.mp_pix_ativo)}
                          mpCartaoAtivo={Boolean(form.mp_cartao_ativo)}
                          mpTaxaModo={form.mp_taxa_modo ?? "absorver"}
                          onChangeMpPixAtivo={(v) =>
                            setForm((prev) => {
                              const atuais = prev.formas_pagamento_aceitas ?? [
                                "pix",
                                "dinheiro",
                                "cartao",
                              ];
                              const formas =
                                v && !atuais.includes("pix")
                                  ? (["pix", ...atuais] as typeof atuais)
                                  : atuais;
                              return {
                                ...prev,
                                mp_pix_ativo: v,
                                formas_pagamento_aceitas: formas,
                              };
                            })
                          }
                          onChangeMpCartaoAtivo={(v) =>
                            setForm((prev) => ({ ...prev, mp_cartao_ativo: v }))
                          }
                          onChangeMpTaxaModo={(m) =>
                            setForm((prev) => ({ ...prev, mp_taxa_modo: m }))
                          }
                          onFeedback={(fb) => {
                            if (fb.tipo === "ok") {
                              setMensagem(fb.texto);
                            } else {
                              setErro(fb.texto);
                            }
                          }}
                        />
                      }
                    />

                    <button
                      type="submit"
                      disabled={salvando}
                      className="min-h-11 w-full rounded-xl bg-[#0066e6] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
                    >
                      {salvando ? "Salvando..." : "Salvar dados financeiros"}
                    </button>
                  </form>
                )}

                {secaoEfetiva === "lista" && (
                  <form onSubmit={salvarListaEConvidados} className="space-y-2.5">
                      {!podeEditar && podeConfigurarConvidados && (
                        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
                          Como FISCAL, você pode ajustar as regras de suplentes e
                          convidados abaixo. Formação e vagas são configuradas
                          pelo ADM.
                        </p>
                      )}

                      <GrupoDadosFields
                        valores={form}
                        onChange={setForm}
                        disabled={salvando}
                        idPrefixo="gestao-config-lista"
                        secao="lista"
                        podeEditarLista={podeEditarLista}
                        podeEditarPartida={podeEditarPartida}
                        partidaEmAndamento={partidaEmAndamento}
                        suportaAjusteSimultaneo
                        suplentesSlot={
                          podeEditarLista || podeConfigurarConvidados
                            ? (() => {
                                const regrasTotal = podeEditar ? 3 : 2;
                                const regrasAtivas =
                                  (promoverSuplenteAntesPrazo ? 1 : 0) +
                                  (convidadosAtivo ? 1 : 0) +
                                  (podeEditar && creditoCancelamentoAtivo
                                    ? 1
                                    : 0);
                                return (
                                  <AcordeaoConfig
                                    titulo="Suplentes, convidados e crédito"
                                    badge={`${regrasAtivas}/${regrasTotal}`}
                                    aberto={acordeaoSuplentesAberto}
                                    onToggle={() =>
                                      setAcordeaoSuplentesAberto((prev) => !prev)
                                    }
                                  >
                                    <div className="divide-y divide-[#e2e8f0] rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3.5 py-1 text-xs">
                                      <label className="flex cursor-pointer items-center justify-between gap-3 py-2.5">
                                        <span className="font-semibold text-[#1a1a2e]">
                                          Promover suplentes antes das{" "}
                                          {form.hora_prazo_pagamento || "16:00"}
                                        </span>
                                        <input
                                          type="checkbox"
                                          checked={promoverSuplenteAntesPrazo}
                                          disabled={
                                            !podeConfigurarConvidados ||
                                            salvando ||
                                            salvandoConvidados
                                          }
                                          onChange={(e) =>
                                            setPromoverSuplenteAntesPrazo(
                                              e.target.checked,
                                            )
                                          }
                                          className="h-4 w-4 shrink-0 accent-[#0066e6]"
                                        />
                                      </label>

                                      <div className="flex items-center justify-between gap-2 py-2.5">
                                        <label
                                          htmlFor="config-permitir-convidados"
                                          className="cursor-pointer font-semibold text-[#1a1a2e]"
                                        >
                                          Permitir convidados
                                        </label>
                                        <div className="flex shrink-0 items-center gap-2.5">
                                          {convidadosAtivo && (
                                            <div className="flex items-center gap-1.5">
                                              <span className="text-[11px] font-medium text-[#5a6270]">
                                                Máx.
                                              </span>
                                              <input
                                                id="config-limite-convidados-total"
                                                type="number"
                                                inputMode="numeric"
                                                aria-label="Limite de convidados no jogo"
                                                min={1}
                                                max={30}
                                                value={
                                                  convidadosLimiteTotal === null
                                                    ? ""
                                                    : String(convidadosLimiteTotal)
                                                }
                                                disabled={
                                                  !podeConfigurarConvidados ||
                                                  salvando ||
                                                  salvandoConvidados
                                                }
                                                onChange={(e) => {
                                                  const raw = e.target.value;
                                                  if (raw.trim() === "") {
                                                    setConvidadosLimiteTotal(null);
                                                    return;
                                                  }
                                                  const parsed = Number(raw);
                                                  if (Number.isFinite(parsed)) {
                                                    setConvidadosLimiteTotal(
                                                      Math.max(
                                                        1,
                                                        Math.min(
                                                          30,
                                                          Math.trunc(parsed),
                                                        ),
                                                      ),
                                                    );
                                                  }
                                                }}
                                                onBlur={() => {
                                                  if (
                                                    convidadosLimiteTotal === null
                                                  ) {
                                                    setConvidadosLimiteTotal(5);
                                                  }
                                                }}
                                                className="h-9 w-14 rounded-lg border border-[#cbd5e1] bg-white px-2 py-1 text-center text-xs font-bold text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                                              />
                                            </div>
                                          )}
                                          <input
                                            id="config-permitir-convidados"
                                            type="checkbox"
                                            checked={convidadosAtivo}
                                            disabled={
                                              !podeConfigurarConvidados ||
                                              salvando ||
                                              salvandoConvidados
                                            }
                                            onChange={(e) =>
                                              setConvidadosAtivo(e.target.checked)
                                            }
                                            className="h-4 w-4 shrink-0 cursor-pointer accent-[#0066e6]"
                                          />
                                        </div>
                                      </div>

                                      {convidadosAtivo && (
                                        <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                                          <label
                                            htmlFor="config-limite-convidados"
                                            className="font-semibold text-[#1a1a2e]"
                                          >
                                            Limite por membro
                                          </label>
                                          <select
                                            id="config-limite-convidados"
                                            value={
                                              convidadosLimite === null
                                                ? ""
                                                : String(convidadosLimite)
                                            }
                                            disabled={
                                              !podeConfigurarConvidados ||
                                              salvando ||
                                              salvandoConvidados
                                            }
                                            onChange={(e) =>
                                              setConvidadosLimite(
                                                e.target.value === ""
                                                  ? null
                                                  : Number(e.target.value),
                                              )
                                            }
                                            className="rounded-lg border border-[#cbd5e1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                                          >
                                            <option value="">Sem limite</option>
                                            <option value="1">1 por membro</option>
                                            <option value="2">2 por membro</option>
                                            <option value="3">3 por membro</option>
                                            <option value="4">4 por membro</option>
                                            <option value="5">5 por membro</option>
                                          </select>
                                        </div>
                                      )}
                                    </div>

                                    {podeEditar && (
                                      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3.5">
                                        <div>
                                          <p className="text-sm font-semibold text-[#1a1a2e]">
                                            Gerar crédito automático ao cancelar partida
                                          </p>
                                          <p className="text-xs text-[#5a6270]">
                                            {creditoCancelamentoAtivo
                                              ? "Ao cancelar por qualquer imprevisto (chuva, falta de jogadores, falta de energia, feriado), membros com Pix pago recebem crédito para abater na próxima partida."
                                              : "Desativado: cancelamentos exigirão estorno normal sem gerar crédito."}
                                          </p>
                                        </div>
                                        <input
                                          type="checkbox"
                                          checked={creditoCancelamentoAtivo}
                                          disabled={salvando}
                                          onChange={(e) =>
                                            setCreditoCancelamentoAtivo(
                                              e.target.checked,
                                            )
                                          }
                                          className="h-5 w-5 accent-[#0066e6]"
                                        />
                                      </label>
                                    )}
                                  </AcordeaoConfig>
                                );
                              })()
                            : null
                        }
                      />

                      {msgConvidados && (
                        <div className="rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-3.5 py-2 text-xs font-semibold text-[#0066e6]">
                          {msgConvidados}
                        </div>
                      )}
                      {erroConvidados && (
                        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700">
                          {erroConvidados}
                        </div>
                      )}

                      {(podeEditar || podeConfigurarConvidados) && (
                        <div className="pt-1.5">
                          <button
                            type="submit"
                            disabled={salvando || salvandoConvidados}
                            className="min-h-11 w-full rounded-xl bg-[#0066e6] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
                          >
                            {salvando || salvandoConvidados
                              ? "Salvando..."
                              : "Salvar listas, regras e convidados"}
                          </button>
                        </div>
                      )}
                    </form>
                )}

                {secaoEfetiva === "bot" && podeEditarBot && (
                  <WhatsappBotConfigCard
                    grupoId={grupoId}
                    plano={planoGrupo}
                    isSuperadmin={ehSuperadmin}
                    subsecao={subsecaoBot}
                    onSubsecaoChange={(prox) => {
                      setErro(null);
                      setMensagem(null);
                      setSubsecaoBot(prox);
                    }}
                    servidorConfigurado={whatsappServidorConfigurado}
                    botAtivo={whatsappBotAtivo}
                    onBotAtivoChange={setWhatsappBotAtivo}
                    comandosAtivos={whatsappComandosAtivos}
                    onComandosAtivosChange={setWhatsappComandosAtivos}
                    grupoJid={whatsappGrupoJid}
                    onGrupoJidChange={setWhatsappGrupoJid}
                    eventos={whatsappEventos}
                    onEventosChange={setWhatsappEventos}
                    lembreteConfig={whatsappLembreteConfig}
                    onLembreteConfigChange={setWhatsappLembreteConfig}
                    variantes={whatsappVariantes}
                    onVariantesChange={setWhatsappVariantes}
                    comandosVariantes={whatsappComandosVariantes}
                    onComandosVariantesChange={setWhatsappComandosVariantes}
                    salvando={salvando}
                    onSalvarBot={salvarConfigGrupo}
                  />
                )}
                {secaoEfetiva === "permissoes" && podeVerCardPermissoes && (
                  <PermissoesGrupoCard
                    grupoId={grupoId}
                    onSucesso={(msg) => setMensagem(msg)}
                    onErro={(msg) => setErro(msg)}
                  />
                )}
              </>
            )}
          </>
        );
      })()}
      <ConfirmDialog
        aberto={confirmarZerarSorteioMsg !== null}
        titulo="Zerar sorteios do jogo atual?"
        descricao={confirmarZerarSorteioMsg ?? ""}
        labelConfirmar="Sim, zerar sorteios e salvar"
        variante="destrutivo"
        processando={salvando}
        onCancelar={() => setConfirmarZerarSorteioMsg(null)}
        onConfirmar={() => {
          setConfirmouZerarNaSessao(true);
          void salvarConfigGrupo(true);
        }}
      />
      {confirmarHorarioJogoMsg !== null && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-confirmar-horario-jogo"
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-xl dark:border-[#1e3a6e] dark:bg-[#0a1938]">
            <div>
              <h3
                id="titulo-confirmar-horario-jogo"
                className="text-base font-extrabold text-[#1a1a2e] dark:text-white"
              >
                Manter jogadores cadastrados?
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5a6270] dark:text-[#c5d5e9]">
                {confirmarHorarioJogoMsg}
              </p>
            </div>
            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={salvando}
                onClick={() => setConfirmarHorarioJogoMsg(null)}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#cbd5e1] bg-white px-3.5 py-2 text-xs font-bold text-[#475569] hover:bg-[#f8fafc] disabled:opacity-55 dark:border-white/15 dark:bg-white/10 dark:text-[#dbeafe]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={salvando}
                onClick={() =>
                  void salvarConfigGrupo(confirmouZerarNaSessao, "nova_lista")
                }
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#cbd5e1] bg-white px-3.5 py-2 text-xs font-bold text-[#1a1a2e] hover:bg-[#f8fafc] disabled:opacity-55 dark:border-white/15 dark:bg-white/10 dark:text-white"
              >
                Não, iniciar nova lista
              </button>
              <button
                type="button"
                disabled={salvando}
                onClick={() =>
                  void salvarConfigGrupo(confirmouZerarNaSessao, "manter")
                }
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#0052bd] disabled:opacity-55"
              >
                {salvando ? "Salvando..." : "Sim, manter jogadores"}
              </button>
            </div>
          </div>
        </div>
      )}
      {(() => {
        if (!modalAjusteHorarios) return null;
        const aceitaPixModal =
          Boolean(form.mp_pix_ativo) ||
          (form.formas_pagamento_aceitas ?? ["pix"]).includes("pix");
        const validacaoModal = validarRegrasHorariosGrupo({
          aceitaPix: aceitaPixModal,
          horaPrazoPagamento: modalAjusteHorarios.valores.hora_prazo_pagamento,
          horaFechamentoLista: modalAjusteHorarios.valores.hora_fechamento_lista,
          horaSorteio: modalAjusteHorarios.valores.hora_sorteio,
          horaJogo: modalAjusteHorarios.valores.hora_jogo || null,
          horaFimJogo: modalAjusteHorarios.valores.hora_fim_jogo || null,
        });

        function atualizarCampoModal(campo: CampoHorarioGrupo, valor: string) {
          setModalAjusteHorarios((prev) => {
            if (!prev) return null;
            const proximos = { ...prev.valores, [campo]: valor };
            let vinculado = prev.fechamentoVinculadoAoSorteio;
            if (campo === "hora_fechamento_lista") {
              vinculado = valor === proximos.hora_sorteio;
            } else if (
              campo === "hora_sorteio" &&
              valor &&
              (vinculado || proximos.hora_fechamento_lista > valor)
            ) {
              proximos.hora_fechamento_lista = valor;
            }
            return {
              ...prev,
              valores: proximos,
              fechamentoVinculadoAoSorteio: vinculado,
            };
          });
        }

        return (
          <ConfirmDialog
            aberto
            titulo={modalAjusteHorarios.titulo}
            descricao={modalAjusteHorarios.descricao}
            labelConfirmar="Sim, ajustar e salvar"
            variante="primario"
            processando={salvando}
            desabilitarConfirmar={!validacaoModal.valido}
            onCancelar={() => setModalAjusteHorarios(null)}
            onConfirmar={() => {
              const horariosConfirmados = modalAjusteHorarios.valores;
              setModalAjusteHorarios(null);
              setForm((prev) => ({
                ...prev,
                ...horariosConfirmados,
              }));
              void salvarConfigGrupo(false, undefined, horariosConfirmados);
            }}
          >
            <div className="space-y-2.5">
              {modalAjusteHorarios.camposEditaveis.map((item) => (
                <div
                  key={item.campo}
                  className="flex flex-col gap-1.5 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3 dark:border-[#1e3a6e] dark:bg-[#08183a]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`modal-ajuste-${item.campo}`}
                      className="text-xs font-bold text-[#1a1a2e] dark:text-[#f1f5f9]"
                    >
                      {item.label}
                    </label>
                    <span className="rounded-md bg-[#e2e8f0] px-2 py-0.5 text-[11px] font-semibold text-[#475569] dark:bg-[#163061] dark:text-[#cbd5e1]">
                      Antes: {item.anterior || "Padrão (+2h)"}
                    </span>
                  </div>
                  <input
                    id={`modal-ajuste-${item.campo}`}
                    type="time"
                    disabled={salvando}
                    value={modalAjusteHorarios.valores[item.campo]}
                    onChange={(e) =>
                      atualizarCampoModal(item.campo, e.target.value)
                    }
                    className="h-11 w-full appearance-none rounded-xl border border-[#cbd5e1] bg-white px-3.5 text-sm font-semibold text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:ring-2 focus:ring-[#0066e6]/20 dark:border-[#274884] dark:bg-[#0d1e3d] dark:text-white"
                  />
                  {item.campo === "hora_fim_jogo" &&
                    modalAjusteHorarios.valores.hora_fim_jogo === "" && (
                      <p className="text-[11px] text-[#475569] dark:text-[#94a3b8]">
                        Sem horário fixo: usa automaticamente +2h após o início.
                      </p>
                    )}
                </div>
              ))}

              <div className="rounded-xl border border-[#e2e8f0] bg-[#f1f5f9]/70 px-3 py-2 text-xs text-[#475569] dark:border-[#1e3a6e] dark:bg-[#081633] dark:text-[#cbd5e1]">
                <span className="font-semibold text-[#1a1a2e] dark:text-white">
                  Nova ordem:
                </span>{" "}
                {aceitaPixModal && (
                  <>
                    Pix <strong>{modalAjusteHorarios.valores.hora_prazo_pagamento}</strong>
                    {" → "}
                  </>
                )}
                Lista <strong>{modalAjusteHorarios.valores.hora_fechamento_lista}</strong>
                {" → "}Sorteio <strong>{modalAjusteHorarios.valores.hora_sorteio}</strong>
                {modalAjusteHorarios.valores.hora_jogo && (
                  <>
                    {" → "}Jogo <strong>{modalAjusteHorarios.valores.hora_jogo}</strong>
                  </>
                )}
              </div>

              {!validacaoModal.valido && (
                <p className="text-xs font-semibold text-red-600 dark:text-red-300">
                  {validacaoModal.erros[0]?.mensagem}
                </p>
              )}
            </div>
          </ConfirmDialog>
        );
      })()}
    </div>
  );
}
