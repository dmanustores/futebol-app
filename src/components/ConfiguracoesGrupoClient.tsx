"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AppLoader } from "@/src/components/AppLoader";
import { ConfirmDialog } from "@/src/components/ConfirmDialog";
import { corHexEhClara, type CorColete } from "@/src/domain/coletes";
import {
  WHATSAPP_EVENTOS_PADRAO,
  WHATSAPP_MENSAGENS_PADRAO,
  type GrupoConfigDados,
  type WhatsappEventosAtivosConfig,
  type WhatsappMensagensConfig,
} from "@/src/schemas/grupos";
import {
  GRUPO_FORM_INICIAL,
  GrupoDadosFields,
  type GrupoFormValores,
} from "@/src/components/GrupoDadosFields";
import { WhatsappBotConfigCard } from "@/src/components/WhatsappBotConfigCard";

interface GrupoItem {
  id: string;
  nome: string;
  papel_adm: boolean;
  config?: GrupoConfigDados;
}

const CORES_SUGERIDAS = [
  "#eab308",
  "#dc2626",
  "#18181b",
  "#2563eb",
  "#ea580c",
  "#16a34a",
  "#ffffff",
  "#7c3aed",
  "#db2777",
  "#06b6d4",
];

type AbaConfig = "geral" | "coletes" | "bot";

function resolverAbaInicial(param: string | null): AbaConfig {
  if (param === "coletes" || param === "bot") return param;
  return "geral";
}

export function ConfiguracoesGrupoClient() {
  const searchParams = useSearchParams();
  const grupoParam = searchParams.get("grupoId");
  const abaParam = searchParams.get("aba");

  const [abaAtiva, setAbaAtiva] = useState<AbaConfig>(() =>
    resolverAbaInicial(abaParam),
  );
  const [grupos, setGrupos] = useState<GrupoItem[]>([]);
  const [grupoId, setGrupoId] = useState<string>(grupoParam ?? "");
  const [grupoCarregadoId, setGrupoCarregadoId] = useState<string>("");
  const [form, setForm] = useState<GrupoFormValores>(GRUPO_FORM_INICIAL);
  const [podeEditar, setPodeEditar] = useState(false);

  // Coletes / cores dos times
  const [coletes, setColetes] = useState<CorColete[]>([]);
  const [podeGerenciarColetes, setPodeGerenciarColetes] = useState(false);
  const [podeExcluirColetes, setPodeExcluirColetes] = useState(false);

  // Regra de convidados (ADM e Fiscal podem ajustar a qualquer momento)
  const [podeConfigurarConvidados, setPodeConfigurarConvidados] =
    useState(false);
  const [convidadosAtivo, setConvidadosAtivo] = useState(true);
  const [convidadosLimite, setConvidadosLimite] = useState<number | null>(null);
  const [salvandoConvidados, setSalvandoConvidados] = useState(false);
  const [msgConvidados, setMsgConvidados] = useState<string | null>(null);
  const [erroConvidados, setErroConvidados] = useState<string | null>(null);

  const [novoNome, setNovoNome] = useState("");
  const [novaCorHex, setNovaCorHex] = useState("#2563eb");
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editNome, setEditNome] = useState("");
  const [editCorHex, setEditCorHex] = useState("#2563eb");
  const [editAtivo, setEditAtivo] = useState(true);
  const [salvandoColete, setSalvandoColete] = useState(false);
  const [coleteExcluir, setColeteExcluir] = useState<CorColete | null>(null);
  const [msgColete, setMsgColete] = useState<string | null>(null);
  const [erroColete, setErroColete] = useState<string | null>(null);

  // Bot de WhatsApp (Baileys)
  const [whatsappServidorConfigurado, setWhatsappServidorConfigurado] =
    useState(false);
  const [whatsappBotAtivo, setWhatsappBotAtivo] = useState(false);
  const [whatsappComandosAtivos, setWhatsappComandosAtivos] = useState(true);
  const [whatsappGrupoJid, setWhatsappGrupoJid] = useState("");
  const [whatsappMensagens, setWhatsappMensagens] =
    useState<WhatsappMensagensConfig>({ ...WHATSAPP_MENSAGENS_PADRAO });
  const [whatsappEventos, setWhatsappEventos] =
    useState<WhatsappEventosAtivosConfig>({ ...WHATSAPP_EVENTOS_PADRAO });

  const [carregandoGrupos, setCarregandoGrupos] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregandoConfig = Boolean(grupoId) && grupoCarregadoId !== grupoId;

  useEffect(() => {
    let ativo = true;
    fetch("/api/grupos")
      .then((r) => r.json())
      .then((data) => {
        if (!ativo) return;
        const lista: GrupoItem[] = data.grupos ?? [];
        setGrupos(lista);
        setGrupoId((atual) => {
          if (atual && lista.some((g) => g.id === atual)) return atual;
          return lista[0]?.id ?? "";
        });
      })
      .catch(() => {
        if (ativo) setErro("Erro ao carregar grupos.");
      })
      .finally(() => {
        if (ativo) setCarregandoGrupos(false);
      });

    return () => {
      ativo = false;
    };
  }, []);

  useEffect(() => {
    if (!grupoId) return;
    let ativo = true;

    fetch(`/api/grupos/${grupoId}/config`)
      .then(async (res) => {
        const data = await res.json();
        if (!ativo) return;
        if (!res.ok) {
          setErro(data.erro || "Erro ao carregar dados do grupo.");
          return;
        }
        const g = data.grupo;
        setForm({
          nome: g.nome ?? "",
          chave_pix: g.config?.chave_pix ?? "",
          dia_jogo: g.config?.dia_jogo ?? null,
          hora_jogo: g.config?.hora_jogo ?? "",
          local_nome: g.config?.local_nome ?? "",
          local_url: g.config?.local_url ?? "",
          local_lat: g.config?.local_lat ?? null,
          local_lng: g.config?.local_lng ?? null,
          tempo_partida_minutos: g.config?.tempo_partida_minutos ?? 10,
          limite_gols:
            g.config?.limite_gols === undefined ? 2 : g.config.limite_gols,
          regra_empate: g.config?.regra_empate ?? "sai_quem_estava_ganhando",
          jogadores_linha_por_time: g.config?.jogadores_linha_por_time ?? 4,
          vagas_suplentes: g.config?.vagas_suplentes ?? 5,
        });
        setPodeEditar(Boolean(data.permissoes?.podeEditar));
        setPodeGerenciarColetes(
          Boolean(data.permissoes?.podeGerenciarColetes),
        );
        setPodeExcluirColetes(Boolean(data.permissoes?.podeExcluirColetes));
        setPodeConfigurarConvidados(
          Boolean(data.permissoes?.podeConfigurarConvidados),
        );
        setConvidadosAtivo(
          typeof g.config?.convidados_ativo === "boolean"
            ? g.config.convidados_ativo
            : true,
        );
        setConvidadosLimite(
          typeof g.config?.convidados_limite_por_membro === "number"
            ? g.config.convidados_limite_por_membro
            : null,
        );
        setMsgConvidados(null);
        setErroConvidados(null);
        setColetes(Array.isArray(data.coletes) ? data.coletes : []);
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
        setWhatsappEventos({
          ...WHATSAPP_EVENTOS_PADRAO,
          ...(g.config?.whatsapp_eventos ?? {}),
        });
        setEditandoId(null);
        setMsgColete(null);
        setErroColete(null);
      })
      .catch(() => {
        if (ativo) setErro("Erro de conexão.");
      })
      .finally(() => {
        if (ativo) setGrupoCarregadoId(grupoId);
      });

    return () => {
      ativo = false;
    };
  }, [grupoId]);

  async function salvarConfigGrupo() {
    if (!grupoId || !podeEditar) return;

    setErro(null);
    setMensagem(null);
    setSalvando(true);

    try {
      const res = await fetch(`/api/grupos/${grupoId}/config`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          convidados_ativo: convidadosAtivo,
          convidados_limite_por_membro: convidadosLimite,
          whatsapp_bot_ativo: whatsappBotAtivo,
          whatsapp_comandos_ativos: whatsappComandosAtivos,
          whatsapp_grupo_jid: whatsappGrupoJid,
          whatsapp_mensagens: whatsappMensagens,
          whatsapp_eventos: whatsappEventos,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível salvar os dados do grupo.");
        return;
      }

      setGrupos((prev) =>
        prev.map((g) =>
          g.id === grupoId ? { ...g, nome: data.grupo.nome } : g,
        ),
      );
      setMensagem("Dados do grupo atualizados com sucesso!");
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setSalvando(false);
    }
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    await salvarConfigGrupo();
  }

  async function adicionarColete(e: React.FormEvent) {
    e.preventDefault();
    if (!grupoId || !podeGerenciarColetes) return;
    const nomeLimpo = novoNome.trim();
    if (nomeLimpo.length < 2) {
      setErroColete("Informe o nome da cor (mínimo 2 caracteres).");
      return;
    }

    setErroColete(null);
    setMsgColete(null);
    setSalvandoColete(true);

    try {
      const res = await fetch(`/api/grupos/${grupoId}/coletes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: nomeLimpo,
          cor_hex: novaCorHex,
          ativo: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErroColete(data.erro || "Não foi possível adicionar a cor.");
        return;
      }
      setColetes(data.coletes ?? []);
      setNovoNome("");
      setMsgColete(`Cor "${nomeLimpo}" cadastrada com sucesso!`);
    } catch {
      setErroColete("Erro de conexão.");
    } finally {
      setSalvandoColete(false);
    }
  }

  function iniciarEdicaoColete(c: CorColete) {
    setErroColete(null);
    setMsgColete(null);
    setEditandoId(c.id);
    setEditNome(c.nome);
    setEditCorHex(c.cor_hex);
    setEditAtivo(c.ativo);
  }

  async function salvarEdicaoColete(
    id: string,
    payload: { nome: string; cor_hex: string; ativo: boolean },
  ) {
    if (!grupoId || !podeGerenciarColetes) return;
    setErroColete(null);
    setMsgColete(null);
    setSalvandoColete(true);

    try {
      const res = await fetch(`/api/grupos/${grupoId}/coletes`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...payload }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErroColete(data.erro || "Não foi possível atualizar a cor.");
        return;
      }
      setColetes(data.coletes ?? []);
      setEditandoId(null);
      setMsgColete("Cadastro de cor atualizado!");
    } catch {
      setErroColete("Erro de conexão.");
    } finally {
      setSalvandoColete(false);
    }
  }

  function excluirColete(c: CorColete) {
    if (!grupoId || !podeExcluirColetes) return;
    setColeteExcluir(c);
  }

  async function executarExcluirColete(c: CorColete) {
    if (!grupoId || !podeExcluirColetes) return;

    setErroColete(null);
    setMsgColete(null);
    setSalvandoColete(true);

    try {
      const res = await fetch(`/api/grupos/${grupoId}/coletes`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: c.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErroColete(data.erro || "Não foi possível excluir a cor.");
        return;
      }
      setColetes(data.coletes ?? []);
      if (editandoId === c.id) setEditandoId(null);
      setColeteExcluir(null);
      setMsgColete(`Cor "${c.nome}" excluída.`);
    } catch {
      setErroColete("Erro de conexão.");
    } finally {
      setSalvandoColete(false);
    }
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
          convidados_limite_por_membro: convidadosLimite,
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

  return (
    <div className="space-y-6">
      <ConfirmDialog
        aberto={coleteExcluir !== null}
        titulo={`Excluir a cor "${coleteExcluir?.nome ?? ""}"?`}
        descricao="Esta cor será removida do cadastro de coletes do grupo."
        labelConfirmar="Sim, excluir cor"
        variante="destrutivo"
        processando={salvandoColete}
        onCancelar={() => setColeteExcluir(null)}
        onConfirmar={() => {
          if (coleteExcluir) return executarExcluirColete(coleteExcluir);
        }}
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
            Configurações do Grupo
          </h1>
          <p className="mt-1 text-sm text-[#5a6270]">
            Organize dados gerais, regras das partidas, cores de coletes e bot
            de WhatsApp.
          </p>
        </div>

        {grupos.length > 1 && (
          <select
            value={grupoId}
            onChange={(e) => {
              setErro(null);
              setMensagem(null);
              setGrupoId(e.target.value);
            }}
            className="w-full rounded-xl border border-[#cbd5e1] bg-white px-3.5 py-2.5 text-sm font-medium text-[#1a1a2e] outline-none focus:border-[#0066e6] sm:w-auto"
          >
            {grupos.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nome}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Sub-abas de Configurações do Grupo */}
      {(() => {
        const abaEfetiva: AbaConfig =
          abaAtiva === "bot" && !podeEditar ? "geral" : abaAtiva;
        const abas: Array<{ id: AbaConfig; label: string }> = [
          { id: "geral", label: "Geral e Regras" },
          { id: "coletes", label: "Cores de Coletes" },
          ...(podeEditar ? [{ id: "bot" as const, label: "Bot WhatsApp" }] : []),
        ];

        return (
          <>
            <div
              role="tablist"
              aria-label="Seções de configurações do grupo"
              className="no-scrollbar flex gap-2 overflow-x-auto pb-1"
            >
              {abas.map((aba) => {
                const selecionada = abaEfetiva === aba.id;
                return (
                  <button
                    key={aba.id}
                    type="button"
                    role="tab"
                    aria-selected={selecionada}
                    onClick={() => setAbaAtiva(aba.id)}
                    className={`min-h-11 shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
                      selecionada
                        ? "bg-[#021849] text-white shadow-xs"
                        : "border border-[#e2e8f0] bg-white text-[#5a6270] hover:border-[#cbd5e1] hover:text-[#1a1a2e]"
                    }`}
                  >
                    {aba.label}
                  </button>
                );
              })}
            </div>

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
            ) : (
              <>
                {abaEfetiva === "geral" && (
                  <>
                    <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
                      <form onSubmit={salvar} className="space-y-4">
                        {!podeEditar && (
                          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
                            Apenas administradores do grupo podem alterar os
                            dados gerais. Como FISCAL, você pode ajustar a regra
                            de convidados abaixo e as cores de coletes na aba
                            seguinte.
                          </p>
                        )}

                        <GrupoDadosFields
                          valores={form}
                          onChange={setForm}
                          disabled={!podeEditar || salvando}
                          idPrefixo="gestao-config"
                        />

                        {podeEditar && (
                          <div className="flex justify-end pt-2">
                            <button
                              type="submit"
                              disabled={salvando}
                              className="min-h-11 w-full rounded-xl bg-[#0066e6] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60 sm:w-auto"
                            >
                              {salvando
                                ? "Salvando..."
                                : "Salvar configurações"}
                            </button>
                          </div>
                        )}
                      </form>
                    </section>

                    {/* Regra de convidados (ADM e Fiscal podem alterar a qualquer momento) */}
                    <section className="space-y-4 rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
                      <div>
                        <h2 className="text-base font-extrabold tracking-tight text-[#1a1a2e]">
                          Regra de convidados (fila de suplentes)
                        </h2>
                        <p className="mt-0.5 text-xs text-[#5a6270]">
                          Defina se membros ativos podem adicionar convidados na
                          fila de suplentes e o limite por membro. Convidados
                          ficam atrás dos membros do grupo e têm pagamento
                          obrigatório via Pix caso subam para titular. ADM e
                          FISCAL podem ajustar a qualquer momento.
                        </p>
                      </div>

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

                      <div className="space-y-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3.5">
                        <label className="flex cursor-pointer items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-[#1a1a2e]">
                              Permitir convidados na lista
                            </p>
                            <p className="text-xs text-[#5a6270]">
                              {convidadosAtivo
                                ? "Membros ativos podem adicionar convidados na fila de suplentes."
                                : "Novos convidados estão bloqueados neste grupo."}
                            </p>
                          </div>
                          <input
                            type="checkbox"
                            checked={convidadosAtivo}
                            disabled={
                              !podeConfigurarConvidados || salvandoConvidados
                            }
                            onChange={(e) =>
                              setConvidadosAtivo(e.target.checked)
                            }
                            className="h-5 w-5 accent-[#0066e6]"
                          />
                        </label>

                        {convidadosAtivo && (
                          <div className="border-t border-[#e2e8f0] pt-3">
                            <label
                              htmlFor="config-limite-convidados"
                              className="block text-xs font-bold text-[#1a1a2e]"
                            >
                              Limite de convidados por membro (por jogo)
                            </label>
                            <select
                              id="config-limite-convidados"
                              value={
                                convidadosLimite === null
                                  ? ""
                                  : String(convidadosLimite)
                              }
                              disabled={
                                !podeConfigurarConvidados || salvandoConvidados
                              }
                              onChange={(e) =>
                                setConvidadosLimite(
                                  e.target.value === ""
                                    ? null
                                    : Number(e.target.value),
                                )
                              }
                              className="mt-1.5 w-full rounded-xl border border-[#cbd5e1] bg-white px-3.5 py-2 text-sm font-medium text-[#1a1a2e] outline-none focus:border-[#0066e6] sm:max-w-xs"
                            >
                              <option value="">
                                Livre (sem limite por membro)
                              </option>
                              <option value="1">
                                Máximo 1 convidado por membro
                              </option>
                              <option value="2">
                                Máximo 2 convidados por membro
                              </option>
                              <option value="3">
                                Máximo 3 convidados por membro
                              </option>
                              <option value="4">
                                Máximo 4 convidados por membro
                              </option>
                              <option value="5">
                                Máximo 5 convidados por membro
                              </option>
                            </select>
                          </div>
                        )}

                        {podeConfigurarConvidados && (
                          <div className="pt-1">
                            <button
                              type="button"
                              disabled={salvandoConvidados}
                              onClick={salvarRegraConvidados}
                              className="inline-flex min-h-11 items-center rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
                            >
                              {salvandoConvidados
                                ? "Salvando..."
                                : "Salvar regra de convidados"}
                            </button>
                          </div>
                        )}
                      </div>
                    </section>
                  </>
                )}

                {abaEfetiva === "coletes" && (
                  <section className="space-y-4 rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
                    <div>
                      <h2 className="text-base font-extrabold tracking-tight text-[#1a1a2e]">
                        Cores de coletes (nomes dos times)
                      </h2>
                      <p className="mt-0.5 text-xs text-[#5a6270]">
                        Cadastre as cores disponíveis para selecionar antes de
                        iniciar uma partida.{" "}
                        {podeExcluirColetes
                          ? "ADM pode incluir, alterar e excluir."
                          : "ADM e FISCAL podem incluir e alterar; exclusão apenas por ADM."}
                      </p>
                    </div>

                    {msgColete && (
                      <div className="rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-3.5 py-2 text-xs font-semibold text-[#0066e6]">
                        {msgColete}
                      </div>
                    )}
                    {erroColete && (
                      <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700">
                        {erroColete}
                      </div>
                    )}

                    {/* Formulário para incluir nova cor */}
                    {podeGerenciarColetes && (
                      <form
                        onSubmit={adicionarColete}
                        className="space-y-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3.5"
                      >
                        <p className="text-xs font-bold text-[#1a1a2e]">
                          Incluir nova cor de colete
                        </p>
                        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                          <div className="flex flex-1 items-center gap-2">
                            <input
                              type="color"
                              aria-label="Selecionar cor"
                              value={novaCorHex}
                              onChange={(e) => setNovaCorHex(e.target.value)}
                              disabled={salvandoColete}
                              className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-[#cbd5e1] bg-white p-1"
                            />
                            <input
                              type="text"
                              placeholder="Ex.: Branco, Roxo, Rosa..."
                              maxLength={30}
                              value={novoNome}
                              onChange={(e) => setNovoNome(e.target.value)}
                              disabled={salvandoColete}
                              className="h-10 min-w-0 flex-1 rounded-xl border border-[#cbd5e1] bg-white px-3 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={
                              salvandoColete || novoNome.trim().length < 2
                            }
                            className="min-h-11 w-full shrink-0 rounded-xl bg-[#0066e6] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-50 sm:w-auto"
                          >
                            + Adicionar cor
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="mr-1 text-xs font-medium text-[#5a6270]">
                            Atalhos:
                          </span>
                          {CORES_SUGERIDAS.map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              aria-label={`Usar cor ${hex}`}
                              onClick={() => setNovaCorHex(hex)}
                              className="flex h-11 w-11 items-center justify-center rounded-full transition hover:bg-[#e2e8f0]/60"
                            >
                              <span
                                style={{ backgroundColor: hex }}
                                className={`h-6 w-6 rounded-full border transition ${
                                  novaCorHex.toLowerCase() === hex
                                    ? "scale-110 border-[#021849] ring-2 ring-[#0066e6]/40"
                                    : "border-[#cbd5e1]"
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                      </form>
                    )}

                    {/* Lista de cores cadastradas */}
                    {coletes.length === 0 ? (
                      <p className="text-xs text-[#5a6270]">
                        Nenhuma cor cadastrada ainda.
                      </p>
                    ) : (
                      <ul className="divide-y divide-[#f1f5f9] rounded-xl border border-[#e2e8f0]">
                        {coletes.map((c) => {
                          const emEdicao = editandoId === c.id;
                          const clara = corHexEhClara(c.cor_hex);

                          if (emEdicao) {
                            return (
                              <li
                                key={c.id}
                                className="space-y-3 bg-[#f8fafc] p-3.5"
                              >
                                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                                  <div className="flex flex-1 items-center gap-2">
                                    <input
                                      type="color"
                                      aria-label="Editar cor"
                                      value={editCorHex}
                                      onChange={(e) =>
                                        setEditCorHex(e.target.value)
                                      }
                                      disabled={salvandoColete}
                                      className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-[#cbd5e1] bg-white p-1"
                                    />
                                    <input
                                      type="text"
                                      maxLength={30}
                                      value={editNome}
                                      onChange={(e) =>
                                        setEditNome(e.target.value)
                                      }
                                      disabled={salvandoColete}
                                      className="h-10 min-w-0 flex-1 rounded-xl border border-[#cbd5e1] bg-white px-3 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                                    />
                                  </div>
                                  <label className="flex items-center gap-2 text-xs font-semibold text-[#1a1a2e]">
                                    <input
                                      type="checkbox"
                                      checked={editAtivo}
                                      onChange={(e) =>
                                        setEditAtivo(e.target.checked)
                                      }
                                      disabled={salvandoColete}
                                    />
                                    Ativa
                                  </label>
                                </div>
                                <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
                                  <button
                                    type="button"
                                    onClick={() => setEditandoId(null)}
                                    disabled={salvandoColete}
                                    className="min-h-11 rounded-xl border border-[#cbd5e1] bg-white px-3.5 text-xs font-semibold text-[#5a6270] hover:bg-[#f1f5f9]"
                                  >
                                    Cancelar
                                  </button>
                                  <button
                                    type="button"
                                    disabled={
                                      salvandoColete ||
                                      editNome.trim().length < 2
                                    }
                                    onClick={() =>
                                      salvarEdicaoColete(c.id, {
                                        nome: editNome.trim(),
                                        cor_hex: editCorHex,
                                        ativo: editAtivo,
                                      })
                                    }
                                    className="min-h-11 rounded-xl bg-[#0066e6] px-4 text-xs font-bold text-white hover:bg-[#0052bd] disabled:opacity-50"
                                  >
                                    Salvar
                                  </button>
                                </div>
                              </li>
                            );
                          }

                          return (
                            <li
                              key={c.id}
                              className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <span
                                  style={{
                                    backgroundColor: c.cor_hex,
                                    color: clara ? "#1a1a2e" : "#ffffff",
                                    borderColor: clara
                                      ? "rgba(26,26,46,0.2)"
                                      : "transparent",
                                  }}
                                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-xs font-extrabold shadow-xs"
                                >
                                  {c.nome.slice(0, 2).toUpperCase()}
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-bold text-[#1a1a2e]">
                                    Time {c.nome}
                                  </p>
                                  <span
                                    className={`inline-block rounded-full px-2 py-0.5 text-xs font-bold uppercase ${
                                      c.ativo
                                        ? "bg-[#e8f4ff] text-[#0066e6]"
                                        : "bg-[#f1f5f9] text-[#5a6270]"
                                    }`}
                                  >
                                    {c.ativo ? "Ativa" : "Inativa"}
                                  </span>
                                </div>
                              </div>

                              {podeGerenciarColetes && (
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={salvandoColete}
                                    onClick={() =>
                                      salvarEdicaoColete(c.id, {
                                        nome: c.nome,
                                        cor_hex: c.cor_hex,
                                        ativo: !c.ativo,
                                      })
                                    }
                                    className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-[#cbd5e1] bg-white px-3 py-2 text-xs font-semibold text-[#1a1a2e] transition hover:bg-[#f8fafc] sm:flex-none"
                                  >
                                    {c.ativo ? "Desativar" : "Ativar"}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={salvandoColete}
                                    onClick={() => iniciarEdicaoColete(c)}
                                    className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-[#cbd5e1] bg-white px-3 py-2 text-xs font-semibold text-[#1a1a2e] transition hover:bg-[#f8fafc] sm:flex-none"
                                  >
                                    Editar
                                  </button>
                                  {podeExcluirColetes && (
                                    <button
                                      type="button"
                                      disabled={salvandoColete}
                                      onClick={() => excluirColete(c)}
                                      className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 sm:flex-none"
                                    >
                                      Excluir
                                    </button>
                                  )}
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                )}

                {abaEfetiva === "bot" && podeEditar && (
                  <WhatsappBotConfigCard
                    grupoId={grupoId}
                    servidorConfigurado={whatsappServidorConfigurado}
                    botAtivo={whatsappBotAtivo}
                    onBotAtivoChange={setWhatsappBotAtivo}
                    comandosAtivos={whatsappComandosAtivos}
                    onComandosAtivosChange={setWhatsappComandosAtivos}
                    grupoJid={whatsappGrupoJid}
                    onGrupoJidChange={setWhatsappGrupoJid}
                    mensagens={whatsappMensagens}
                    onMensagensChange={setWhatsappMensagens}
                    eventos={whatsappEventos}
                    onEventosChange={setWhatsappEventos}
                    salvando={salvando}
                    onSalvarBot={salvarConfigGrupo}
                  />
                )}
              </>
            )}
          </>
        );
      })()}
    </div>
  );
}
