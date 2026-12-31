"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, CalendarClock, ChevronRight, ShieldCheck, Sparkles, Trash2 } from "lucide-react";
import { AppLoader } from "@/src/components/AppLoader";
import { AutoGrowTextarea } from "@/src/components/AutoGrowTextarea";
import { Toast } from "@/src/components/Toast";
import { useDialogA11y } from "@/src/components/useDialogA11y";
import { WhatsappIcon } from "@/src/components/WhatsappIcon";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import {
  converterDataHoraFusoParaIso,
  montarPublicacoesNovidadeSelecionada,
  sugerirTextoPushNovidade,
  type CategoriaSugestaoNovidade,
  type SugestaoNovidadeItem,
} from "@/src/domain/novidades-sugestoes";
import { formatarDataHoraFuso, obterPartesNoFuso, somarDiasCivis } from "@/src/domain/tempo";

function sugerirDataHoraPadraoSp(): { data: string; hora: string } {
  const partes = obterPartesNoFuso(new Date(), "America/Sao_Paulo");
  let ano = partes.ano;
  let mes = partes.mes;
  let dia = partes.dia;
  let hora = partes.hora + 1;
  if (hora >= 24) {
    hora = 0;
    const prox = somarDiasCivis(ano, mes, dia, 1);
    ano = prox.ano;
    mes = prox.mes;
    dia = prox.dia;
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    data: `${ano}-${pad(mes)}-${pad(dia)}`,
    hora: `${pad(hora)}:00`,
  };
}

function validarAgendamentoFuturo(data: string, hora: string): string | null {
  const iso = converterDataHoraFusoParaIso(data, hora);
  if (!iso || new Date(iso).getTime() <= Date.now() + 15_000) {
    return null;
  }
  return iso;
}

interface RascunhoFormItem {
  id: string;
  titulo: string;
  mensagem: string;
  categoria: CategoriaSugestaoNovidade;
}

function criarRascunhoVazio(): RascunhoFormItem {
  return {
    id: `rascunho-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    titulo: "",
    mensagem: "",
    categoria: "uso",
  };
}

interface ComunicadoItem {
  id: string;
  titulo: string;
  mensagem: string;
  versao: string | null;
  ativo: boolean;
  agendado_para?: string | null;
  push_pendente?: boolean;
  criado_em: string;
  lidos: number;
  whatsappUrl: string;
}

export default function SuperadminNovidadesPage() {
  const [comunicados, setComunicados] = useState<ComunicadoItem[]>([]);
  const [versao, setVersao] = useState("");
  const [rascunhos, setRascunhos] = useState<RascunhoFormItem[]>([
    criarRascunhoVazio(),
  ]);
  const [notificarPush, setNotificarPush] = useState(true);
  const [editarPushAberto, setEditarPushAberto] = useState(false);
  const [pushTitulo, setPushTitulo] = useState("");
  const [pushMensagem, setPushMensagem] = useState("");
  const [pushEditadoManual, setPushEditadoManual] = useState(false);
  const [agendarPublicacao, setAgendarPublicacao] = useState(false);
  const [dataAgendada, setDataAgendada] = useState("");
  const [horaAgendada, setHoraAgendada] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [publicando, setPublicando] = useState(false);
  const [acaoId, setAcaoId] = useState<string | null>(null);

  const [analisandoIa, setAnalisandoIa] = useState(false);
  const [sugestoes, setSugestoes] = useState<SugestaoNovidadeItem[]>([]);
  const [abaSugestoes, setAbaSugestoes] =
    useState<CategoriaSugestaoNovidade>("uso");
  const [selecionadas, setSelecionadas] = useState<Set<string>>(new Set());
  const [semNovidadesNovas, setSemNovidadesNovas] = useState(false);
  const [ocultadasPorJaPublicadas, setOcultadasPorJaPublicadas] = useState(0);
  const [modalMaisAberto, setModalMaisAberto] = useState(false);
  const modalMaisRef = useRef<HTMLDivElement>(null);
  const fecharModalMaisRef = useRef<HTMLButtonElement>(null);
  const [itemParaReativar, setItemParaReativar] =
    useState<ComunicadoItem | null>(null);
  const [agendarReativacao, setAgendarReativacao] = useState(false);
  const [dataReativar, setDataReativar] = useState("");
  const [horaReativar, setHoraReativar] = useState("");
  const modalReativarRef = useRef<HTMLDivElement>(null);
  const btnReativarNotificarRef = useRef<HTMLButtonElement>(null);
  const [fonteSugestoes, setFonteSugestoes] = useState<"ia" | "local" | null>(
    null,
  );
  const [provedorSugestoes, setProvedorSugestoes] = useState<
    "groq" | "openrouter" | "gemini" | "local" | null
  >(null);
  const [contadorRotacao, setContadorRotacao] = useState(0);

  useDialogA11y({
    aberto: modalMaisAberto,
    onFechar: () => setModalMaisAberto(false),
    containerRef: modalMaisRef,
    initialFocusRef: fecharModalMaisRef,
  });

  useDialogA11y({
    aberto: Boolean(itemParaReativar),
    onFechar: () => setItemParaReativar(null),
    containerRef: modalReativarRef,
    initialFocusRef: btnReativarNotificarRef,
    bloquearFechar: Boolean(acaoId),
  });

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTipo, setToastTipo] = useState<"sucesso" | "erro">("sucesso");
  const fecharToast = useCallback(() => setToastMsg(null), []);

  async function carregar() {
    try {
      const res = await fetch("/api/superadmin/comunicados");
      const data = await res.json();
      if (res.ok) {
        setComunicados(data.comunicados ?? []);
      }
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    let ativo = true;
    fetch("/api/superadmin/comunicados")
      .then((r) => r.json())
      .then((data) => {
        if (!ativo) return;
        setComunicados(data.comunicados ?? []);
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, []);

  function atualizarSugestaoPushAutomatica(listaRascunhos: RascunhoFormItem[]) {
    if (pushEditadoManual) return;
    const sugestao = sugerirTextoPushNovidade(listaRascunhos);
    setPushTitulo(sugestao.titulo);
    setPushMensagem(sugestao.mensagem);
  }

  function aplicarRascunhosDeSelecao(
    lista: SugestaoNovidadeItem[],
    ids: Set<string>,
  ) {
    const escolhidos = lista.filter((s) => ids.has(s.id));
    const publicacoes = montarPublicacoesNovidadeSelecionada(escolhidos);
    if (publicacoes.length === 0) {
      const vazios = [criarRascunhoVazio()];
      setRascunhos(vazios);
      setPushEditadoManual(false);
      setPushTitulo("");
      setPushMensagem("");
      return;
    }
    const novos = publicacoes.map((p, idx) => ({
      id: `pub-${idx}-${p.categoria}`,
      titulo: p.titulo,
      mensagem: p.mensagem,
      categoria: p.categoria,
    }));
    setRascunhos(novos);
    setPushEditadoManual(false);
    const sugestao = sugerirTextoPushNovidade(novos);
    setPushTitulo(sugestao.titulo);
    setPushMensagem(sugestao.mensagem);
  }

  async function publicar(e: React.FormEvent) {
    e.preventDefault();
    if (rascunhos.length === 0) return;

    let agendadoParaIso: string | undefined;
    if (agendarPublicacao) {
      const iso = validarAgendamentoFuturo(dataAgendada, horaAgendada);
      if (!iso) {
        setToastTipo("erro");
        setToastMsg(
          "Escolha uma data e hora futura válida para o agendamento.",
        );
        return;
      }
      agendadoParaIso = iso;
    }

    setPublicando(true);
    let publicados = 0;
    try {
      for (let i = 0; i < rascunhos.length; i++) {
        const item = rascunhos[i];
        const ehUltimo = i === rascunhos.length - 1;
        const res = await fetch("/api/superadmin/comunicados", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            titulo: item.titulo,
            versao: versao || undefined,
            mensagem: item.mensagem,
            agendadoPara: agendadoParaIso,
            enviarPush: notificarPush && ehUltimo,
            ...(notificarPush && ehUltimo
              ? {
                  pushTitulo: pushTitulo.trim() || undefined,
                  pushMensagem: pushMensagem.trim() || undefined,
                }
              : {}),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setRascunhos(rascunhos.slice(i));
          setToastTipo("erro");
          setToastMsg(
            data.erro ||
              (publicados > 0
                ? `${publicados} publicada(s), mas falhou ao publicar "${item.titulo}".`
                : "Não foi possível publicar a novidade."),
          );
          if (publicados > 0) await carregar();
          return;
        }
        publicados += 1;
      }

      setVersao("");
      setSelecionadas(new Set());
      setRascunhos([criarRascunhoVazio()]);
      setPushTitulo("");
      setPushMensagem("");
      setPushEditadoManual(false);
      setEditarPushAberto(false);
      setAgendarPublicacao(false);
      setDataAgendada("");
      setHoraAgendada("");
      setToastTipo("sucesso");
      setToastMsg(
        agendadoParaIso
          ? publicados > 1
            ? `${publicados} novidades agendadas para ${formatarDataHoraFuso(agendadoParaIso)}!`
            : `Novidade agendada para ${formatarDataHoraFuso(agendadoParaIso)}!`
          : publicados > 1
            ? `${publicados} novidades publicadas! Aparecerão agrupadas para cada usuário.`
            : "Novidade publicada! Aparecerá 1x para cada usuário.",
      );
      await carregar();
    } catch {
      if (publicados > 0) {
        setRascunhos(rascunhos.slice(publicados));
        await carregar();
      }
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setPublicando(false);
    }
  }

  async function executarAlternarAtivo(
    item: ComunicadoItem,
    notificarNovamente = false,
    agendar = false,
  ) {
    let agendadoParaIso: string | undefined;
    if (!item.ativo && agendar) {
      const iso = validarAgendamentoFuturo(dataReativar, horaReativar);
      if (!iso) {
        setToastTipo("erro");
        setToastMsg(
          "Escolha uma data e hora futura válida para agendar a reabertura.",
        );
        return;
      }
      agendadoParaIso = iso;
    }

    setAcaoId(item.id);
    try {
      const res = await fetch(`/api/superadmin/comunicados/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ativo: !item.ativo,
          ...(item.ativo
            ? {}
            : {
                notificarNovamente,
                agendadoPara: agendadoParaIso ?? null,
              }),
        }),
      });
      if (res.ok) {
        setItemParaReativar(null);
        setAgendarReativacao(false);
        setToastTipo("sucesso");
        setToastMsg(
          item.ativo
            ? item.agendado_para
              ? "Agendamento cancelado."
              : "Comunicado encerrado."
            : agendadoParaIso
              ? `Reabertura agendada para ${formatarDataHoraFuso(agendadoParaIso)}!`
              : notificarNovamente
                ? "Comunicado reativado e notificado para todos!"
                : "Comunicado reativado no Mural.",
        );
        await carregar();
      } else {
        setToastTipo("erro");
        setToastMsg("Não foi possível atualizar o comunicado.");
      }
    } finally {
      setAcaoId(null);
    }
  }

  function alternarAtivo(item: ComunicadoItem) {
    if (item.ativo) {
      void executarAlternarAtivo(item, false);
      return;
    }
    const padrao = sugerirDataHoraPadraoSp();
    setAgendarReativacao(false);
    setDataReativar(padrao.data);
    setHoraReativar(padrao.hora);
    setItemParaReativar(item);
  }

  async function analisarComIa(incluirAnteriores = false) {
    setAnalisandoIa(true);
    setModalMaisAberto(false);
    const rotacaoAtual = contadorRotacao;
    setContadorRotacao((v) => v + 1);
    try {
      const url = incluirAnteriores
        ? `/api/superadmin/comunicados/sugestoes?rotacao=${rotacaoAtual}&incluirAnteriores=1`
        : `/api/superadmin/comunicados/sugestoes?rotacao=${rotacaoAtual}`;
      const res = await fetch(url);
      const data = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(data.erro || "Não foi possível analisar as novidades.");
        return;
      }

      const lista: SugestaoNovidadeItem[] = Array.isArray(data.sugestoes)
        ? data.sugestoes
        : [];
      setSugestoes(lista);
      setSemNovidadesNovas(Boolean(data.semNovidadesNovas));
      setOcultadasPorJaPublicadas(Number(data.ocultadasPorJaPublicadas ?? 0));
      setFonteSugestoes(data.fonte ?? "local");
      setProvedorSugestoes(data.provedor ?? (data.fonte === "ia" ? "gemini" : "local"));

      const padrao = new Set(
        lista
          .filter((s) => s.categoria !== "sistema" && s.selecionadoPadrao)
          .map((s) => s.id),
      );
      setSelecionadas(padrao);

      const temUso = lista.some((s) => s.categoria !== "sistema");
      setAbaSugestoes(temUso ? "uso" : "sistema");

      if (data.versaoSugerida && !versao.trim()) {
        setVersao(data.versaoSugerida);
      }

      aplicarRascunhosDeSelecao(lista, padrao);

      if (lista.length === 0 && !data.semNovidadesNovas) {
        setToastTipo("erro");
        setToastMsg("Nenhuma entrega recente encontrada para sugerir.");
      }
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão ao buscar sugestões.");
    } finally {
      setAnalisandoIa(false);
    }
  }

  function atualizarSelecao(novasIds: Set<string>) {
    setSelecionadas(novasIds);
    aplicarRascunhosDeSelecao(sugestoes, novasIds);
  }

  function alternarItemSugestao(id: string) {
    const proximo = new Set(selecionadas);
    if (proximo.has(id)) proximo.delete(id);
    else proximo.add(id);
    atualizarSelecao(proximo);
  }

  function atualizarCampoRascunho(
    id: string,
    campo: "titulo" | "mensagem",
    valor: string,
  ) {
    setRascunhos((atual) => {
      const proximo = atual.map((r) =>
        r.id === id ? { ...r, [campo]: valor } : r,
      );
      atualizarSugestaoPushAutomatica(proximo);
      return proximo;
    });
  }

  function removerRascunho(id: string) {
    setRascunhos((atual) => {
      if (atual.length <= 1) return atual;
      const proximo = atual.filter((r) => r.id !== id);
      atualizarSugestaoPushAutomatica(proximo);
      return proximo;
    });
  }

  function alternarNotificarPush(ativo: boolean) {
    setNotificarPush(ativo);
    if (ativo && !pushTitulo.trim() && !pushMensagem.trim()) {
      const sugestao = sugerirTextoPushNovidade(rascunhos);
      setPushTitulo(sugestao.titulo);
      setPushMensagem(sugestao.mensagem);
      setPushEditadoManual(false);
    }
  }

  const LIMITE_VISIVEL_LISTA = 4;
  const sugestoesUso = sugestoes.filter((s) => s.categoria !== "sistema");
  const sugestoesSistema = sugestoes.filter((s) => s.categoria === "sistema");
  const sugestoesAbaAtiva =
    abaSugestoes === "uso" ? sugestoesUso : sugestoesSistema;
  const sugestoesVisiveis = sugestoesAbaAtiva.slice(0, LIMITE_VISIVEL_LISTA);
  const sugestoesRestantes = sugestoesAbaAtiva.slice(LIMITE_VISIVEL_LISTA);
  const selecionadasUsoCount = sugestoesUso.filter((s) =>
    selecionadas.has(s.id),
  ).length;
  const selecionadasSistemaCount = sugestoesSistema.filter((s) =>
    selecionadas.has(s.id),
  ).length;

  function renderizarItemSugestao(item: SugestaoNovidadeItem) {
    const marcado = selecionadas.has(item.id);
    const ehSistema = item.categoria === "sistema";
    return (
      <li key={item.id}>
        <label
          className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
            marcado
              ? "border-[#0066e6] bg-white shadow-xs dark:border-[#3b82f6] dark:bg-[#081636]"
              : "border-[#e2e8f0] bg-white/80 hover:bg-white dark:border-[#1e3a6e] dark:bg-[#071633]/90 dark:hover:bg-[#0b1f47]"
          }`}
        >
          <input
            type="checkbox"
            checked={marcado}
            onChange={() => alternarItemSugestao(item.id)}
            className="mt-1 h-4 w-4 accent-[#0066e6]"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm font-semibold text-[#021849] dark:text-[#f0f4f9]">
              {item.tituloUsuario}
            </p>
            <p className="text-xs leading-relaxed text-[#475569] dark:text-[#9fb3d1]">
              {item.descricaoUsuario}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="rounded-full bg-[#e8f4ff] px-2 py-0.5 text-xs font-semibold text-[#0066e6] dark:bg-[#0066e6]/25 dark:text-[#7cc4ff]">
                {ehSistema ? item.areaSistema || "Segurança" : item.caminhoMenu}
              </span>
              <span className="rounded-full bg-[#f1f5f9] px-2 py-0.5 text-xs font-semibold uppercase text-[#475569] dark:bg-[#132952] dark:text-[#c5d5e9]">
                {ehSistema
                  ? "Sistema"
                  : item.publicoAlvo === "gestao"
                    ? "ADM / Fiscal"
                    : "Jogadores"}
              </span>
            </div>
          </div>
        </label>
      </li>
    );
  }

  return (
    <div className="space-y-6">
      <Toast mensagem={toastMsg} tipo={toastTipo} onFechar={fecharToast} />

      <div>
        <h1 className="text-2xl font-bold text-[#021849]">
          Avisos de novidades no app
        </h1>
        <p className="mt-1 text-sm text-[#5a6270]">
          Use somente para mudanças grandes e visíveis. Cada usuário vê o aviso
          uma única vez ao abrir o app, com botão para atualizar na hora.
        </p>
      </div>

      <section className="rounded-2xl border border-[#bfdbfe] bg-[#f8fbff] p-5 shadow-sm dark:border-[#1e3a6e] dark:bg-[#0d2147]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-1.5 text-base font-semibold text-[#021849]">
              <Sparkles
                size={ICON_SIZE.sm}
                strokeWidth={ICON_STROKE}
                className="text-[#0066e6]"
                aria-hidden="true"
              />
              Sugerir novidades reais com IA
            </h2>
            <p className="mt-0.5 text-xs text-[#5a6270]">
              Alterna automaticamente entre Groq, OpenRouter e Gemini para gerar
              avisos curtos, diretos e em linguagem simples com o caminho do menu.
            </p>
          </div>
          <button
            type="button"
            disabled={analisandoIa}
            onClick={() => void analisarComIa(false)}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0052bd] disabled:opacity-60"
          >
            <Sparkles size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
            {analisandoIa ? "Analisando..." : "Analisar novidades com IA"}
          </button>
        </div>

        {semNovidadesNovas && sugestoes.length === 0 && (
          <div className="mt-4 flex flex-col gap-3 rounded-xl border border-[#bfdbfe] bg-white p-4 dark:border-[#1e3a6e] dark:bg-[#081636] sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-[#021849] dark:text-[#f0f4f9]">
                Tudo em dia desde a última publicação!
              </p>
              <p className="text-xs text-[#5a6270] dark:text-[#9fb3d1]">
                {ocultadasPorJaPublicadas > 0
                  ? `${ocultadasPorJaPublicadas} entrega(s) anterior(es) já publicada(s) foram puladas para economizar créditos de IA.`
                  : "Nenhuma novidade pendente encontrada."}
              </p>
            </div>
            <button
              type="button"
              disabled={analisandoIa}
              onClick={() => void analisarComIa(true)}
              className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg border border-[#cbd5e1] px-3 py-2 text-xs font-semibold text-[#0066e6] hover:bg-[#f8fafc] disabled:opacity-60 dark:border-[#274884] dark:text-[#7cc4ff]"
            >
              Ver entregas anteriores também
            </button>
          </div>
        )}

        {sugestoes.length > 0 && (
          <div className="mt-4 space-y-3 border-t border-[#dbeafe] pt-4 dark:border-[#1e3a6e]">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAbaSugestoes("uso")}
                className={`rounded-xl border p-3 text-left transition ${
                  abaSugestoes === "uso"
                    ? "border-[#0066e6] bg-white shadow-xs dark:border-[#3b82f6] dark:bg-[#081636]"
                    : "border-[#e2e8f0] bg-white/80 hover:bg-white dark:border-[#1e3a6e] dark:bg-[#071633]/90 dark:hover:bg-[#0b1f47]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#021849] dark:text-[#f0f4f9]">
                    <Sparkles
                      size={14}
                      strokeWidth={ICON_STROKE}
                      className="text-[#0066e6] dark:text-[#7cc4ff]"
                      aria-hidden="true"
                    />
                    Novidades de uso
                  </span>
                  <span className="rounded-full bg-[#e8f4ff] px-2 py-0.5 text-[11px] font-bold text-[#0066e6] dark:bg-[#0066e6]/25 dark:text-[#7cc4ff]">
                    {selecionadasUsoCount}/{sugestoesUso.length}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#5a6270] dark:text-[#9fb3d1]">
                  Jogadores, ADM e Fiscal
                </p>
              </button>

              <button
                type="button"
                onClick={() => setAbaSugestoes("sistema")}
                className={`rounded-xl border p-3 text-left transition ${
                  abaSugestoes === "sistema"
                    ? "border-[#0066e6] bg-white shadow-xs dark:border-[#3b82f6] dark:bg-[#081636]"
                    : "border-[#e2e8f0] bg-white/80 hover:bg-white dark:border-[#1e3a6e] dark:bg-[#071633]/90 dark:hover:bg-[#0b1f47]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#021849] dark:text-[#f0f4f9]">
                    <ShieldCheck
                      size={14}
                      strokeWidth={ICON_STROKE}
                      className="text-[#0066e6] dark:text-[#7cc4ff]"
                      aria-hidden="true"
                    />
                    Sistema e segurança
                  </span>
                  <span className="rounded-full bg-[#f1f5f9] px-2 py-0.5 text-[11px] font-bold text-[#475569] dark:bg-[#132952] dark:text-[#c5d5e9]">
                    {selecionadasSistemaCount}/{sugestoesSistema.length}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#5a6270] dark:text-[#9fb3d1]">
                  Correções e estabilidade
                </p>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#475569]">
                Marcados: {selecionadas.size}/{sugestoes.length}
                {provedorSugestoes === "groq" && " · via Groq"}
                {provedorSugestoes === "openrouter" && " · via OpenRouter"}
                {provedorSugestoes === "gemini" && " · via Gemini"}
                {(provedorSugestoes === "local" ||
                  (!provedorSugestoes && fonteSugestoes === "local")) &&
                  " · modo local"}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const proximo = new Set(selecionadas);
                    for (const item of sugestoesAbaAtiva) proximo.add(item.id);
                    atualizarSelecao(proximo);
                  }}
                  className="font-semibold text-[#0066e6] hover:underline"
                >
                  Marcar aba
                </button>
                <span className="text-[#cbd5e1] dark:text-[#274884]">|</span>
                <button
                  type="button"
                  onClick={() => atualizarSelecao(new Set())}
                  className="font-semibold text-[#5a6270] hover:underline"
                >
                  Limpar tudo
                </button>
              </div>
            </div>

            {abaSugestoes === "sistema" && (
              <p className="rounded-xl border border-[#bfdbfe] bg-[#eef6ff] px-3 py-2 text-xs text-[#334155] dark:border-[#1e3a6e] dark:bg-[#081636] dark:text-[#cbd5e1]">
                Ao marcar 1 ou mais itens aqui, geramos um único aviso simples de
                segurança e estabilidade sem termos técnicos.
              </p>
            )}

            {ocultadasPorJaPublicadas > 0 && (
              <p className="text-[11px] text-[#5a6270] dark:text-[#9fb3d1]">
                {ocultadasPorJaPublicadas} entrega(s) já publicada(s) ou anterior(es) foram ocultadas automaticamente.
              </p>
            )}

            {sugestoesAbaAtiva.length === 0 ? (
              <p className="rounded-xl border border-[#e2e8f0] bg-white/80 p-4 text-center text-xs text-[#5a6270] dark:border-[#1e3a6e] dark:bg-[#071633]/90 dark:text-[#9fb3d1]">
                {abaSugestoes === "uso"
                  ? "Nenhuma novidade de uso detectada nesta análise."
                  : "Nenhum ajuste interno de sistema ou segurança detectado nesta análise."}
              </p>
            ) : (
              <>
                <ul className="space-y-2">
                  {sugestoesVisiveis.map((item) => renderizarItemSugestao(item))}
                </ul>
                {sugestoesRestantes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setModalMaisAberto(true)}
                    className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[#bfdbfe] bg-white px-3.5 py-2 text-xs font-semibold text-[#0066e6] transition hover:bg-[#eef6ff] dark:border-[#1e3a6e] dark:bg-[#081636] dark:text-[#7cc4ff]"
                  >
                    <span>
                      Ver mais {sugestoesRestantes.length}{" "}
                      {sugestoesRestantes.length === 1
                        ? "item anterior"
                        : "itens anteriores"}
                    </span>
                    <ChevronRight size={14} strokeWidth={ICON_STROKE} aria-hidden="true" />
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-[#021849]">
          Publicar nova atualização
        </h2>
        <form onSubmit={publicar} className="mt-4 space-y-4">
          <div className="max-w-xs">
            <label
              htmlFor="novidade-versao"
              className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
            >
              Versão (opcional — aplicada a todas)
            </label>
            <input
              id="novidade-versao"
              type="text"
              maxLength={30}
              placeholder="Ex.: v1.2"
              value={versao}
              onChange={(e) => setVersao(e.target.value)}
              className="w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm outline-none focus:border-[#0066e6] focus:bg-white"
            />
          </div>

          {rascunhos.length > 1 && (
            <p className="rounded-xl border border-[#bfdbfe] bg-[#eef6ff] px-3.5 py-2.5 text-xs text-[#334155] dark:border-[#1e3a6e] dark:bg-[#0d2147] dark:text-[#cbd5e1]">
              O conteúdo foi dividido automaticamente em{" "}
              <strong>{rascunhos.length} publicações</strong> para caber bem na
              leitura do celular. Revise antes de publicar.
            </p>
          )}

          <div className="space-y-3">
            {rascunhos.map((rascunho, idx) => (
              <div
                key={rascunho.id}
                className="space-y-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3.5 dark:border-[#1e3a6e] dark:bg-[#09162e]"
              >
                {rascunhos.length > 1 && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-[#021849] dark:text-white">
                        Publicação {idx + 1} de {rascunhos.length}
                      </span>
                      <span className="rounded-full bg-[#e8f4ff] px-2 py-0.5 text-[11px] font-semibold text-[#0066e6] dark:bg-[#0066e6]/25 dark:text-[#7cc4ff]">
                        {rascunho.categoria === "sistema"
                          ? "Sistema e segurança"
                          : "Novidades de uso"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removerRascunho(rascunho.id)}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#cbd5e1] px-2.5 py-1 text-xs font-medium text-[#5a6270] hover:bg-[#f1f5f9] dark:border-[#274884] dark:text-[#9fb3d1]"
                    >
                      <Trash2 size={13} strokeWidth={ICON_STROKE} aria-hidden="true" />
                      Remover
                    </button>
                  </div>
                )}

                <div>
                  <label
                    htmlFor={`novidade-titulo-${rascunho.id}`}
                    className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
                  >
                    Título da novidade
                  </label>
                  <input
                    id={`novidade-titulo-${rascunho.id}`}
                    type="text"
                    required
                    minLength={3}
                    maxLength={120}
                    placeholder="Ex.: Novo menu Partidas ao vivo e placar!"
                    value={rascunho.titulo}
                    onChange={(e) =>
                      atualizarCampoRascunho(
                        rascunho.id,
                        "titulo",
                        e.target.value,
                      )
                    }
                    className="w-full rounded-xl border border-[#cbd5e1] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#0066e6] dark:bg-[#071633]"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label
                      htmlFor={`novidade-mensagem-${rascunho.id}`}
                      className="block text-xs font-semibold text-[#1a1a2e]"
                    >
                      O que mudou (mensagem curta para os jogadores)
                    </label>
                    <span className="text-[11px] tabular-nums text-[#64748b] dark:text-[#94a3b8]">
                      {rascunho.mensagem.length}/1000
                    </span>
                  </div>
                  <AutoGrowTextarea
                    id={`novidade-mensagem-${rascunho.id}`}
                    required
                    minLength={10}
                    maxLength={1000}
                    rows={rascunhos.length > 1 ? 4 : 3}
                    placeholder="Explique em 1 ou 2 frases o que há de novo e onde encontrar no menu..."
                    value={rascunho.mensagem}
                    onChange={(e) =>
                      atualizarCampoRascunho(
                        rascunho.id,
                        "mensagem",
                        e.target.value,
                      )
                    }
                    className="w-full rounded-xl border border-[#cbd5e1] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#0066e6] dark:bg-[#071633]"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-[#bfdbfe] bg-[#eef6ff] p-3.5 dark:border-[#1e3a6e] dark:bg-[#0d2147]">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={notificarPush}
                onChange={(e) => alternarNotificarPush(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#0066e6]"
              />
              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#021849] dark:text-[#f0f4f9]">
                  <Bell
                    size={14}
                    strokeWidth={ICON_STROKE}
                    className="text-[#0066e6] dark:text-[#7cc4ff]"
                    aria-hidden="true"
                  />
                  Notificar no celular dos jogadores (Web Push)
                </span>
                <p className="mt-0.5 text-[11px] text-[#475569] dark:text-[#9fb3d1]">
                  Envia apenas 1 aviso curto na tela do celular (mesmo que o
                  lote tenha várias partes), sem gerar flood.
                </p>
              </div>
            </label>

            {notificarPush && !editarPushAberto && (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#bfdbfe]/70 pt-2.5 text-[11px] dark:border-[#1e3a6e]">
                <p className="min-w-0 flex-1 text-[#475569] dark:text-[#cbd5e1]">
                  <span className="font-semibold text-[#0066e6] dark:text-[#7cc4ff]">
                    Prévia no celular:{" "}
                  </span>
                  <strong className="text-[#021849] dark:text-white">
                    {pushTitulo || "✨ Novidades no Peneira FC"}
                  </strong>
                  {" — "}
                  {pushMensagem || "Tem novidade no app. Toque para conferir!"}
                </p>
                <button
                  type="button"
                  onClick={() => setEditarPushAberto(true)}
                  className="shrink-0 font-semibold text-[#0066e6] hover:underline dark:text-[#7cc4ff]"
                >
                  Personalizar texto do celular
                </button>
              </div>
            )}

            {notificarPush && editarPushAberto && (
              <div className="mt-3 space-y-2.5 border-t border-[#bfdbfe]/70 pt-3 dark:border-[#1e3a6e]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#0066e6] dark:text-[#7cc4ff]">
                    Prévia curta da notificação no celular
                  </span>
                  <div className="flex items-center gap-3">
                    {pushEditadoManual && (
                      <button
                        type="button"
                        onClick={() => {
                          const sugestao = sugerirTextoPushNovidade(rascunhos);
                          setPushTitulo(sugestao.titulo);
                          setPushMensagem(sugestao.mensagem);
                          setPushEditadoManual(false);
                        }}
                        className="text-[11px] font-semibold text-[#0066e6] hover:underline"
                      >
                        Sugerir curto de novo
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditarPushAberto(false)}
                      className="text-[11px] font-semibold text-[#5a6270] hover:underline dark:text-[#9fb3d1]"
                    >
                      Recolher
                    </button>
                  </div>
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label
                      htmlFor="novidade-push-titulo"
                      className="text-[11px] font-semibold text-[#1a1a2e]"
                    >
                      Título no celular
                    </label>
                    <span className="text-[11px] tabular-nums text-[#64748b] dark:text-[#94a3b8]">
                      {pushTitulo.length}/70
                    </span>
                  </div>
                  <input
                    id="novidade-push-titulo"
                    type="text"
                    maxLength={70}
                    placeholder="Ex.: ✨ Novidades no Peneira FC"
                    value={pushTitulo}
                    onChange={(e) => {
                      setPushEditadoManual(true);
                      setPushTitulo(e.target.value);
                    }}
                    className="w-full rounded-lg border border-[#cbd5e1] bg-white px-3 py-2 text-xs outline-none focus:border-[#0066e6] dark:bg-[#071633]"
                  />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label
                      htmlFor="novidade-push-mensagem"
                      className="text-[11px] font-semibold text-[#1a1a2e]"
                    >
                      Texto curto no celular
                    </label>
                    <span className="text-[11px] tabular-nums text-[#64748b] dark:text-[#94a3b8]">
                      {pushMensagem.length}/140
                    </span>
                  </div>
                  <input
                    id="novidade-push-mensagem"
                    type="text"
                    maxLength={140}
                    placeholder="Ex.: Tem novidade no app. Toque para ver o que mudou!"
                    value={pushMensagem}
                    onChange={(e) => {
                      setPushEditadoManual(true);
                      setPushMensagem(e.target.value);
                    }}
                    className="w-full rounded-lg border border-[#cbd5e1] bg-white px-3 py-2 text-xs outline-none focus:border-[#0066e6] dark:bg-[#071633]"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3.5 dark:border-[#1e3a6e] dark:bg-[#09162e]">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={agendarPublicacao}
                onChange={(e) => {
                  const ativo = e.target.checked;
                  setAgendarPublicacao(ativo);
                  if (ativo && (!dataAgendada || !horaAgendada)) {
                    const padrao = sugerirDataHoraPadraoSp();
                    setDataAgendada(padrao.data);
                    setHoraAgendada(padrao.hora);
                  }
                }}
                className="mt-0.5 h-4 w-4 accent-[#0066e6]"
              />
              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#021849] dark:text-[#f0f4f9]">
                  <CalendarClock
                    size={14}
                    strokeWidth={ICON_STROKE}
                    className="text-[#0066e6] dark:text-[#7cc4ff]"
                    aria-hidden="true"
                  />
                  Agendar disparo para data e hora
                </span>
                <p className="mt-0.5 text-[11px] text-[#475569] dark:text-[#9fb3d1]">
                  Se marcar, a novidade (e o Push, se ativo) só será exibida no
                  horário programado.
                </p>
              </div>
            </label>

            {agendarPublicacao && (
              <div className="mt-3 grid grid-cols-2 gap-2.5 border-t border-[#e2e8f0] pt-3 dark:border-[#1e3a6e]">
                <div>
                  <label
                    htmlFor="novidade-agendar-data"
                    className="mb-1 block text-[11px] font-semibold text-[#1a1a2e]"
                  >
                    Data
                  </label>
                  <input
                    id="novidade-agendar-data"
                    type="date"
                    required={agendarPublicacao}
                    value={dataAgendada}
                    onChange={(e) => setDataAgendada(e.target.value)}
                    className="w-full rounded-lg border border-[#cbd5e1] bg-white px-3 py-2 text-xs outline-none focus:border-[#0066e6] dark:bg-[#071633]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="novidade-agendar-hora"
                    className="mb-1 block text-[11px] font-semibold text-[#1a1a2e]"
                  >
                    Hora (Brasília)
                  </label>
                  <input
                    id="novidade-agendar-hora"
                    type="time"
                    required={agendarPublicacao}
                    value={horaAgendada}
                    onChange={(e) => setHoraAgendada(e.target.value)}
                    className="w-full rounded-lg border border-[#cbd5e1] bg-white px-3 py-2 text-xs outline-none focus:border-[#0066e6] dark:bg-[#071633]"
                  />
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={publicando}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0066e6] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0052bd] disabled:opacity-60"
          >
            {publicando
              ? agendarPublicacao
                ? "Agendando..."
                : "Publicando..."
              : agendarPublicacao
                ? rascunhos.length > 1
                  ? `Agendar ${rascunhos.length} novidades`
                  : "Agendar novidade"
                : rascunhos.length > 1
                  ? `Publicar ${rascunhos.length} novidades`
                  : "Publicar novidade para todos"}
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-[#5a6270]">
          Comunicados publicados ({comunicados.length})
        </h2>

        {carregando ? (
          <AppLoader mensagem="Carregando comunicados..." />
        ) : comunicados.length === 0 ? (
          <p className="text-sm text-[#5a6270]">
            Nenhuma novidade publicada ainda.
          </p>
        ) : (
          <ul className="divide-y divide-[#e2e8f0]">
            {comunicados.map((c) => (
              <li
                key={c.id}
                className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="space-y-1.5">
                  <p className="text-sm font-semibold text-[#021849]">
                    {c.titulo}
                  </p>
                  <p className="whitespace-pre-line text-xs text-[#5a6270]">
                    {c.mensagem}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {c.versao && (
                      <span className="rounded bg-[#f1f5f9] px-1.5 py-0.5 text-[0.6875rem] font-semibold text-[#5a6270]">
                        {c.versao}
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold uppercase ${
                        c.ativo
                          ? "bg-emerald-100 text-emerald-800"
                          : c.agendado_para
                            ? "bg-amber-100 text-amber-800"
                            : "bg-zinc-100 text-zinc-500"
                      }`}
                    >
                      {c.ativo
                        ? "Ativo"
                        : c.agendado_para
                          ? "Agendado"
                          : "Encerrado"}
                    </span>
                    <p className="text-xs text-[#475569]">
                      {c.agendado_para && !c.ativo ? (
                        <>
                          Agendado para{" "}
                          <span className="capitalize">
                            {formatarDataHoraFuso(c.agendado_para)}
                          </span>
                          {c.push_pendente ? " · com Push" : ""}
                        </>
                      ) : (
                        <>
                          <span className="capitalize">
                            {formatarDataHoraFuso(c.criado_em)}
                          </span>{" "}
                          · Visualizado por <strong>{c.lidos}</strong>{" "}
                          usuário(s)
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap gap-2">
                  <a
                    href={c.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-500/20"
                  >
                    <WhatsappIcon className="h-4.5 w-4.5 shrink-0" />
                    <span>WhatsApp</span>
                  </a>
                  {!c.ativo && c.agendado_para && (
                    <button
                      type="button"
                      disabled={acaoId === c.id}
                      onClick={() =>
                        void executarAlternarAtivo(
                          { ...c, ativo: true },
                          false,
                        )
                      }
                      className="inline-flex min-h-11 items-center rounded-lg border border-[#cbd5e1] px-3 py-2 text-xs font-medium text-[#5a6270] hover:bg-[#f1f5f9] disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={acaoId === c.id}
                    onClick={() => alternarAtivo(c)}
                    className="inline-flex min-h-11 items-center rounded-lg border border-[#cbd5e1] px-3 py-2 text-xs font-medium text-[#5a6270] hover:bg-[#f1f5f9] disabled:opacity-50"
                  >
                    {c.ativo
                      ? "Encerrar"
                      : c.agendado_para
                        ? "Liberar / Remarcar"
                        : "Reativar"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {modalMaisAberto && sugestoesRestantes.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Entregas anteriores"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalMaisAberto(false);
          }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#021849]/60 p-4 backdrop-blur-[2px] sm:items-center"
        >
          <div
            ref={modalMaisRef}
            tabIndex={-1}
            className="w-full max-w-lg space-y-4 rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-2xl dark:border-[#1e3a6e] dark:bg-[#0d1e3d]"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#021849] dark:text-white">
                {abaSugestoes === "uso"
                  ? "Mais novidades de uso"
                  : "Mais itens de sistema e segurança"}
              </h3>
              <span className="text-xs font-semibold text-[#475569] dark:text-[#9fb3d1]">
                {sugestoesRestantes.length} itens
              </span>
            </div>

            <ul className="max-h-[58vh] space-y-2 overflow-y-auto pr-1">
              {sugestoesRestantes.map((item) => renderizarItemSugestao(item))}
            </ul>

            <button
              ref={fecharModalMaisRef}
              type="button"
              onClick={() => setModalMaisAberto(false)}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#0066e6] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0052bd]"
            >
              Concluir seleção
            </button>
          </div>
        </div>
      )}

      {itemParaReativar && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Reativar comunicado"
          onClick={(e) => {
            if (e.target === e.currentTarget && !acaoId) {
              setItemParaReativar(null);
            }
          }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#021849]/60 p-4 backdrop-blur-[2px] sm:items-center"
        >
          <div
            ref={modalReativarRef}
            tabIndex={-1}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-2xl dark:border-[#1e3a6e] dark:bg-[#0d1e3d]"
          >
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-[#021849] dark:text-white">
                Reativar comunicado?
              </h3>
              <p className="text-xs leading-relaxed text-[#475569] dark:text-[#cbd5e1]">
                <strong>{itemParaReativar.titulo}</strong> já foi visualizado por{" "}
                <strong>{itemParaReativar.lidos}</strong> usuário(s). Escolha
                como deseja reativar:
              </p>
            </div>

            <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3 dark:border-[#1e3a6e] dark:bg-[#09162e]">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={agendarReativacao}
                  onChange={(e) => setAgendarReativacao(e.target.checked)}
                  className="h-4 w-4 accent-[#0066e6]"
                />
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#021849] dark:text-[#f0f4f9]">
                  <CalendarClock
                    size={14}
                    strokeWidth={ICON_STROKE}
                    className="text-[#0066e6] dark:text-[#7cc4ff]"
                    aria-hidden="true"
                  />
                  Agendar reabertura para data e hora
                </span>
              </label>

              {agendarReativacao && (
                <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-[#e2e8f0] pt-2.5 dark:border-[#1e3a6e]">
                  <div>
                    <label
                      htmlFor="reativar-agendar-data"
                      className="mb-1 block text-[11px] font-semibold text-[#1a1a2e]"
                    >
                      Data
                    </label>
                    <input
                      id="reativar-agendar-data"
                      type="date"
                      value={dataReativar}
                      onChange={(e) => setDataReativar(e.target.value)}
                      className="w-full rounded-lg border border-[#cbd5e1] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#0066e6] dark:bg-[#071633]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reativar-agendar-hora"
                      className="mb-1 block text-[11px] font-semibold text-[#1a1a2e]"
                    >
                      Hora (Brasília)
                    </label>
                    <input
                      id="reativar-agendar-hora"
                      type="time"
                      value={horaReativar}
                      onChange={(e) => setHoraReativar(e.target.value)}
                      className="w-full rounded-lg border border-[#cbd5e1] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#0066e6] dark:bg-[#071633]"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <button
                ref={btnReativarNotificarRef}
                type="button"
                disabled={Boolean(acaoId)}
                onClick={() =>
                  void executarAlternarAtivo(
                    itemParaReativar,
                    true,
                    agendarReativacao,
                  )
                }
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#0066e6] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0052bd] disabled:opacity-60"
              >
                {acaoId
                  ? agendarReativacao
                    ? "Agendando..."
                    : "Reativando..."
                  : agendarReativacao
                    ? "Agendar e notificar todos"
                    : "Reativar e notificar todos de novo"}
              </button>
              <button
                type="button"
                disabled={Boolean(acaoId)}
                onClick={() =>
                  void executarAlternarAtivo(
                    itemParaReativar,
                    false,
                    agendarReativacao,
                  )
                }
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#bfdbfe] bg-[#eef6ff] px-4 py-2.5 text-sm font-semibold text-[#0066e6] transition hover:bg-[#dbeafe] disabled:opacity-60 dark:border-[#1e3a6e] dark:bg-[#09162e] dark:text-[#7cc4ff]"
              >
                {agendarReativacao
                  ? "Agendar só no Mural (sem Push)"
                  : "Só reativar no Mural (sem Push)"}
              </button>
              <button
                type="button"
                disabled={Boolean(acaoId)}
                onClick={() => setItemParaReativar(null)}
                className="inline-flex min-h-10 w-full items-center justify-center rounded-xl border border-[#cbd5e1] px-4 py-2 text-xs font-medium text-[#5a6270] transition hover:bg-[#f8fafc] disabled:opacity-60 dark:border-[#274884] dark:text-[#9fb3d1]"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
