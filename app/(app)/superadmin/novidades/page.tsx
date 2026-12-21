"use client";

import { useCallback, useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { AppLoader } from "@/src/components/AppLoader";
import { Toast } from "@/src/components/Toast";
import { WhatsappIcon } from "@/src/components/WhatsappIcon";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import {
  montarRascunhoNovidadeSelecionada,
  type SugestaoNovidadeItem,
} from "@/src/domain/novidades-sugestoes";
import { formatarDataHoraFuso } from "@/src/domain/tempo";

interface ComunicadoItem {
  id: string;
  titulo: string;
  mensagem: string;
  versao: string | null;
  ativo: boolean;
  criado_em: string;
  lidos: number;
  whatsappUrl: string;
}

export default function SuperadminNovidadesPage() {
  const [comunicados, setComunicados] = useState<ComunicadoItem[]>([]);
  const [titulo, setTitulo] = useState("");
  const [versao, setVersao] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [publicando, setPublicando] = useState(false);
  const [acaoId, setAcaoId] = useState<string | null>(null);

  const [analisandoIa, setAnalisandoIa] = useState(false);
  const [sugestoes, setSugestoes] = useState<SugestaoNovidadeItem[]>([]);
  const [selecionadas, setSelecionadas] = useState<Set<string>>(new Set());
  const [fonteSugestoes, setFonteSugestoes] = useState<"ia" | "local" | null>(
    null,
  );
  const [provedorSugestoes, setProvedorSugestoes] = useState<
    "groq" | "openrouter" | "gemini" | "local" | null
  >(null);
  const [contadorRotacao, setContadorRotacao] = useState(0);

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

  async function publicar(e: React.FormEvent) {
    e.preventDefault();
    setPublicando(true);
    try {
      const res = await fetch("/api/superadmin/comunicados", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titulo,
          versao: versao || undefined,
          mensagem,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(data.erro || "Não foi possível publicar a novidade.");
        return;
      }
      setTitulo("");
      setVersao("");
      setMensagem("");
      setToastTipo("sucesso");
      setToastMsg("Novidade publicada! Aparecerá 1x para cada usuário.");
      await carregar();
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setPublicando(false);
    }
  }

  async function alternarAtivo(item: ComunicadoItem) {
    setAcaoId(item.id);
    try {
      const res = await fetch(`/api/superadmin/comunicados/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ativo: !item.ativo }),
      });
      if (res.ok) {
        setToastTipo("sucesso");
        setToastMsg(
          item.ativo ? "Comunicado encerrado." : "Comunicado reativado.",
        );
        await carregar();
      }
    } finally {
      setAcaoId(null);
    }
  }

  async function analisarComIa() {
    setAnalisandoIa(true);
    const rotacaoAtual = contadorRotacao;
    setContadorRotacao((v) => v + 1);
    try {
      const res = await fetch(
        `/api/superadmin/comunicados/sugestoes?rotacao=${rotacaoAtual}`,
      );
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
      setFonteSugestoes(data.fonte ?? "local");
      setProvedorSugestoes(data.provedor ?? (data.fonte === "ia" ? "gemini" : "local"));

      const padrao = new Set(
        lista.filter((s) => s.selecionadoPadrao).map((s) => s.id),
      );
      setSelecionadas(padrao);

      if (data.versaoSugerida && !versao.trim()) {
        setVersao(data.versaoSugerida);
      }

      const escolhidos = lista.filter((s) => padrao.has(s.id));
      const rascunho = montarRascunhoNovidadeSelecionada(escolhidos);
      if (rascunho.titulo) setTitulo(rascunho.titulo);
      if (rascunho.mensagem) setMensagem(rascunho.mensagem);

      if (lista.length === 0) {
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
    const escolhidos = sugestoes.filter((s) => novasIds.has(s.id));
    const rascunho = montarRascunhoNovidadeSelecionada(escolhidos);
    setTitulo(rascunho.titulo);
    setMensagem(rascunho.mensagem);
  }

  function alternarItemSugestao(id: string) {
    const proximo = new Set(selecionadas);
    if (proximo.has(id)) proximo.delete(id);
    else proximo.add(id);
    atualizarSelecao(proximo);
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
            onClick={analisarComIa}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0052bd] disabled:opacity-60"
          >
            <Sparkles size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
            {analisandoIa ? "Analisando..." : "Analisar novidades com IA"}
          </button>
        </div>

        {sugestoes.length > 0 && (
          <div className="mt-4 space-y-3 border-t border-[#dbeafe] pt-4 dark:border-[#1e3a6e]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#475569]">
                Marque os itens para compor o rascunho ({selecionadas.size}/
                {sugestoes.length})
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
                  onClick={() =>
                    atualizarSelecao(new Set(sugestoes.map((s) => s.id)))
                  }
                  className="font-semibold text-[#0066e6] hover:underline"
                >
                  Marcar tudo
                </button>
                <span className="text-[#cbd5e1] dark:text-[#274884]">|</span>
                <button
                  type="button"
                  onClick={() => atualizarSelecao(new Set())}
                  className="font-semibold text-[#5a6270] hover:underline"
                >
                  Limpar seleção
                </button>
              </div>
            </div>

            <ul className="space-y-2">
              {sugestoes.map((item) => {
                const marcado = selecionadas.has(item.id);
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
                            {item.caminhoMenu}
                          </span>
                          <span className="rounded-full bg-[#f1f5f9] px-2 py-0.5 text-xs font-semibold uppercase text-[#475569] dark:bg-[#132952] dark:text-[#c5d5e9]">
                            {item.publicoAlvo === "gestao"
                              ? "Gestão ADM"
                              : "Jogadores"}
                          </span>
                        </div>
                      </div>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-[#021849]">
          Publicar nova atualização
        </h2>
        <form onSubmit={publicar} className="mt-4 space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="novidade-titulo"
                className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
              >
                Título da novidade
              </label>
              <input
                id="novidade-titulo"
                type="text"
                required
                minLength={3}
                maxLength={120}
                placeholder="Ex.: Novo menu Partidas ao vivo e placar!"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                className="w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm outline-none focus:border-[#0066e6] focus:bg-white"
              />
            </div>
            <div>
              <label
                htmlFor="novidade-versao"
                className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
              >
                Versão (opcional)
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
          </div>

          <div>
            <label
              htmlFor="novidade-mensagem"
              className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
            >
              O que mudou (mensagem curta para os jogadores)
            </label>
            <textarea
              id="novidade-mensagem"
              required
              minLength={10}
              maxLength={1000}
              rows={3}
              placeholder="Explique em 1 ou 2 frases o que há de novo e onde encontrar no menu..."
              value={mensagem}
              onChange={(e) => setMensagem(e.target.value)}
              className="w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm outline-none focus:border-[#0066e6] focus:bg-white"
            />
          </div>

          <button
            type="submit"
            disabled={publicando}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0066e6] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0052bd] disabled:opacity-60"
          >
            {publicando ? "Publicando..." : "Publicar novidade para todos"}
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
                          : "bg-zinc-100 text-zinc-500"
                      }`}
                    >
                      {c.ativo ? "Ativo" : "Encerrado"}
                    </span>
                    <p className="text-xs text-[#475569]">
                      <span className="capitalize">
                        {formatarDataHoraFuso(c.criado_em)}
                      </span>{" "}
                      · Visualizado por <strong>{c.lidos}</strong> usuário(s)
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
                  <button
                    type="button"
                    disabled={acaoId === c.id}
                    onClick={() => alternarAtivo(c)}
                    className="inline-flex min-h-11 items-center rounded-lg border border-[#cbd5e1] px-3 py-2 text-xs font-medium text-[#5a6270] hover:bg-[#f1f5f9] disabled:opacity-50"
                  >
                    {c.ativo ? "Encerrar" : "Reativar"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
