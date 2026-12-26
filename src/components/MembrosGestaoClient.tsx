"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Check,
  Search,
  X,
} from "lucide-react";
import { formatarTelefone } from "@/src/lib/telefone";
import { AppLoader } from "@/src/components/AppLoader";
import { ConfirmDialog } from "@/src/components/ConfirmDialog";
import { useSelecaoGrupoSincronizada } from "@/src/components/GrupoSeletorTopo";
import { useGrupos } from "@/src/components/GruposProvider";
import { Toast } from "@/src/components/Toast";
import { resolverPermissoesGrupo, temAcessoTelaMembros } from "@/src/domain/permissoes";
import type { GrupoConfigDados } from "@/src/schemas/grupos";

interface GrupoItem {
  id: string;
  nome: string;
  papel_adm: boolean;
  papel_fiscal: boolean;
  config?: GrupoConfigDados;
}

interface MembroItem {
  id: string;
  usuario_id: string;
  apelido: string;
  posicao: "linha" | "goleiro";
  estrelas?: number | null;
  papel_adm: boolean;
  papel_fiscal: boolean;
  tipo_cobranca?: "avulso" | "mensalista";
  usuario: {
    id: string;
    nome: string;
    telefone: string;
  };
}

export function MembrosGestaoClient() {
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");

  const { grupos: gruposCtx } = useGrupos();
  const grupos = useMemo(
    () =>
      (gruposCtx as GrupoItem[]).filter((g) =>
        temAcessoTelaMembros({
          papelAdm: Boolean(g.papel_adm),
          papelFiscal: Boolean(g.papel_fiscal),
          permissoes: resolverPermissoesGrupo(g.config?.permissoes),
        }),
      ),
    [gruposCtx],
  );
  const [grupoId] = useSelecaoGrupoSincronizada(grupos, grupoIdQuery);
  const [membros, setMembros] = useState<MembroItem[]>([]);
  const [podeEditar, setPodeEditar] = useState(false);
  const [podeEditarEstrelas, setPodeEditarEstrelas] = useState(false);
  const [podeAdmin, setPodeAdmin] = useState(false);
  const [podeAlterarPapeis, setPodeAlterarPapeis] = useState(false);
  const [podeVerEstrelas, setPodeVerEstrelas] = useState(false);
  const [carregando, setCarregando] = useState(() => grupos.length > 0);
  const [salvandoIds, setSalvandoIds] = useState<Record<string, boolean>>({});
  const iniciarSalvamento = useCallback((id: string) => {
    setSalvandoIds((prev) => ({ ...prev, [id]: true }));
  }, []);
  const finalizarSalvamento = useCallback((id: string) => {
    setSalvandoIds((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);
  const [editandoMembroId, setEditandoMembroId] = useState<string | null>(null);
  const [nomeRascunho, setNomeRascunho] = useState("");
  const [apelidoRascunho, setApelidoRascunho] = useState("");
  const [telefoneRascunho, setTelefoneRascunho] = useState("");
  const [posicaoRascunho, setPosicaoRascunho] = useState<"linha" | "goleiro">("linha");
  const [membroInativar, setMembroInativar] = useState<MembroItem | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [senhaGerada, setSenhaGerada] = useState<{
    apelido: string;
    telefone: string;
    senha: string;
  } | null>(null);
  const [buscaNome, setBuscaNome] = useState("");
  const [filtroStatus, setFiltroStatus] = useState<
    "todos" | "adm" | "fiscal" | "goleiro" | "linha"
  >("todos");
  const [filtroEstrelas, setFiltroEstrelas] = useState<string>("todas");
  const [filtroCobranca, setFiltroCobranca] = useState<
    "todos" | "mensalista" | "avulso"
  >("todos");
  const [ordenarPor, setOrdenarPor] = useState<"nome" | "estrelas" | "status">(
    "nome",
  );
  const [ordemDirecao, setOrdemDirecao] = useState<"asc" | "desc">("asc");

  const grupoAtual = useMemo(
    () => grupos.find((g) => g.id === grupoId) ?? null,
    [grupos, grupoId],
  );
  const mensalidadeAtiva = Boolean(grupoAtual?.config?.mensalidade_ativa);

  const contagemCobranca = useMemo(() => {
    let mensalistas = 0;
    let avulsos = 0;
    for (const m of membros) {
      if (m.tipo_cobranca === "mensalista") mensalistas += 1;
      else avulsos += 1;
    }
    return { mensalistas, avulsos };
  }, [membros]);

  const membrosFiltrados = useMemo(() => {
    const termo = buscaNome.trim().toLowerCase();
    return membros.filter((m) => {
      if (termo) {
        const nomeMatch = m.usuario.nome.toLowerCase().includes(termo);
        const apelidoMatch = m.apelido.toLowerCase().includes(termo);
        if (!nomeMatch && !apelidoMatch) return false;
      }

      if (mensalidadeAtiva && filtroCobranca !== "todos") {
        const tipo = m.tipo_cobranca === "mensalista" ? "mensalista" : "avulso";
        if (tipo !== filtroCobranca) return false;
      }

      if (filtroStatus === "adm" && !m.papel_adm) return false;
      if (filtroStatus === "fiscal" && (m.papel_adm || !m.papel_fiscal))
        return false;
      if (filtroStatus === "goleiro" && m.posicao !== "goleiro") return false;
      if (filtroStatus === "linha" && m.posicao !== "linha") return false;

      if (podeVerEstrelas && filtroEstrelas !== "todas") {
        if (filtroEstrelas === "sem_nota") {
          if (m.posicao === "goleiro" || m.estrelas != null) return false;
        } else {
          const alvoEstrelas = Number(filtroEstrelas);
          if (m.posicao === "goleiro" || m.estrelas !== alvoEstrelas) {
            return false;
          }
        }
      }

      return true;
    }).sort((a, b) => {
      const fator = ordemDirecao === "asc" ? 1 : -1;
      const compararNome = (x: MembroItem, y: MembroItem) => {
        const cmp = x.usuario.nome.localeCompare(y.usuario.nome, "pt-BR", {
          sensitivity: "base",
        });
        if (cmp !== 0) return cmp;
        return x.apelido.localeCompare(y.apelido, "pt-BR", {
          sensitivity: "base",
        });
      };

      if (ordenarPor === "estrelas" && podeVerEstrelas) {
        const aTemNota = a.posicao !== "goleiro" && a.estrelas != null;
        const bTemNota = b.posicao !== "goleiro" && b.estrelas != null;
        if (aTemNota && bTemNota) {
          const diff = ((a.estrelas ?? 0) - (b.estrelas ?? 0)) * fator;
          if (diff !== 0) return diff;
          return compararNome(a, b);
        }
        if (aTemNota !== bTemNota) return aTemNota ? -1 : 1;
        // Sem nota antes de goleiro quando ambos não possuem estrelas
        if (a.posicao !== b.posicao) return a.posicao === "linha" ? -1 : 1;
        return compararNome(a, b);
      }

      if (ordenarPor === "status") {
        const pesoStatus = (m: MembroItem) => {
          if (m.papel_adm) return 1;
          if (m.papel_fiscal) return 2;
          if (m.posicao === "goleiro") return 3;
          return 4;
        };
        const diff = (pesoStatus(a) - pesoStatus(b)) * fator;
        if (diff !== 0) return diff;
        return compararNome(a, b);
      }

      return compararNome(a, b) * fator;
    });
  }, [
    membros,
    buscaNome,
    mensalidadeAtiva,
    filtroCobranca,
    filtroStatus,
    filtroEstrelas,
    podeVerEstrelas,
    ordenarPor,
    ordemDirecao,
  ]);

  const temFiltroAtivo =
    buscaNome.trim() !== "" ||
    (mensalidadeAtiva && filtroCobranca !== "todos") ||
    filtroStatus !== "todos" ||
    (podeVerEstrelas && filtroEstrelas !== "todas");

  useEffect(() => {
    if (!grupoId) return;
    let ativo = true;
    fetch(`/api/grupos/${grupoId}/membros`)
      .then(async (res) => {
        const data = await res.json();
        if (!ativo) return;
        if (!res.ok) {
          setErro(data.erro || "Erro ao carregar membros.");
        } else {
          setErro(null);
          setMembros(data.membros ?? []);
          setPodeVerEstrelas(Boolean(data.permissoes?.podeVerEstrelas));
          setPodeEditarEstrelas(Boolean(data.permissoes?.podeEditarEstrelas));
          setPodeEditar(Boolean(data.permissoes?.podeEditar));
          setPodeAdmin(Boolean(data.permissoes?.podeAdmin));
          setPodeAlterarPapeis(Boolean(data.permissoes?.podeAlterarPapeis));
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
  }, [grupoId]);

  async function alterarEstrelas(membroId: string, valor: string) {
    if (salvandoIds[membroId]) return;
    iniciarSalvamento(membroId);
    setErro(null);
    setMensagem(null);

    const estrelas = valor === "" ? null : Number(valor);
    const anterior = membros.find((m) => m.id === membroId)?.estrelas ?? null;

    // Atualização otimista para resposta imediata na interface
    setMembros((prev) =>
      prev.map((m) => (m.id === membroId ? { ...m, estrelas } : m)),
    );

    try {
      const res = await fetch(`/api/membros/${membroId}/estrelas`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ estrelas }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMembros((prev) =>
          prev.map((m) =>
            m.id === membroId ? { ...m, estrelas: anterior } : m,
          ),
        );
        setErro(data.erro || "Não foi possível atualizar as estrelas.");
        return;
      }
      setMensagem("Estrelas atualizadas.");
    } catch {
      setMembros((prev) =>
        prev.map((m) =>
          m.id === membroId ? { ...m, estrelas: anterior } : m,
        ),
      );
      setErro("Erro de conexão.");
    } finally {
      finalizarSalvamento(membroId);
    }
  }

  async function alternarTipoCobranca(membro: MembroItem) {
    if (salvandoIds[membro.id]) return;
    iniciarSalvamento(membro.id);
    setErro(null);
    setMensagem(null);

    const anterior = membro.tipo_cobranca === "mensalista" ? "mensalista" : "avulso";
    const proximo = anterior === "mensalista" ? "avulso" : "mensalista";

    setMembros((prev) =>
      prev.map((m) =>
        m.id === membro.id ? { ...m, tipo_cobranca: proximo } : m,
      ),
    );

    try {
      const res = await fetch(`/api/membros/${membro.id}/tipo-cobranca`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tipo_cobranca: proximo }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMembros((prev) =>
          prev.map((m) =>
            m.id === membro.id ? { ...m, tipo_cobranca: anterior } : m,
          ),
        );
        setErro(data.erro || "Não foi possível atualizar o tipo de cobrança.");
        return;
      }
      setMensagem(
        `${membro.apelido} marcado como ${proximo === "mensalista" ? "Mensalista" : "Avulso"}.`,
      );
    } catch {
      setMembros((prev) =>
        prev.map((m) =>
          m.id === membro.id ? { ...m, tipo_cobranca: anterior } : m,
        ),
      );
      setErro("Erro de conexão.");
    } finally {
      finalizarSalvamento(membro.id);
    }
  }

  async function alternarPapel(
    membro: MembroItem,
    campo: "papel_adm" | "papel_fiscal",
  ) {
    if (salvandoIds[membro.id]) return;
    iniciarSalvamento(membro.id);
    setErro(null);
    setMensagem(null);

    const novoValor = !membro[campo];
    const anteriorAdm = membro.papel_adm;
    const anteriorFiscal = membro.papel_fiscal;

    const otimistaAdm = campo === "papel_adm" ? novoValor : membro.papel_adm;
    const otimistaFiscal =
      campo === "papel_adm" ? false : novoValor;

    // Atualização otimista para resposta imediata na interface
    setMembros((prev) =>
      prev.map((m) =>
        m.id === membro.id
          ? { ...m, papel_adm: otimistaAdm, papel_fiscal: otimistaFiscal }
          : m,
      ),
    );

    try {
      const res = await fetch(`/api/membros/${membro.id}/papeis`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [campo]: novoValor }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMembros((prev) =>
          prev.map((m) =>
            m.id === membro.id
              ? { ...m, papel_adm: anteriorAdm, papel_fiscal: anteriorFiscal }
              : m,
          ),
        );
        setErro(data.erro || "Não foi possível atualizar o papel.");
        return;
      }
      setMembros((prev) =>
        prev.map((m) =>
          m.id === membro.id
            ? {
                ...m,
                papel_adm: data.papel_adm,
                papel_fiscal: data.papel_fiscal,
              }
            : m,
        ),
      );
      setMensagem("Papel atualizado.");
    } catch {
      setMembros((prev) =>
        prev.map((m) =>
          m.id === membro.id
            ? { ...m, papel_adm: anteriorAdm, papel_fiscal: anteriorFiscal }
            : m,
        ),
      );
      setErro("Erro de conexão.");
    } finally {
      finalizarSalvamento(membro.id);
    }
  }

  async function resetarSenha(membro: MembroItem) {
    if (!grupoId || salvandoIds[membro.id]) return;
    iniciarSalvamento(membro.id);
    setErro(null);
    setMensagem(null);
    setSenhaGerada(null);

    try {
      const res = await fetch(
        `/api/grupos/${grupoId}/membros/${membro.id}/resetar-senha`,
        { method: "POST" },
      );
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível gerar senha temporária.");
        return;
      }
      setSenhaGerada({
        apelido: membro.apelido,
        telefone: membro.usuario.telefone,
        senha: data.senhaTemporaria,
      });
    } catch {
      setErro("Erro de conexão.");
    } finally {
      finalizarSalvamento(membro.id);
    }
  }

  function iniciarEdicaoDados(membro: MembroItem) {
    setErro(null);
    setMensagem(null);
    setEditandoMembroId(membro.id);
    setNomeRascunho(membro.usuario.nome);
    setApelidoRascunho(membro.apelido);
    setTelefoneRascunho(formatarTelefone(membro.usuario.telefone));
    setPosicaoRascunho(membro.posicao);
  }

  function cancelarEdicaoDados() {
    setEditandoMembroId(null);
    setNomeRascunho("");
    setApelidoRascunho("");
    setTelefoneRascunho("");
  }

  async function salvarDadosMembro(e: FormEvent, membro: MembroItem) {
    e.preventDefault();
    const novoNome = nomeRascunho.trim();
    const novoApelido = apelidoRascunho.trim();
    const novoTelefone = telefoneRascunho.trim();

    if (novoNome.length < 2) {
      setErro("O nome deve ter pelo menos 2 caracteres.");
      setMensagem(null);
      return;
    }
    if (novoApelido.length < 2) {
      setErro("O apelido deve ter pelo menos 2 caracteres.");
      setMensagem(null);
      return;
    }
    if (novoTelefone.replace(/\D/g, "").length < 10) {
      setErro("Informe um telefone (WhatsApp) válido com DDD.");
      setMensagem(null);
      return;
    }

    if (salvandoIds[membro.id]) return;
    iniciarSalvamento(membro.id);
    setErro(null);
    setMensagem(null);

    try {
      const res = await fetch(`/api/membros/${membro.id}/dados`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: novoNome,
          apelido: novoApelido,
          telefone: novoTelefone,
          posicao: posicaoRascunho,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível atualizar os dados do membro.");
        return;
      }

      setMembros((prev) =>
        prev.map((item) => {
          if (item.id === membro.id) {
            return {
              ...item,
              apelido: data.apelido,
              posicao: data.posicao,
              usuario: {
                ...item.usuario,
                nome: data.nome,
                telefone: data.telefone,
              },
            };
          }
          if (item.usuario_id === membro.usuario_id) {
            return {
              ...item,
              usuario: {
                ...item.usuario,
                nome: data.nome,
                telefone: data.telefone,
              },
            };
          }
          return item;
        }),
      );
      cancelarEdicaoDados();
      setMensagem("Dados do membro atualizados.");
    } catch {
      setErro("Erro de conexão.");
    } finally {
      finalizarSalvamento(membro.id);
    }
  }

  async function executarInativarMembro() {
    if (!membroInativar) return;
    const alvo = membroInativar;
    if (salvandoIds[alvo.id]) return;
    iniciarSalvamento(alvo.id);
    setErro(null);
    setMensagem(null);

    try {
      const res = await fetch(`/api/membros/${alvo.id}/inativar`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível inativar o membro.");
        return;
      }
      setMembros((prev) => prev.filter((item) => item.id !== alvo.id));
      setMembroInativar(null);
      setMensagem(`${alvo.apelido} foi inativado neste grupo.`);
    } catch {
      setErro("Erro de conexão.");
    } finally {
      finalizarSalvamento(alvo.id);
    }
  }

  const fecharToast = useCallback(() => {
    setMensagem(null);
    setErro(null);
  }, []);

  return (
    <div className="space-y-6">
      <Toast
        mensagem={erro ?? mensagem}
        tipo={erro ? "erro" : "sucesso"}
        onFechar={fecharToast}
      />

      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
          Membros do grupo
        </h1>
        <p className="text-sm text-[#5a6270]">
          {podeEditar
            ? "Gerencie dados cadastrais, posição, estrelas, papéis (FISCAL/ADM) e senha temporária."
            : "Visualização de membros e estrelas para montagem dos times."}
        </p>
      </div>

      {senhaGerada && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Senha temporária gerada para ${senhaGerada.apelido}`}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#021849]/65 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-md rounded-2xl border border-amber-300 bg-white p-5 shadow-2xl dark:border-amber-400/40 dark:bg-[#0d1e3d]">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              Senha temporária gerada
            </p>
            <h2 className="mt-1 text-lg font-extrabold text-[#1a1a2e] dark:text-white">
              {senhaGerada.apelido}
            </h2>
            <p className="mt-1 text-xs text-[#5a6270] dark:text-[#9fb3d1]">
              Envie esta senha no WhatsApp do jogador. Ele precisará trocá-la no
              próximo login (validade de 24h).
            </p>

            <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-400/30 dark:bg-amber-950/30">
              <code className="select-all font-mono text-xl font-extrabold tracking-wider text-amber-950 dark:text-amber-100">
                {senhaGerada.senha}
              </code>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(senhaGerada.senha);
                    setErro(null);
                    setMensagem("Senha temporária copiada!");
                  } catch {
                    setErro("Não foi possível copiar a senha automaticamente.");
                  }
                }}
                className="inline-flex min-h-10 shrink-0 items-center rounded-xl border border-amber-400 bg-white px-3.5 py-2 text-xs font-bold text-amber-950 transition hover:bg-amber-100 dark:border-amber-400/50 dark:bg-[#071633] dark:text-amber-100"
              >
                Copiar
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              {(() => {
                const digitos = senhaGerada.telefone.replace(/\D/g, "");
                const foneWa = digitos.startsWith("55")
                  ? digitos
                  : `55${digitos}`;
                const textoWa = encodeURIComponent(
                  `Olá ${senhaGerada.apelido}! Sua senha temporária no Peneira FC é: ${senhaGerada.senha}\n\nAcesse: ${typeof window !== "undefined" ? `${window.location.origin}/login` : ""}`,
                );
                return (
                  <a
                    href={`https://wa.me/${foneWa}?text=${textoWa}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#25D366] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#1ebe5d]"
                  >
                    Enviar no WhatsApp
                  </a>
                );
              })()}
              <button
                type="button"
                onClick={() => setSenhaGerada(null)}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#e2e8f0] bg-white px-4 py-2 text-xs font-bold text-[#1a1a2e] transition hover:bg-[#f4f7fc] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#e2e8f0]"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5 dark:border-[#1e3a6e] dark:bg-[#0d1e3d]">
        {carregando ? (
          <AppLoader mensagem="Carregando membros..." />
        ) : membros.length === 0 ? (
          <p className="rounded-xl bg-[#f4f7fc] p-4 text-center text-sm text-[#5a6270] dark:bg-[#071633] dark:text-[#9fb3d1]">
            Nenhum membro ativo neste grupo ainda.
          </p>
        ) : (
          <>
            {mensalidadeAtiva && (
              <div className="mb-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setFiltroCobranca((prev) =>
                      prev === "mensalista" ? "todos" : "mensalista",
                    )
                  }
                  className={`rounded-2xl border p-3 text-left transition ${
                    filtroCobranca === "mensalista"
                      ? "border-emerald-500 bg-emerald-50/80 dark:border-emerald-400 dark:bg-emerald-950/40"
                      : "border-[#e2e8f0] bg-[#f8fafc] hover:border-[#cbd5e1] dark:border-[#1e3a6e] dark:bg-[#071633]"
                  }`}
                >
                  <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                    Mensalistas
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-[#1a1a2e] dark:text-[#f1f5f9]">
                    {contagemCobranca.mensalistas}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5a6270] dark:text-[#9fb3d1]">
                    {filtroCobranca === "mensalista"
                      ? "Filtrando · toque para limpar"
                      : "Toque para filtrar"}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setFiltroCobranca((prev) =>
                      prev === "avulso" ? "todos" : "avulso",
                    )
                  }
                  className={`rounded-2xl border p-3 text-left transition ${
                    filtroCobranca === "avulso"
                      ? "border-[#0066e6] bg-[#e8f4ff]/70 dark:border-[#38c6ff] dark:bg-[#0d224a]"
                      : "border-[#e2e8f0] bg-[#f8fafc] hover:border-[#cbd5e1] dark:border-[#1e3a6e] dark:bg-[#071633]"
                  }`}
                >
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#0066e6] dark:text-[#38c6ff]">
                    Avulsos
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-[#1a1a2e] dark:text-[#f1f5f9]">
                    {contagemCobranca.avulsos}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5a6270] dark:text-[#9fb3d1]">
                    {filtroCobranca === "avulso"
                      ? "Filtrando · toque para limpar"
                      : "Toque para filtrar"}
                  </p>
                </button>
              </div>
            )}

            <div className="mb-4 space-y-2.5 border-b border-[#f1f5f9] pb-4 dark:border-[#1e3a6e]">
              <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-[minmax(0,1fr)_auto]">
                <div className="relative">
                  <Search
                    size={16}
                    strokeWidth={2}
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#5a6270] dark:text-[#9fb3d1]"
                  />
                  <input
                    type="search"
                    value={buscaNome}
                    onChange={(e) => setBuscaNome(e.target.value)}
                    placeholder="Buscar por nome ou apelido..."
                    aria-label="Pesquisar membro por nome ou apelido"
                    className="min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] py-2 pr-10 pl-9 text-sm text-[#1a1a2e] placeholder:text-[#5a6270] outline-none transition-colors focus:border-[#0066e6] focus:bg-white [&::-webkit-search-cancel-button]:appearance-none dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#f1f5f9] dark:placeholder:text-[#9fb3d1] dark:focus:border-[#38c6ff]"
                  />
                  {buscaNome && (
                    <button
                      type="button"
                      onClick={() => setBuscaNome("")}
                      aria-label="Limpar busca por nome"
                      className="absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#5a6270] transition-colors hover:bg-[#e2e8f0]/60 hover:text-[#1a1a2e] dark:text-[#9fb3d1] dark:hover:bg-[#1e3a6e]/50 dark:hover:text-white"
                    >
                      <X size={15} strokeWidth={2} aria-hidden="true" />
                    </button>
                  )}
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                  {/* Ordenação antes dos filtros */}
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:flex sm:items-center">
                    <select
                      value={ordenarPor}
                      onChange={(e) => {
                        const novo = e.target.value as
                          | "nome"
                          | "estrelas"
                          | "status";
                        setOrdenarPor(novo);
                        setOrdemDirecao(novo === "estrelas" ? "desc" : "asc");
                      }}
                      aria-label="Ordenar membros por"
                      className="min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-2.5 py-2 text-xs font-semibold text-[#1a1a2e] outline-none transition-colors focus:border-[#0066e6] focus:bg-white sm:w-40 dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#f1f5f9] dark:focus:border-[#38c6ff]"
                    >
                      <option value="nome">Ordenar: Nome</option>
                      {podeVerEstrelas && (
                        <option value="estrelas">Ordenar: Estrelas</option>
                      )}
                      <option value="status">Ordenar: Status</option>
                    </select>

                    <button
                      type="button"
                      onClick={() =>
                        setOrdemDirecao((prev) =>
                          prev === "asc" ? "desc" : "asc",
                        )
                      }
                      aria-label={
                        ordemDirecao === "asc"
                          ? "Ordem crescente — tocar para inverter para decrescente"
                          : "Ordem decrescente — tocar para inverter para crescente"
                      }
                      title={
                        ordemDirecao === "asc"
                          ? "Ordem crescente (clique para decrescente)"
                          : "Ordem decrescente (clique para crescente)"
                      }
                      className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 py-2 text-xs font-bold text-[#1a1a2e] transition-colors hover:border-[#0066e6] hover:bg-white dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#f1f5f9] dark:hover:border-[#38c6ff]"
                    >
                      {ordemDirecao === "asc" ? (
                        <ArrowUpNarrowWide
                          size={15}
                          strokeWidth={2}
                          aria-hidden="true"
                          className="text-[#0066e6] dark:text-[#38c6ff]"
                        />
                      ) : (
                        <ArrowDownWideNarrow
                          size={15}
                          strokeWidth={2}
                          aria-hidden="true"
                          className="text-[#0066e6] dark:text-[#38c6ff]"
                        />
                      )}
                      <span>
                        {ordenarPor === "nome"
                          ? ordemDirecao === "asc"
                            ? "A–Z"
                            : "Z–A"
                          : ordenarPor === "estrelas"
                            ? ordemDirecao === "asc"
                              ? "1→5"
                              : "5→1"
                            : ordemDirecao === "asc"
                              ? "Cresc."
                              : "Decresc."}
                      </span>
                    </button>
                  </div>

                  {/* Filtros */}
                  <div
                    className={`grid gap-2.5 ${
                      podeVerEstrelas
                        ? "grid-cols-2 sm:flex sm:items-center"
                        : "grid-cols-1 sm:flex sm:items-center"
                    }`}
                  >
                    <select
                      value={filtroStatus}
                      onChange={(e) =>
                        setFiltroStatus(
                          e.target.value as
                            | "todos"
                            | "adm"
                            | "fiscal"
                            | "goleiro"
                            | "linha",
                        )
                      }
                      aria-label="Filtrar por status"
                      className="min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-2.5 py-2 text-xs font-semibold text-[#1a1a2e] outline-none transition-colors focus:border-[#0066e6] focus:bg-white sm:w-36 dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#f1f5f9] dark:focus:border-[#38c6ff]"
                    >
                      <option value="todos">Status: Todos</option>
                      <option value="adm">ADM</option>
                      <option value="fiscal">Fiscal</option>
                      <option value="goleiro">Goleiro</option>
                      <option value="linha">Linha</option>
                    </select>

                    {podeVerEstrelas && (
                      <select
                        value={filtroEstrelas}
                        onChange={(e) => setFiltroEstrelas(e.target.value)}
                        aria-label="Filtrar por estrelas"
                        className="min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-2.5 py-2 text-xs font-semibold text-[#1a1a2e] outline-none transition-colors focus:border-[#0066e6] focus:bg-white sm:w-36 dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#f1f5f9] dark:focus:border-[#38c6ff]"
                      >
                        <option value="todas">Estrelas: Todas</option>
                        <option value="5">5 ★</option>
                        <option value="4">4 ★</option>
                        <option value="3">3 ★</option>
                        <option value="2">2 ★</option>
                        <option value="1">1 ★</option>
                        <option value="sem_nota">Sem nota</option>
                      </select>
                    )}
                  </div>
                </div>
              </div>

              {temFiltroAtivo && (
                <div className="flex items-center justify-between text-xs text-[#5a6270] dark:text-[#9fb3d1]">
                  <span>
                    Exibindo {membrosFiltrados.length} de {membros.length} membros
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setBuscaNome("");
                      setFiltroCobranca("todos");
                      setFiltroStatus("todos");
                      setFiltroEstrelas("todas");
                    }}
                    className="font-semibold text-[#0066e6] hover:underline dark:text-[#38c6ff]"
                  >
                    Limpar filtros
                  </button>
                </div>
              )}
            </div>

            {membrosFiltrados.length === 0 ? (
              <p className="rounded-xl bg-[#f4f7fc] p-4 text-center text-sm text-[#5a6270] dark:bg-[#071633] dark:text-[#9fb3d1]">
                Nenhum membro encontrado para os filtros selecionados.
              </p>
            ) : (
              <ul className="divide-y divide-[#f1f5f9] dark:divide-[#1e3a6e]">
                {membrosFiltrados.map((m) => (
              <li
                key={m.id}
                className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-6"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="break-words font-bold text-[#1a1a2e]">
                      {m.usuario.nome}
                    </p>
                    {m.papel_adm && (
                      <span className="shrink-0 rounded-full bg-[#e8f4ff] px-2.5 py-0.5 text-xs font-bold text-[#0066e6]">
                        ADM
                      </span>
                    )}
                    {!m.papel_adm && m.papel_fiscal && (
                      <span className="shrink-0 rounded-full bg-[#e0ecff] px-2.5 py-0.5 text-xs font-bold text-[#021849] dark:bg-[#1a3363] dark:text-[#93c5fd]">
                        FISCAL
                      </span>
                    )}
                    {mensalidadeAtiva && m.tipo_cobranca === "mensalista" && (
                      <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        Mensalista
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[#5a6270]">
                    Apelido:{" "}
                    <span className="font-semibold text-[#1a1a2e]">
                      {m.apelido}
                    </span>{" "}
                    {m.usuario.telefone ? (
                      <> · {formatarTelefone(m.usuario.telefone)}</>
                    ) : null}
                  </p>

                  {podeEditar && editandoMembroId === m.id && (
                    <form
                      onSubmit={(e) => salvarDadosMembro(e, m)}
                      className="mt-2.5 mb-1 space-y-2.5 rounded-xl border border-[#cbd5e1] bg-[#f8fafc] p-3"
                    >
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#5a6270]">
                            Nome de cadastro
                          </label>
                          <input
                            type="text"
                            value={nomeRascunho}
                            onChange={(e) => setNomeRascunho(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Escape") cancelarEdicaoDados();
                            }}
                            minLength={2}
                            maxLength={120}
                            required
                            autoFocus
                            disabled={Boolean(salvandoIds[m.id])}
                            aria-label={`Nome de cadastro de ${m.apelido}`}
                            className="mt-1 min-h-10 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 py-1.5 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:ring-2 focus:ring-[#0066e6]/20 disabled:opacity-60"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#5a6270]">
                            Apelido no grupo
                          </label>
                          <input
                            type="text"
                            value={apelidoRascunho}
                            onChange={(e) => setApelidoRascunho(e.target.value)}
                            minLength={2}
                            maxLength={60}
                            required
                            disabled={Boolean(salvandoIds[m.id])}
                            aria-label={`Apelido de ${m.usuario.nome}`}
                            className="mt-1 min-h-10 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 py-1.5 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:ring-2 focus:ring-[#0066e6]/20 disabled:opacity-60"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#5a6270]">
                            Telefone (WhatsApp)
                          </label>
                          <input
                            type="tel"
                            inputMode="numeric"
                            value={telefoneRascunho}
                            onChange={(e) => setTelefoneRascunho(e.target.value)}
                            required
                            disabled={Boolean(salvandoIds[m.id])}
                            aria-label={`Telefone de ${m.apelido}`}
                            className="mt-1 min-h-10 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 py-1.5 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:ring-2 focus:ring-[#0066e6]/20 disabled:opacity-60"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#5a6270]">
                            Posição
                          </label>
                          <select
                            value={posicaoRascunho}
                            onChange={(e) =>
                              setPosicaoRascunho(
                                e.target.value as "linha" | "goleiro",
                              )
                            }
                            disabled={Boolean(salvandoIds[m.id])}
                            aria-label={`Posição de ${m.apelido}`}
                            className="mt-1 min-h-10 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 py-1.5 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:ring-2 focus:ring-[#0066e6]/20 disabled:opacity-60"
                          >
                            <option value="linha">Linha</option>
                            <option value="goleiro">Goleiro</option>
                          </select>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          disabled={Boolean(salvandoIds[m.id])}
                          className="inline-flex min-h-10 items-center rounded-xl bg-[#0066e6] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#0052bd] disabled:opacity-60"
                        >
                          {Boolean(salvandoIds[m.id]) ? "Salvando..." : "Salvar dados"}
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(salvandoIds[m.id])}
                          onClick={cancelarEdicaoDados}
                          className="inline-flex min-h-10 items-center rounded-xl border border-[#e2e8f0] bg-white px-3.5 py-2 text-xs font-semibold text-[#5a6270] transition hover:bg-[#f4f7fc] disabled:opacity-60"
                        >
                          Cancelar
                        </button>
                      </div>
                    </form>
                  )}
                  <div className="mt-1.5 flex flex-wrap items-center gap-3">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold transition ${
                        m.posicao === "goleiro"
                          ? "border-amber-300/80 bg-amber-100 text-amber-800 dark:border-amber-400/35 dark:bg-amber-500/20 dark:text-amber-300"
                          : "border-emerald-300/80 bg-emerald-100 text-emerald-800 dark:border-emerald-400/35 dark:bg-emerald-500/20 dark:text-emerald-300"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full ${
                          m.posicao === "goleiro"
                            ? "bg-amber-500 dark:bg-amber-400"
                            : "bg-emerald-500 dark:bg-emerald-400"
                        }`}
                      />
                      {m.posicao === "goleiro" ? "Goleiro" : "Linha"}
                    </span>
                    {(podeEditar || podeAdmin) && editandoMembroId !== m.id && (
                      <>
                        {podeEditar && (
                          <button
                            type="button"
                            disabled={Boolean(salvandoIds[m.id])}
                            onClick={() => iniciarEdicaoDados(m)}
                            className="tap-target text-xs font-bold text-[#0066e6] hover:underline disabled:opacity-60"
                          >
                            Editar dados
                          </button>
                        )}
                        {podeAdmin && (
                          <button
                            type="button"
                            disabled={Boolean(salvandoIds[m.id])}
                            onClick={() => setMembroInativar(m)}
                            className="tap-target text-xs font-semibold text-red-600 hover:underline disabled:opacity-60"
                          >
                            Inativar
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap lg:justify-end">
                  {mensalidadeAtiva && podeEditar && (
                    <button
                      type="button"
                      disabled={Boolean(salvandoIds[m.id])}
                      onClick={() => alternarTipoCobranca(m)}
                      className={`min-h-11 rounded-xl border px-3 py-2 text-xs font-semibold transition disabled:opacity-60 ${
                        m.tipo_cobranca === "mensalista"
                          ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                          : "border-[#cbd5e1] bg-[#f8fafc] text-[#1a1a2e] hover:border-[#0066e6] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#f1f5f9]"
                      }`}
                    >
                      {m.tipo_cobranca === "mensalista"
                        ? "Mensalista ✓"
                        : "Tornar mensalista"}
                    </button>
                  )}

                  {podeVerEstrelas &&
                    (m.posicao !== "goleiro" ? (
                      <div className="flex items-center gap-1.5 lg:w-[10.5rem] lg:justify-end">
                        <span className="text-xs text-[#5a6270]">
                          Estrelas:
                        </span>
                        {podeEditarEstrelas ? (
                          <select
                            aria-label={`Estrelas de ${m.apelido}`}
                            disabled={Boolean(salvandoIds[m.id])}
                            value={m.estrelas ?? ""}
                            onChange={(e) =>
                              alterarEstrelas(m.id, e.target.value)
                            }
                            className="min-h-11 w-[6.75rem] rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-2.5 py-2 text-xs font-semibold text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:bg-white"
                          >
                            <option value="">Sem nota</option>
                            <option value="1">1 ★</option>
                            <option value="2">2 ★★</option>
                            <option value="3">3 ★★★</option>
                            <option value="4">4 ★★★★</option>
                            <option value="5">5 ★★★★★</option>
                          </select>
                        ) : (
                          <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">
                            {m.estrelas ? `${m.estrelas} ★` : "Sem nota"}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div
                        aria-hidden="true"
                        className="hidden lg:block lg:w-[10.5rem]"
                      />
                    ))}

                  {(podeAlterarPapeis || podeAdmin) && (
                    <div
                      role="group"
                      aria-label={`Ações de ${m.apelido}`}
                      className="inline-flex w-full sm:w-auto flex-nowrap items-stretch divide-x divide-[#cbd5e1] overflow-hidden rounded-xl border border-[#cbd5e1] bg-[#f8fafc] dark:divide-[#1e3a6e] dark:border-[#1e3a6e] dark:bg-[#071633]"
                    >
                      {podeAlterarPapeis && !m.papel_adm && (
                        <button
                          type="button"
                          disabled={Boolean(salvandoIds[m.id])}
                          aria-pressed={m.papel_fiscal}
                          title={
                            m.papel_fiscal ? "Remover Fiscal" : "Tornar Fiscal"
                          }
                          onClick={() => alternarPapel(m, "papel_fiscal")}
                          className={`inline-flex min-h-10 flex-1 sm:flex-initial items-center justify-center gap-1 whitespace-nowrap px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-55 ${
                            m.papel_fiscal
                              ? "bg-[#e0ecff] text-[#021849] dark:bg-[#0066e6]/30 dark:text-white"
                              : "text-[#1a1a2e] hover:bg-[#f1f5f9] dark:text-[#f1f5f9] dark:hover:bg-[#132952]"
                          }`}
                        >
                          {m.papel_fiscal && (
                            <Check
                              size={13}
                              strokeWidth={2.5}
                              aria-hidden="true"
                            />
                          )}
                          <span>Fiscal</span>
                        </button>
                      )}

                      {podeAlterarPapeis && (
                        <button
                          type="button"
                          disabled={Boolean(salvandoIds[m.id])}
                          aria-pressed={m.papel_adm}
                          title={m.papel_adm ? "Remover Admin" : "Tornar Admin"}
                          onClick={() => alternarPapel(m, "papel_adm")}
                          className={`inline-flex min-h-10 flex-1 sm:flex-initial items-center justify-center gap-1 whitespace-nowrap px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-55 ${
                            m.papel_adm
                              ? "bg-[#e8f4ff] text-[#0066e6] dark:bg-[#0066e6]/30 dark:text-[#7cc4ff]"
                              : "text-[#1a1a2e] hover:bg-[#f1f5f9] dark:text-[#f1f5f9] dark:hover:bg-[#132952]"
                          }`}
                        >
                          {m.papel_adm && (
                            <Check
                              size={13}
                              strokeWidth={2.5}
                              aria-hidden="true"
                            />
                          )}
                          <span>Admin</span>
                        </button>
                      )}

                      {podeAdmin && (
                        <button
                          type="button"
                          disabled={Boolean(salvandoIds[m.id])}
                          title="Resetar senha"
                          onClick={() => resetarSenha(m)}
                          className="inline-flex min-h-10 flex-1 sm:flex-initial items-center justify-center whitespace-nowrap px-2.5 py-1.5 text-xs font-semibold text-[#5a6270] transition-colors hover:bg-[#f1f5f9] hover:text-[#1a1a2e] disabled:opacity-55 dark:text-[#cbd5e1] dark:hover:bg-[#132952] dark:hover:text-white"
                        >
                          Reset Senha
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      <ConfirmDialog
        aberto={Boolean(membroInativar)}
        titulo="Inativar membro no grupo?"
        descricao={
          membroInativar
            ? `${membroInativar.apelido} (${membroInativar.usuario.nome}) deixará de aparecer como membro ativo deste grupo e perderá eventuais papéis de ADM/Fiscal. O histórico de partidas será preservado.`
            : ""
        }
        labelConfirmar="Inativar membro"
        variante="destrutivo"
        processando={Object.keys(salvandoIds).length > 0}
        onCancelar={() => setMembroInativar(null)}
        onConfirmar={() => void executarInativarMembro()}
      />
    </div>
  );
}
