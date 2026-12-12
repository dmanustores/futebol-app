"use client";

import { useCallback, useEffect, useState } from "react";
import { AppLoader } from "@/src/components/AppLoader";
import { formatarDataHoraFuso } from "@/src/domain/tempo";
import { Toast } from "@/src/components/Toast";
import { WhatsappIcon } from "@/src/components/WhatsappIcon";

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
          <ul className="divide-y divide-[#eef2f6]">
            {comunicados.map((c) => (
              <li
                key={c.id}
                className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-[#021849]">
                      {c.titulo}
                    </p>
                    {c.versao && (
                      <span className="rounded bg-[#eef2f6] px-1.5 py-0.5 text-[0.6875rem] font-semibold text-[#5a6270]">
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
                  </div>
                  <p className="whitespace-pre-line text-xs text-[#5a6270]">
                    {c.mensagem}
                  </p>
                  <p className="text-xs capitalize text-[#475569]">
                    {formatarDataHoraFuso(c.criado_em)} · Visualizado por{" "}
                    <strong>{c.lidos}</strong> usuário(s)
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap gap-2">
                  <a
                    href={c.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <WhatsappIcon className="h-4.5 w-4.5 shrink-0" />
                    <span>WhatsApp</span>
                  </a>
                  <button
                    type="button"
                    disabled={acaoId === c.id}
                    onClick={() => alternarAtivo(c)}
                    className="inline-flex min-h-11 items-center rounded-lg border border-[#cbd5e1] px-3 py-2 text-xs font-medium text-[#5a6270] hover:bg-[#f8fafc] disabled:opacity-50"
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
