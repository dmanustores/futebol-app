"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Copy, Lock, Pencil, Trash2, Unlock } from "lucide-react";
import { AppLoader } from "@/src/components/AppLoader";
import { ConfirmDialog } from "@/src/components/ConfirmDialog";
import { WhatsappIcon } from "@/src/components/WhatsappIcon";
import {
  PLANOS_LABEL,
  type PlanoGrupo,
} from "@/src/domain/mensagens-catalogo";
import {
  formatarDiaSemana,
  type GrupoConfigDados,
} from "@/src/schemas/grupos";

interface MembroGrupoResumo {
  usuario_id: string;
  nome: string;
  telefone: string;
  papel_adm: boolean;
}

interface GrupoResumo {
  id: string;
  nome: string;
  codigo_convite: string;
  fuso: string;
  config: GrupoConfigDados;
  ativos: number;
  pendentes: number;
  bloqueado?: boolean;
  bloqueado_motivo?: string | null;
  membros_ativos?: MembroGrupoResumo[];
}

const OPCOES_PLANO: { valor: PlanoGrupo; label: string }[] = [
  { valor: "basic", label: "Plano Basic" },
  { valor: "pro", label: "Plano PRO" },
];

function PlanoSelect({
  grupoNome,
  value,
  disabled,
  onChange,
}: {
  grupoNome: string;
  value: PlanoGrupo;
  disabled?: boolean;
  onChange: (novoPlano: PlanoGrupo) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    function aoClicarFora(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setAberto(false);
      }
    }
    function aoPressionarTecla(e: KeyboardEvent) {
      if (e.key === "Escape") setAberto(false);
    }
    document.addEventListener("mousedown", aoClicarFora);
    document.addEventListener("keydown", aoPressionarTecla);
    return () => {
      document.removeEventListener("mousedown", aoClicarFora);
      document.removeEventListener("keydown", aoPressionarTecla);
    };
  }, [aberto]);

  const atualLabel =
    OPCOES_PLANO.find((o) => o.valor === value)?.label ?? "Plano Pro";

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        aria-label={`Plano do grupo ${grupoNome}`}
        aria-haspopup="listbox"
        aria-expanded={aberto}
        disabled={disabled}
        onClick={() => setAberto((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-full border border-[#bfdbfe] bg-[#e8f4ff] px-3 py-1 text-[11px] font-bold text-[#0066e6] transition hover:bg-[#d6ebff] focus:outline-none focus:ring-2 focus:ring-[#0066e6]/30 disabled:opacity-60 dark:border-[#254580] dark:bg-[#0b2454] dark:text-[#93c5fd] dark:hover:bg-[#13326b]"
      >
        <span>{atualLabel}</span>
        <ChevronDown
          size={13}
          aria-hidden="true"
          className={`transition-transform ${aberto ? "rotate-180" : ""}`}
        />
      </button>

      {aberto && (
        <div
          role="listbox"
          aria-label={`Selecionar plano de ${grupoNome}`}
          className="absolute right-0 z-30 mt-1.5 min-w-[9.5rem] rounded-2xl border border-[#e2e8f0] bg-white p-1.5 shadow-lg dark:border-[#1e3a6e] dark:bg-[#08183a]"
        >
          {OPCOES_PLANO.map((opcao) => {
            const selecionado = opcao.valor === value;
            return (
              <button
                key={opcao.valor}
                type="button"
                role="option"
                aria-selected={selecionado}
                onClick={() => {
                  setAberto(false);
                  if (opcao.valor !== value) {
                    onChange(opcao.valor);
                  }
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                  selecionado
                    ? "bg-[#e8f4ff] text-[#0066e6] dark:bg-[#132952] dark:text-[#93c5fd]"
                    : "text-[#1a1a2e] hover:bg-[#f4f7fc] hover:text-[#0066e6] dark:text-[#f1f5f9] dark:hover:bg-[#18366b] dark:hover:text-white"
                }`}
              >
                <span>{opcao.label}</span>
                {selecionado && <Check size={14} aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function SuperadminGruposPage() {
  const [grupos, setGrupos] = useState<GrupoResumo[]>([]);
  const [nomeNovo, setNomeNovo] = useState("");
  const [responsavelNome, setResponsavelNome] = useState("");
  const [responsavelTelefone, setResponsavelTelefone] = useState("");
  const [planoNovo, setPlanoNovo] = useState<PlanoGrupo>("pro");
  const [acessoCriado, setAcessoCriado] = useState<{
    grupoNome: string;
    codigoConvite: string;
    responsavelNome: string;
    responsavelTelefone: string;
    usuarioNovo: boolean;
    senhaTemporaria: string | null;
  } | null>(null);

  const [alterandoPlanoId, setAlterandoPlanoId] = useState<string | null>(null);

  const [carregando, setCarregando] = useState(true);
  const [criando, setCriando] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [acaoPendente, setAcaoPendente] = useState<{
    tipo: "bloquear" | "desbloquear" | "excluir" | "responsavel";
    grupo: GrupoResumo;
  } | null>(null);
  const [motivoBloqueio, setMotivoBloqueio] = useState("");
  const [confirmarNomeExclusao, setConfirmarNomeExclusao] = useState("");
  const [responsavelNomeEdicao, setResponsavelNomeEdicao] = useState("");
  const [responsavelTelefoneEdicao, setResponsavelTelefoneEdicao] =
    useState("");
  const [responsavelUsuarioIdEdicao, setResponsavelUsuarioIdEdicao] =
    useState("");
  const [processandoAcao, setProcessandoAcao] = useState(false);

  async function confirmarBloqueioOuDesbloqueio() {
    if (!acaoPendente || acaoPendente.tipo === "excluir") return;
    setProcessandoAcao(true);
    setErro(null);
    setMensagem(null);
    try {
      const res = await fetch(
        `/api/superadmin/grupos/${acaoPendente.grupo.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            acaoPendente.tipo === "bloquear"
              ? { acao: "bloquear", motivo: motivoBloqueio.trim() || undefined }
              : { acao: "desbloquear" },
          ),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível alterar o status do grupo.");
        return;
      }
      setMensagem(
        acaoPendente.tipo === "bloquear"
          ? `Grupo "${acaoPendente.grupo.nome}" bloqueado.`
          : `Grupo "${acaoPendente.grupo.nome}" desbloqueado.`,
      );
      setAcaoPendente(null);
      setMotivoBloqueio("");
      await carregar();
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setProcessandoAcao(false);
    }
  }

  async function confirmarExclusaoGrupo() {
    if (!acaoPendente || acaoPendente.tipo !== "excluir") return;
    setProcessandoAcao(true);
    setErro(null);
    setMensagem(null);
    try {
      const res = await fetch(
        `/api/superadmin/grupos/${acaoPendente.grupo.id}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ confirmarNome: confirmarNomeExclusao }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível excluir o grupo.");
        return;
      }
      setMensagem(`Grupo "${acaoPendente.grupo.nome}" excluído definitivamente.`);
      setAcaoPendente(null);
      setConfirmarNomeExclusao("");
      await carregar();
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setProcessandoAcao(false);
    }
  }

  async function confirmarEdicaoResponsavel() {
    if (!acaoPendente || acaoPendente.tipo !== "responsavel") return;
    setProcessandoAcao(true);
    setErro(null);
    setMensagem(null);
    try {
      const res = await fetch(
        `/api/superadmin/grupos/${acaoPendente.grupo.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            acao: "atualizar_responsavel",
            responsavel_nome: responsavelNomeEdicao,
            responsavel_telefone: responsavelTelefoneEdicao,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível atualizar o responsável.");
        return;
      }
      setMensagem(
        `Responsável de "${acaoPendente.grupo.nome}" atualizado com sucesso!`,
      );
      setAcaoPendente(null);
      await carregar();
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setProcessandoAcao(false);
    }
  }
  const [copiadoChave, setCopiadoChave] = useState<string | null>(null);

  async function carregar() {
    try {
      const res = await fetch("/api/superadmin/grupos");
      const data = await res.json();
      if (res.ok) {
        setGrupos(data.grupos ?? []);
      } else {
        setErro(data.erro || "Erro ao carregar grupos.");
      }
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    let ativo = true;
    fetch("/api/superadmin/grupos")
      .then(async (res) => {
        const data = await res.json();
        if (!ativo) return;
        if (res.ok) {
          setGrupos(data.grupos ?? []);
        } else {
          setErro(data.erro || "Erro ao carregar grupos.");
        }
      })
      .catch(() => {
        if (ativo) setErro("Erro de conexão.");
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, []);

  async function criarGrupo(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setMensagem(null);
    setAcessoCriado(null);
    setCriando(true);

    try {
      const res = await fetch("/api/grupos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: nomeNovo,
          responsavel_nome: responsavelNome,
          responsavel_telefone: responsavelTelefone,
          plano: planoNovo,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível criar o grupo.");
        return;
      }
      setNomeNovo("");
      setResponsavelNome("");
      setResponsavelTelefone("");
      setPlanoNovo("pro");
      if (data.responsavel) {
        setAcessoCriado({
          grupoNome: data.grupo.nome,
          codigoConvite: data.grupo.codigo_convite,
          responsavelNome: data.responsavel.nome,
          responsavelTelefone: data.responsavel.telefone,
          usuarioNovo: Boolean(data.responsavel.usuarioNovo),
          senhaTemporaria: data.responsavel.senhaTemporaria ?? null,
        });
      }
      setMensagem(`Grupo "${data.grupo.nome}" criado com sucesso!`);
      await carregar();
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setCriando(false);
    }
  }

  async function alterarPlanoGrupo(grupoId: string, novoPlano: PlanoGrupo) {
    setErro(null);
    setMensagem(null);
    setAlterandoPlanoId(grupoId);
    try {
      const res = await fetch(`/api/superadmin/grupos/${grupoId}/plano`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plano: novoPlano }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível alterar o plano do grupo.");
        return;
      }
      setGrupos((prev) =>
        prev.map((g) =>
          g.id === grupoId
            ? { ...g, config: { ...g.config, plano: novoPlano } }
            : g,
        ),
      );
      setMensagem(`Plano atualizado para ${PLANOS_LABEL[novoPlano]}!`);
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setAlterandoPlanoId(null);
    }
  }

  function abrirWhatsappResponsavel(
    telefone: string | undefined,
    texto: string,
  ) {
    const digitos = (telefone ?? "").replace(/\D/g, "");
    const numero = digitos
      ? digitos.startsWith("55")
        ? digitos
        : `55${digitos}`
      : "";
    const url = numero
      ? `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`
      : `https://wa.me/?text=${encodeURIComponent(texto)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  async function copiarTexto(texto: string, aviso: string, chave?: string) {
    await navigator.clipboard.writeText(texto);
    setErro(null);
    setMensagem(aviso);
    if (chave) {
      setCopiadoChave(chave);
      setTimeout(() => {
        setCopiadoChave((atual) => (atual === chave ? null : atual));
      }, 2000);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
          Grupos
        </h1>
        <p className="mt-1 text-sm text-[#5a6270]">
          Crie grupos com o responsável ADM e gerencie acessos, planos e bloqueios.
        </p>
      </div>

      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
        <h2 className="text-base font-bold tracking-tight text-[#1a1a2e]">
          Criar novo grupo
        </h2>

        <form onSubmit={criarGrupo} className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label
              htmlFor="novo-grupo-nome"
              className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
            >
              Nome do grupo *
            </label>
            <input
              id="novo-grupo-nome"
              type="text"
              required
              minLength={2}
              maxLength={100}
              disabled={criando}
              placeholder="Ex.: Futebol de Segunda"
              value={nomeNovo}
              onChange={(e) => setNomeNovo(e.target.value)}
              className="w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="novo-grupo-resp-nome"
              className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
            >
              Nome do responsável (ADM) *
            </label>
            <input
              id="novo-grupo-resp-nome"
              type="text"
              required
              minLength={2}
              maxLength={100}
              disabled={criando}
              placeholder="Ex.: João Silva"
              value={responsavelNome}
              onChange={(e) => setResponsavelNome(e.target.value)}
              className="w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="novo-grupo-resp-tel"
              className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
            >
              Telefone (WhatsApp) *
            </label>
            <input
              id="novo-grupo-resp-tel"
              type="tel"
              required
              disabled={criando}
              placeholder="(14) 99999-9999"
              value={responsavelTelefone}
              onChange={(e) => setResponsavelTelefone(e.target.value)}
              className="w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="novo-grupo-plano"
              className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
            >
              Plano inicial
            </label>
            <select
              id="novo-grupo-plano"
              disabled={criando}
              value={planoNovo}
              onChange={(e) => setPlanoNovo(e.target.value as PlanoGrupo)}
              className="w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white"
            >
              {OPCOES_PLANO.map((op) => (
                <option key={op.valor} value={op.valor}>
                  {op.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={criando}
              className="min-h-11 w-full rounded-xl bg-[#0066e6] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
            >
              {criando ? "Criando..." : "Criar grupo"}
            </button>
          </div>
        </form>
      </section>

      {acessoCriado && (
        <section className="space-y-2.5 rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-4 text-emerald-950">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-sm font-extrabold">
                Acesso do responsável pronto — {acessoCriado.grupoNome}
              </p>
              <p className="mt-0.5 text-xs">
                <strong>ADM:</strong> {acessoCriado.responsavelNome} ·{" "}
                <strong>Tel:</strong> {acessoCriado.responsavelTelefone}
              </p>
              {acessoCriado.usuarioNovo && acessoCriado.senhaTemporaria ? (
                <p className="mt-1 text-xs">
                  <strong>Senha temporária (1º acesso):</strong>{" "}
                  <code className="rounded bg-white px-2 py-0.5 font-bold text-emerald-900">
                    {acessoCriado.senhaTemporaria}
                  </code>
                </p>
              ) : (
                <p className="mt-1 text-xs">
                  Usuário já tinha conta e foi promovido a ADM deste grupo (mantendo a senha atual).
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setAcessoCriado(null)}
              className="text-xs font-bold text-emerald-800 hover:underline"
            >
              Fechar
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                const origin = window.location.origin;
                const conviteUrl = `${origin}/convite/${acessoCriado.codigoConvite}`;
                const msg = acessoCriado.usuarioNovo && acessoCriado.senhaTemporaria
                  ? `⚽ Olá ${acessoCriado.responsavelNome}! Seu grupo *${acessoCriado.grupoNome}* já está criado no Peneira FC.\n\n📲 Acesse: ${origin}/login\n📱 Telefone: ${acessoCriado.responsavelTelefone}\n🔑 Senha temporária: ${acessoCriado.senhaTemporaria}\n\nNo 1º acesso você vai trocar sua senha e preencher os dados do jogo (dia, hora, local e Pix).\n🔗 Link de convite para os jogadores: ${conviteUrl}`
                  : `⚽ Olá ${acessoCriado.responsavelNome}! Você já é ADM do grupo *${acessoCriado.grupoNome}* no Peneira FC.\n\n📲 Acesse com sua conta: ${origin}/login\n🔗 Link de convite para os jogadores: ${conviteUrl}`;
                abrirWhatsappResponsavel(acessoCriado.responsavelTelefone, msg);
              }}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#25D366] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#1fb858]"
            >
              <WhatsappIcon className="h-4 w-4" />
              Enviar acesso no WhatsApp
            </button>
          </div>
        </section>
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

      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
        {carregando ? (
          <AppLoader mensagem="Carregando grupos..." />
        ) : grupos.length === 0 ? (
          <p className="rounded-xl bg-[#f4f7fc] p-4 text-center text-sm text-[#5a6270]">
            Nenhum grupo cadastrado.
          </p>
        ) : (
          <ul className="divide-y divide-[#f1f5f9]">
            {grupos.map((g) => {
              const diaTexto = formatarDiaSemana(g.config?.dia_jogo ?? null);
              const horarioTexto = [
                diaTexto,
                g.config?.hora_jogo ? `às ${g.config.hora_jogo}` : null,
              ]
                .filter(Boolean)
                .join(" ");

              return (
                <li key={g.id} className="min-w-0 py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-col gap-3">
                    <div className="min-w-0 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="min-w-0 truncate font-bold text-[#1a1a2e]">
                          {g.nome}
                        </p>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {g.bloqueado && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-700 dark:bg-red-950/60 dark:text-red-300">
                              <Lock size={11} aria-hidden="true" />
                              Bloqueado
                            </span>
                          )}
                          <PlanoSelect
                            grupoNome={g.nome}
                            value={(g.config?.plano as PlanoGrupo) ?? "pro"}
                            disabled={alterandoPlanoId === g.id}
                            onChange={(novoPlano) =>
                              void alterarPlanoGrupo(g.id, novoPlano)
                            }
                          />
                        </div>
                      </div>
                      {g.bloqueado && g.bloqueado_motivo && (
                        <p className="text-xs font-medium text-red-600 dark:text-red-300">
                          Motivo do bloqueio: {g.bloqueado_motivo}
                        </p>
                      )}

                      <p className="text-xs text-[#5a6270]">
                        {g.ativos} ativo(s) · {g.pendentes} pendente(s)
                        {horarioTexto ? ` · Jogo: ${horarioTexto}` : ""}
                      </p>

                      <div className="flex items-center justify-between gap-2 text-xs text-[#5a6270]">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <strong className="shrink-0 font-semibold text-[#1a1a2e]">
                            Resp.:
                          </strong>
                          <span className="min-w-0 truncate">
                            {g.config?.responsavel_nome || (
                              <span className="italic">Não definido</span>
                            )}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const telAtual = (
                              g.config?.responsavel_telefone ?? ""
                            ).replace(/\D/g, "");
                            const membroMatch = (g.membros_ativos ?? []).find(
                              (m) => m.telefone.replace(/\D/g, "") === telAtual,
                            );
                            setResponsavelUsuarioIdEdicao(
                              membroMatch?.usuario_id ?? "",
                            );
                            setResponsavelNomeEdicao(
                              g.config?.responsavel_nome ?? "",
                            );
                            setResponsavelTelefoneEdicao(
                              g.config?.responsavel_telefone ?? "",
                            );
                            setAcaoPendente({
                              tipo: "responsavel",
                              grupo: g,
                            });
                          }}
                          aria-label={`Editar responsável de ${g.nome}`}
                          title="Editar responsável"
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#e2e8f0] bg-white text-[#0066e6] transition hover:bg-[#e8f4ff] dark:border-[#1e3a6e] dark:bg-[#08183a] dark:text-[#93c5fd] dark:hover:bg-[#132952]"
                        >
                          <Pencil size={13} aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs text-[#5a6270]">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <strong className="shrink-0 font-semibold text-[#1a1a2e]">
                            Convite:
                          </strong>
                          <code className="min-w-0 truncate rounded bg-[#f4f7fc] px-1.5 py-0.5 text-[#1a1a2e]">
                            /convite/{g.codigo_convite}
                          </code>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              copiarTexto(
                                `${window.location.origin}/convite/${g.codigo_convite}`,
                                "Link de convite copiado!",
                                `convite-${g.id}`,
                              )
                            }
                            aria-label="Copiar link de convite"
                            title="Copiar link de convite"
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#e2e8f0] bg-white text-[#0066e6] transition hover:bg-[#e8f4ff]"
                          >
                            {copiadoChave === `convite-${g.id}` ? (
                              <Check size={14} aria-hidden="true" />
                            ) : (
                              <Copy size={14} aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const conviteUrl = `${window.location.origin}/convite/${g.codigo_convite}`;
                              const msg = `⚽ Link de convite do grupo *${g.nome}* no Peneira FC:\n${conviteUrl}`;
                              abrirWhatsappResponsavel(
                                g.config?.responsavel_telefone,
                                msg,
                              );
                            }}
                            aria-label="Enviar link de convite no WhatsApp"
                            title="Enviar no WhatsApp do responsável"
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#25D366] text-white transition hover:bg-[#1fb858]"
                          >
                            <WhatsappIcon className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="grid w-full grid-cols-3 gap-2">
                      <Link
                        href={`/gestao/configuracoes?grupoId=${g.id}`}
                        className="inline-flex min-h-10 w-full items-center justify-center rounded-xl border border-[#e2e8f0] bg-white px-2.5 py-2 text-center text-xs font-semibold text-[#1a1a2e] transition hover:bg-[#f4f7fc]"
                      >
                        Editar dados
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setMotivoBloqueio("");
                          setAcaoPendente({
                            tipo: g.bloqueado ? "desbloquear" : "bloquear",
                            grupo: g,
                          });
                        }}
                        className={`inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                          g.bloqueado
                            ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            : "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                        }`}
                      >
                        {g.bloqueado ? (
                          <>
                            <Unlock size={13} aria-hidden="true" />
                            Desbloquear
                          </>
                        ) : (
                          <>
                            <Lock size={13} aria-hidden="true" />
                            Bloquear
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmarNomeExclusao("");
                          setAcaoPendente({ tipo: "excluir", grupo: g });
                        }}
                        className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-2.5 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100"
                      >
                        <Trash2 size={13} aria-hidden="true" />
                        Excluir
                      </button>
                      {g.pendentes > 0 && (
                        <Link
                          href={`/gestao/pendentes?grupoId=${g.id}`}
                          className="col-span-3 inline-flex min-h-10 w-full items-center justify-center rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd]"
                        >
                          Pendentes ({g.pendentes})
                        </Link>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <ConfirmDialog
        aberto={
          acaoPendente?.tipo === "bloquear" ||
          acaoPendente?.tipo === "desbloquear"
        }
        titulo={
          acaoPendente?.tipo === "bloquear"
            ? `Bloquear "${acaoPendente.grupo.nome}"?`
            : `Desbloquear "${acaoPendente?.grupo.nome ?? ""}"?`
        }
        descricao={
          acaoPendente?.tipo === "bloquear"
            ? "O grupo fica travado: membros e ADMs não acessam lista, partidas ou convites, e os agendamentos automáticos ficam pausados. Nenhum dado é apagado."
            : "O grupo voltará a funcionar normalmente para todos os membros."
        }
        labelConfirmar={
          acaoPendente?.tipo === "bloquear" ? "Bloquear grupo" : "Desbloquear"
        }
        variante={acaoPendente?.tipo === "bloquear" ? "destrutivo" : "primario"}
        processando={processandoAcao}
        onCancelar={() => {
          if (!processandoAcao) setAcaoPendente(null);
        }}
        onConfirmar={() => void confirmarBloqueioOuDesbloqueio()}
      >
        {acaoPendente?.tipo === "bloquear" && (
          <div>
            <label
              htmlFor="motivo-bloqueio-grupo"
              className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
            >
              Motivo (opcional)
            </label>
            <input
              id="motivo-bloqueio-grupo"
              type="text"
              maxLength={240}
              placeholder="Ex.: Pendência de assinatura / manutenção"
              value={motivoBloqueio}
              onChange={(e) => setMotivoBloqueio(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:bg-white"
            />
          </div>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        aberto={acaoPendente?.tipo === "excluir"}
        titulo={`Excluir "${acaoPendente?.grupo.nome ?? ""}" definitivamente?`}
        descricao="Esta ação apaga permanentemente o grupo, membros, jogos, sorteios, financeiro e histórico vinculados. Não pode ser desfeita."
        labelConfirmar="Excluir grupo"
        variante="destrutivo"
        processando={processandoAcao}
        desabilitarConfirmar={
          confirmarNomeExclusao.trim().toLowerCase() !==
          (acaoPendente?.grupo.nome ?? "").trim().toLowerCase()
        }
        onCancelar={() => {
          if (!processandoAcao) setAcaoPendente(null);
        }}
        onConfirmar={() => void confirmarExclusaoGrupo()}
      >
        <div>
          <label
            htmlFor="confirmar-exclusao-grupo"
            className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
          >
            Digite <strong>{acaoPendente?.grupo.nome}</strong> para confirmar
          </label>
          <input
            id="confirmar-exclusao-grupo"
            type="text"
            placeholder={acaoPendente?.grupo.nome ?? ""}
            value={confirmarNomeExclusao}
            onChange={(e) => setConfirmarNomeExclusao(e.target.value)}
            className="h-10 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 text-sm text-[#1a1a2e] outline-none focus:border-red-500 focus:bg-white"
          />
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        aberto={acaoPendente?.tipo === "responsavel"}
        titulo={`Responsável de "${acaoPendente?.grupo.nome ?? ""}"`}
        descricao="Defina o nome e o WhatsApp do administrador responsável por este grupo."
        labelConfirmar="Salvar responsável"
        variante="primario"
        processando={processandoAcao}
        desabilitarConfirmar={
          responsavelNomeEdicao.trim().length < 2 ||
          ![10, 11].includes(responsavelTelefoneEdicao.replace(/\D/g, "").length)
        }
        onCancelar={() => {
          if (!processandoAcao) setAcaoPendente(null);
        }}
        onConfirmar={() => void confirmarEdicaoResponsavel()}
      >
        <div className="space-y-3">
          {(acaoPendente?.grupo.membros_ativos?.length ?? 0) > 0 && (
            <div>
              <label
                htmlFor="selecionar-membro-responsavel"
                className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
              >
                Selecionar membro do grupo
              </label>
              <select
                id="selecionar-membro-responsavel"
                value={responsavelUsuarioIdEdicao}
                onChange={(e) => {
                  const uid = e.target.value;
                  setResponsavelUsuarioIdEdicao(uid);
                  const escolhido = (
                    acaoPendente?.grupo.membros_ativos ?? []
                  ).find((m) => m.usuario_id === uid);
                  if (escolhido) {
                    setResponsavelNomeEdicao(escolhido.nome);
                    setResponsavelTelefoneEdicao(escolhido.telefone);
                  }
                }}
                className="h-10 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:bg-white"
              >
                <option value="">Digitar manualmente</option>
                {(acaoPendente?.grupo.membros_ativos ?? []).map((m) => (
                  <option key={m.usuario_id} value={m.usuario_id}>
                    {m.nome} ({m.telefone})
                    {m.papel_adm ? " · ADM" : ""}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label
              htmlFor="editar-responsavel-nome"
              className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
            >
              Nome do responsável (ADM) *
            </label>
            <input
              id="editar-responsavel-nome"
              type="text"
              maxLength={100}
              placeholder="Ex.: João Silva"
              value={responsavelNomeEdicao}
              onChange={(e) => {
                setResponsavelUsuarioIdEdicao("");
                setResponsavelNomeEdicao(e.target.value);
              }}
              className="h-10 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:bg-white"
            />
          </div>
          <div>
            <label
              htmlFor="editar-responsavel-telefone"
              className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
            >
              Telefone (WhatsApp) *
            </label>
            <input
              id="editar-responsavel-telefone"
              type="tel"
              inputMode="numeric"
              maxLength={16}
              placeholder="(14) 99999-9999"
              value={responsavelTelefoneEdicao}
              onChange={(e) => {
                setResponsavelUsuarioIdEdicao("");
                setResponsavelTelefoneEdicao(e.target.value);
              }}
              className="h-10 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:bg-white"
            />
          </div>
        </div>
      </ConfirmDialog>
    </div>
  );
}
