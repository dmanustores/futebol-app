"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { formatarDataHoraFuso } from "@/src/domain/tempo";
import { prepararComprovanteParaUpload } from "@/src/lib/comprimir-imagem";
import { Toast } from "@/src/components/Toast";

interface GrupoItem {
  id: string;
  nome: string;
}

interface JogoAtualResponse {
  grupo: { id: string; nome: string; fuso: string; chave_pix?: string };
  jogo: {
    id: string;
    data_hora: string;
    valor: number;
    status: string;
    abertura_prevista: string;
    prazo_pagamento_padrao: string;
    titulares: number;
    suplentes: number;
  } | null;
  membro: {
    id: string;
    apelido: string;
    posicao: "linha" | "goleiro";
  } | null;
  minhaInscricao: {
    id: string;
    tipo: "titular" | "suplente";
    ordem: number;
    posicao: "linha" | "goleiro";
    forma_pagamento: "pix" | "dinheiro" | "cartao";
    status_pagamento: "pendente" | "pago" | "local" | "contestado";
    prazo_pagamento: string | null;
    promovido_em?: string | null;
    com_advertencia?: boolean;
  } | null;
  ultimoPagamento?: {
    id: string;
    valor: number;
    codigo_transacao: string;
    data_hora_pix: string;
    contestado: boolean;
    motivo_contestacao: string | null;
    estornado: boolean;
  } | null;
  permissoes: {
    podeLiberar: boolean;
    podeInscrever: boolean;
    podeCancelar?: boolean;
    podeTrocarForma?: boolean;
  };
}

const OPCOES_PAGAMENTO: Array<{
  valor: "pix" | "dinheiro" | "cartao";
  titulo: string;
  descricao: string;
}> = [
  {
    valor: "pix",
    titulo: "Pix",
    descricao: "Enviar comprovante até o prazo de pagamento",
  },
  {
    valor: "dinheiro",
    titulo: "Dinheiro no local",
    descricao: "Confirmado automaticamente para pagar na hora",
  },
  {
    valor: "cartao",
    titulo: "Cartão no local",
    descricao: "Confirmado automaticamente para pagar na hora",
  },
];

function dataHoraLocalAtual(): string {
  const agora = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${agora.getFullYear()}-${pad(agora.getMonth() + 1)}-${pad(agora.getDate())}T${pad(agora.getHours())}:${pad(agora.getMinutes())}`;
}

export function MinhaInscricaoClient() {
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");

  const [grupos, setGrupos] = useState<GrupoItem[]>([]);
  const [grupoId, setGrupoId] = useState("");
  const [dados, setDados] = useState<JogoAtualResponse | null>(null);
  const [formaPagamento, setFormaPagamento] = useState<
    "pix" | "dinheiro" | "cartao"
  >("pix");
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);

  // Campos de comprovante Pix
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [codigoTransacao, setCodigoTransacao] = useState("");
  const [dataHoraPix, setDataHoraPix] = useState(() => dataHoraLocalAtual());
  const [enviandoComprovante, setEnviandoComprovante] = useState(false);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTipo, setToastTipo] = useState<"sucesso" | "erro">("sucesso");

  const fecharToast = useCallback(() => setToastMsg(null), []);

  const carregar = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/grupos/${id}/jogo-atual`);
      const json = (await res.json()) as JogoAtualResponse & { erro?: string };
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível carregar o jogo.");
        return;
      }
      setDados(json);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    let ativo = true;
    fetch("/api/grupos")
      .then((r) => r.json())
      .then((data) => {
        if (!ativo) return;
        const lista = (data.grupos ?? []) as GrupoItem[];
        setGrupos(lista);
        if (lista.length > 0) {
          const inicial =
            lista.find((g) => g.id === grupoIdQuery)?.id ?? lista[0].id;
          setGrupoId(inicial);
        } else {
          setCarregando(false);
        }
      })
      .catch(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [grupoIdQuery]);

  useEffect(() => {
    if (!grupoId) return;
    let ativo = true;
    (async () => {
      await carregar(grupoId);
      if (!ativo) return;
    })();
    return () => {
      ativo = false;
    };
  }, [grupoId, carregar]);

  async function confirmarInscricao() {
    if (!dados?.jogo?.id) return;
    setEnviando(true);
    try {
      const res = await fetch(`/api/jogos/${dados.jogo.id}/inscricoes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ forma_pagamento: formaPagamento }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível concluir sua inscrição.");
        await carregar(grupoId);
        return;
      }
      const rotulo =
        json.inscricao?.tipo === "titular"
          ? `Inscrito como Titular #${json.inscricao.ordem}!`
          : `Inscrito como Suplente #${json.inscricao?.ordem}!`;
      setToastTipo("sucesso");
      setToastMsg(rotulo);
      await carregar(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setEnviando(false);
    }
  }

  async function liberarLista() {
    if (!dados?.jogo?.id) return;
    setEnviando(true);
    try {
      const res = await fetch(`/api/jogos/${dados.jogo.id}/liberar`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível liberar a lista.");
        return;
      }
      setToastTipo("sucesso");
      setToastMsg("Lista liberada!");
      await carregar(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setEnviando(false);
    }
  }

  async function cancelarInscricao() {
    if (!dados?.jogo?.id) return;
    if (!window.confirm("Tem certeza que deseja cancelar sua inscrição?")) {
      return;
    }
    setEnviando(true);
    try {
      const res = await fetch(`/api/jogos/${dados.jogo.id}/inscricoes/minha`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível cancelar sua inscrição.");
        return;
      }
      setToastTipo("sucesso");
      setToastMsg("Inscrição cancelada.");
      await carregar(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setEnviando(false);
    }
  }

  async function trocarFormaPagamento(novaForma: "pix" | "dinheiro" | "cartao") {
    if (!dados?.minhaInscricao?.id) return;
    if (dados.minhaInscricao.forma_pagamento === novaForma) return;

    setEnviando(true);
    try {
      const res = await fetch(
        `/api/inscricoes/${dados.minhaInscricao.id}/forma-pagamento`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ forma_pagamento: novaForma }),
        },
      );
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível alterar a forma de pagamento.");
        return;
      }
      setToastTipo("sucesso");
      setToastMsg("Forma de pagamento atualizada.");
      await carregar(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setEnviando(false);
    }
  }

  async function enviarComprovante(e: React.FormEvent) {
    e.preventDefault();
    if (!dados?.minhaInscricao?.id) return;
    if (!arquivo) {
      setToastTipo("erro");
      setToastMsg("Selecione o arquivo do comprovante (JPG, PNG ou PDF).");
      return;
    }

    setEnviandoComprovante(true);
    try {
      // 1. Comprime imagem no navegador (máx. 1280px, 70% qualidade) ou valida PDF <= 2 MB
      const preparado = await prepararComprovanteParaUpload(arquivo);

      // 2. Pede URL assinada de upload
      const resUrl = await fetch(
        `/api/inscricoes/${dados.minhaInscricao.id}/comprovante/url-upload`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contentType: preparado.contentType,
            tamanhoBytes: preparado.tamanhoBytes,
          }),
        },
      );
      const jsonUrl = await resUrl.json();
      if (!resUrl.ok) {
        throw new Error(jsonUrl.erro || "Não foi possível iniciar o upload.");
      }

      // 3. Envia arquivo direto ao Supabase Storage via URL assinada
      const resUpload = await fetch(jsonUrl.signedUrl, {
        method: "PUT",
        headers: { "Content-Type": preparado.contentType },
        body: preparado.blob,
      });
      if (!resUpload.ok) {
        throw new Error("Falha ao enviar o arquivo do comprovante.");
      }

      // 4. Registra código da transação, data/hora e caminho no banco
      const resReg = await fetch(
        `/api/inscricoes/${dados.minhaInscricao.id}/comprovante`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            codigo_transacao: codigoTransacao,
            data_hora_pix: new Date(dataHoraPix).toISOString(),
            comprovante_path: jsonUrl.path,
          }),
        },
      );
      const jsonReg = await resReg.json();
      if (!resReg.ok) {
        throw new Error(jsonReg.erro || "Não foi possível registrar o Pix.");
      }

      setArquivo(null);
      setCodigoTransacao("");
      setToastTipo("sucesso");
      setToastMsg("Comprovante enviado! Pagamento confirmado.");
      await carregar(grupoId);
    } catch (err) {
      setToastTipo("erro");
      setToastMsg(
        err instanceof Error ? err.message : "Erro ao enviar comprovante.",
      );
    } finally {
      setEnviandoComprovante(false);
    }
  }

  async function copiarChavePix() {
    if (!dados?.grupo.chave_pix) return;
    await navigator.clipboard.writeText(dados.grupo.chave_pix);
    setToastTipo("sucesso");
    setToastMsg("Chave Pix copiada!");
  }

  const jogo = dados?.jogo ?? null;
  const fuso = dados?.grupo.fuso || "America/Sao_Paulo";
  const inscricao = dados?.minhaInscricao ?? null;
  const ultimoPag = dados?.ultimoPagamento ?? null;

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <Toast mensagem={toastMsg} tipo={toastTipo} onFechar={fecharToast} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">Minha inscrição</h1>
          {dados?.grupo && (
            <p className="text-sm text-zinc-500">{dados.grupo.nome}</p>
          )}
        </div>

        {grupos.length > 1 && (
          <select
            value={grupoId}
            onChange={(e) => {
              setCarregando(true);
              setGrupoId(e.target.value);
            }}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
          >
            {grupos.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nome}
              </option>
            ))}
          </select>
        )}
      </div>

      {carregando ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 text-sm text-zinc-500">
          Carregando...
        </div>
      ) : !jogo ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 text-sm text-zinc-500">
          Nenhum jogo encontrado para este grupo.
        </div>
      ) : (
        <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <div className="border-b border-zinc-100 pb-3">
            <p className="text-base font-semibold capitalize text-zinc-900">
              {formatarDataHoraFuso(jogo.data_hora, fuso)}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">
              Valor: R$ {jogo.valor.toFixed(2).replace(".", ",")} · Vagas:{" "}
              {jogo.titulares}/15 titulares, {jogo.suplentes}/5 suplentes
            </p>
          </div>

          {!dados?.permissoes.podeInscrever ? (
            <p className="text-sm text-zinc-600">
              Você está visualizando este grupo como Superadmin, sem cadastro de
              jogador nele. Para jogar, entre pelo link de convite do grupo.
            </p>
          ) : inscricao ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <p className="text-sm font-semibold text-emerald-900">
                  Você está na lista como{" "}
                  {inscricao.tipo === "titular"
                    ? `Titular #${inscricao.ordem}`
                    : `Suplente #${inscricao.ordem}`}
                </p>
                <p className="mt-1 text-xs text-emerald-800">
                  Posição travada:{" "}
                  <span className="font-semibold capitalize">
                    {inscricao.posicao}
                  </span>{" "}
                  · Pagamento:{" "}
                  <span className="font-semibold uppercase">
                    {inscricao.forma_pagamento}
                  </span>{" "}
                  (
                  {inscricao.status_pagamento === "local"
                    ? "Pagamento no local"
                    : inscricao.status_pagamento === "pago"
                      ? "Pago (Pix)"
                      : inscricao.status_pagamento === "contestado"
                        ? "Comprovante contestado"
                        : "Pendente"}
                  )
                </p>
                {inscricao.prazo_pagamento &&
                  inscricao.status_pagamento === "pendente" && (
                    <p className="mt-1 text-xs text-emerald-800">
                      Prazo de pagamento:{" "}
                      {formatarDataHoraFuso(inscricao.prazo_pagamento, fuso)}
                    </p>
                  )}
              </div>

              {/* Aviso de contestação */}
              {inscricao.status_pagamento === "contestado" && ultimoPag && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
                  <p className="font-semibold">
                    Seu comprovante Pix foi contestado pelo ADM.
                  </p>
                  {ultimoPag.motivo_contestacao && (
                    <p className="mt-1">Motivo: {ultimoPag.motivo_contestacao}</p>
                  )}
                  <p className="mt-1">
                    Envie um novo comprovante abaixo para regularizar.
                  </p>
                </div>
              )}

              {/* Confirmação do Pix pago */}
              {inscricao.status_pagamento === "pago" && ultimoPag && (
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs text-zinc-700">
                  <p className="font-semibold text-zinc-900">
                    Comprovante Pix registrado
                  </p>
                  <p className="mt-1">
                    Código: <code>{ultimoPag.codigo_transacao}</code>
                  </p>
                  <p className="mt-0.5">
                    Data/hora:{" "}
                    {formatarDataHoraFuso(ultimoPag.data_hora_pix, fuso)} · R${" "}
                    {ultimoPag.valor.toFixed(2).replace(".", ",")}
                  </p>
                  {ultimoPag.estornado && (
                    <p className="mt-1 font-semibold text-amber-700">
                      Pagamento marcado como estornado no histórico.
                    </p>
                  )}
                </div>
              )}

              {/* Troca de forma de pagamento (até o prazo, se ainda não pago) */}
              {dados.permissoes.podeTrocarForma && (
                <div>
                  <p className="mb-1.5 text-xs font-medium text-zinc-600">
                    Trocar forma de pagamento
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {(["pix", "dinheiro", "cartao"] as const).map((forma) => {
                      const ativo = inscricao.forma_pagamento === forma;
                      return (
                        <button
                          key={forma}
                          type="button"
                          disabled={enviando}
                          onClick={() => trocarFormaPagamento(forma)}
                          className={`rounded-lg border px-2 py-2 text-xs font-semibold capitalize transition ${
                            ativo
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                          } disabled:opacity-60`}
                        >
                          {forma === "cartao" ? "Cartão" : forma}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Formulário de envio de comprovante Pix */}
              {inscricao.forma_pagamento === "pix" &&
                (inscricao.status_pagamento === "pendente" ||
                  inscricao.status_pagamento === "contestado") && (
                  <form
                    onSubmit={enviarComprovante}
                    className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4"
                  >
                    <p className="text-sm font-semibold text-zinc-900">
                      Enviar comprovante Pix
                    </p>

                    {dados.grupo.chave_pix && (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs">
                        <span className="truncate text-zinc-700">
                          Chave Pix: <strong>{dados.grupo.chave_pix}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={copiarChavePix}
                          className="shrink-0 font-semibold text-emerald-700 hover:underline"
                        >
                          Copiar
                        </button>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-medium text-zinc-700">
                        Comprovante (JPG, PNG ou PDF, até 2 MB)
                      </label>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,application/pdf"
                        required
                        onChange={(e) =>
                          setArquivo(e.target.files?.[0] ?? null)
                        }
                        className="mt-1 block w-full text-xs text-zinc-700 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-600 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-emerald-700"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-zinc-700">
                        Código / ID da transação Pix
                      </label>
                      <input
                        type="text"
                        required
                        minLength={4}
                        placeholder="Ex.: E1234567820261207..."
                        value={codigoTransacao}
                        onChange={(e) => setCodigoTransacao(e.target.value)}
                        className="mt-1 block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs outline-none focus:border-emerald-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-zinc-700">
                        Data e hora do Pix
                      </label>
                      <input
                        type="datetime-local"
                        required
                        value={dataHoraPix}
                        onChange={(e) => setDataHoraPix(e.target.value)}
                        className="mt-1 block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs outline-none focus:border-emerald-600"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={enviandoComprovante}
                      className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {enviandoComprovante
                        ? "Enviando comprovante..."
                        : "Confirmar pagamento Pix"}
                    </button>
                  </form>
                )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <Link
                  href={`/lista?grupoId=${grupoId}`}
                  className="text-xs font-semibold text-emerald-700 hover:underline"
                >
                  Ver lista completa →
                </Link>

                {dados.permissoes.podeCancelar ? (
                  <button
                    type="button"
                    disabled={enviando}
                    onClick={cancelarInscricao}
                    className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                  >
                    {enviando ? "Cancelando..." : "Cancelar minha inscrição"}
                  </button>
                ) : (
                  <span className="text-xs text-zinc-500">
                    Prazo para cancelar encerrado. Fale com o ADM.
                  </span>
                )}
              </div>
            </div>
          ) : jogo.status === "agendado" ? (
            <div className="space-y-3">
              <p className="text-sm text-zinc-600">
                A lista ainda não abriu. Abertura prevista:{" "}
                <strong className="capitalize text-zinc-900">
                  {formatarDataHoraFuso(jogo.abertura_prevista, fuso)}
                </strong>
                .
              </p>
              {dados.permissoes.podeLiberar && (
                <button
                  type="button"
                  disabled={enviando}
                  onClick={liberarLista}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {enviando ? "Liberando..." : "Liberar lista agora"}
                </button>
              )}
            </div>
          ) : jogo.status !== "aberto" ? (
            <p className="text-sm text-zinc-600">
              A lista está fechada no momento ({jogo.titulares + jogo.suplentes}
              /20 inscritos).
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-xl bg-zinc-50 px-3.5 py-2.5 text-xs">
                <span className="text-zinc-600">
                  Sua posição atual:{" "}
                  <strong className="capitalize text-zinc-900">
                    {dados.membro?.posicao}
                  </strong>
                </span>
                <Link
                  href="/perfil"
                  className="font-semibold text-emerald-700 hover:underline"
                >
                  Trocar antes de entrar
                </Link>
              </div>

              <div>
                <p className="mb-2 text-sm font-medium text-zinc-800">
                  Escolha a forma de pagamento
                </p>
                <div className="space-y-2">
                  {OPCOES_PAGAMENTO.map((op) => {
                    const ativo = formaPagamento === op.valor;
                    return (
                      <button
                        key={op.valor}
                        type="button"
                        onClick={() => setFormaPagamento(op.valor)}
                        className={`w-full rounded-xl border p-3 text-left transition ${
                          ativo
                            ? "border-emerald-600 bg-emerald-50"
                            : "border-zinc-200 bg-white hover:bg-zinc-50"
                        }`}
                      >
                        <p className="text-sm font-semibold text-zinc-900">
                          {op.titulo}
                        </p>
                        <p className="text-xs text-zinc-500">{op.descricao}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                disabled={enviando}
                onClick={confirmarInscricao}
                className="w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {enviando ? "Inscrevendo..." : "Confirmar inscrição"}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
