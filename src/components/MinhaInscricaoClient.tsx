"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { AppLoader } from "@/src/components/AppLoader";
import { ConfirmDialog } from "@/src/components/ConfirmDialog";
import { PixMercadoPagoCard } from "@/src/components/PixMercadoPagoCard";
import { useGrupos } from "@/src/components/GruposProvider";
import { useSelecaoGrupoSincronizada } from "@/src/components/GrupoSeletorTopo";
import { PageContainer } from "@/src/components/PageContainer";
import { formatarDataHoraFuso } from "@/src/domain/tempo";
import {
  PIX_MENSAGENS,
  tomDoPlano,
  type PlanoGrupo,
} from "@/src/domain/mensagens-catalogo";
import { normalizarCodigoPix, validarCodigoPixE2E } from "@/src/domain/pix";
import {
  type ArquivoPreparado,
  prepararComprovanteParaUpload,
} from "@/src/lib/comprimir-imagem";
import { Toast } from "@/src/components/Toast";
import { VoltarMaisRodape, VoltarMaisTopo } from "@/src/components/VoltarMais";

interface GrupoItem {
  id: string;
  nome: string;
}

interface TitularListaItem {
  id: string;
  membro_id: string | null;
  eh_convidado: boolean;
  convidado_por_membro_id: string | null;
  convidado_por_apelido: string | null;
  tipo: "titular" | "suplente";
  forma_pagamento: "pix" | "dinheiro" | "cartao" | "mensalidade";
  status_pagamento: "pendente" | "pago" | "local" | "contestado" | "mensalista";
  apelido: string;
}

interface JogoAtualResponse {
  grupo: {
    id: string;
    nome: string;
    fuso: string;
    chave_pix?: string;
    formas_pagamento_aceitas?: Array<"pix" | "dinheiro" | "cartao">;
    mp_pix_ativo?: boolean;
    mp_taxa_modo?: "absorver" | "repassar";
    plano?: PlanoGrupo;
  };
  jogo: {
    id: string;
    data_hora: string;
    valor: number;
    status: string;
    abertura_prevista: string;
    prazo_pagamento_padrao: string;
    titulares: number;
    suplentes: number;
    vagas_titulares?: number;
    vagas_suplentes?: number;
    vagas_totais?: number;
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
    forma_pagamento: "pix" | "dinheiro" | "cartao" | "mensalidade";
    status_pagamento: "pendente" | "pago" | "local" | "contestado" | "mensalista";
    prazo_pagamento: string | null;
    promovido_em?: string | null;
    com_advertencia?: boolean;
    pago_com_credito?: boolean;
    criado_em?: string | null;
  } | null;
  ultimoPagamento?: {
    id: string;
    valor: number;
    codigo_transacao: string;
    data_hora_pix: string;
    contestado: boolean;
    motivo_contestacao: string | null;
    estornado: boolean;
    origem?: "manual" | "mercadopago";
    valor_bruto_mp?: number | null;
    taxa_mp?: number;
    valor_liquido_mp?: number | null;
  } | null;
  creditoUtilizado?: {
    id: string;
    valor: number;
    motivo: string;
    criado_em: string;
    utilizado_em: string | null;
    pago_em: string | null;
    origem_jogo_data_hora: string | null;
  } | null;
  permissoes: {
    podeLiberar: boolean;
    podeInscrever: boolean;
    podeCancelar?: boolean;
    podeTrocarForma?: boolean;
  };
  lista?: {
    titulares: TitularListaItem[];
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
  return formatarParaDatetimeLocal(new Date());
}

function formatarParaDatetimeLocal(data: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${data.getFullYear()}-${pad(data.getMonth() + 1)}-${pad(data.getDate())}T${pad(data.getHours())}:${pad(data.getMinutes())}`;
}

function formatarDataCurtaFuso(iso: string, fuso: string): string {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return iso;
  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: fuso,
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(data);
  const get = (tipo: string) =>
    partes.find((p) => p.type === tipo)?.value ?? "";
  return `${get("day")}/${get("month")} às ${get("hour")}:${get("minute")}`;
}

export function MinhaInscricaoClient() {
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");

  const { grupos: gruposCtx } = useGrupos();
  const grupos = gruposCtx as GrupoItem[];
  const [grupoId] = useSelecaoGrupoSincronizada(grupos, grupoIdQuery);
  const [dados, setDados] = useState<JogoAtualResponse | null>(null);
  const [formaPagamento, setFormaPagamento] = useState<
    "pix" | "dinheiro" | "cartao"
  >("pix");
  const [carregando, setCarregando] = useState(() => gruposCtx.length > 0);
  const [enviando, setEnviando] = useState(false);
  const [confirmarCancelarAberto, setConfirmarCancelarAberto] = useState(false);

  // Campos de comprovante Pix
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [arquivoPreparado, setArquivoPreparado] =
    useState<ArquivoPreparado | null>(null);
  const [analisandoArquivo, setAnalisandoArquivo] = useState(false);
  const [erroArquivo, setErroArquivo] = useState<string | null>(null);
  const [resumoAnalise, setResumoAnalise] = useState<{
    valor: number | null;
    destinatario_nome: string | null;
    preencheuCodigo: boolean;
    aviso: string | null;
  } | null>(null);
  const [tokenValidacao, setTokenValidacao] = useState<string | null>(null);
  const [codigoTransacao, setCodigoTransacao] = useState("");
  const [dataHoraPix, setDataHoraPix] = useState(() => dataHoraLocalAtual());
  const [mostrarCamposManuais, setMostrarCamposManuais] = useState(false);
  const [alertaComprovanteIncompleto, setAlertaComprovanteIncompleto] =
    useState(false);
  const [enviandoComprovante, setEnviandoComprovante] = useState(false);
  const [pagarParaOutros, setPagarParaOutros] = useState(false);
  const [inscricoesAdicionaisIds, setInscricoesAdicionaisIds] = useState<string[]>(
    [],
  );
  const [buscaPixConjunto, setBuscaPixConjunto] = useState("");

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTipo, setToastTipo] = useState<"sucesso" | "erro">("sucesso");
  const telaPixLogadaRef = useRef<string | null>(null);

  const fecharToast = useCallback(() => setToastMsg(null), []);

  const registrarEventoPix = useCallback(
    (
      inscricaoId: string,
      evento:
        | "pix_tela_aberta"
        | "pix_arquivo_selecionado"
        | "pix_analise_erro"
        | "pix_confirmar_clicado"
        | "pix_upload_erro"
        | "pix_registro_erro",
      payload?: {
        mensagem?: string;
        detalhes?: Record<string, string | number | boolean | null>;
      },
    ) => {
      try {
        void fetch(`/api/inscricoes/${inscricaoId}/comprovante/evento`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          body: JSON.stringify({
            evento,
            mensagem: payload?.mensagem?.slice(0, 300),
            detalhes: payload?.detalhes,
          }),
        });
      } catch {
        // telemetria não pode interromper o fluxo do jogador
      }
    },
    [],
  );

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
    const formasAceitas = dados.grupo.formas_pagamento_aceitas?.length
      ? dados.grupo.formas_pagamento_aceitas
      : (["pix", "dinheiro", "cartao"] as const);
    const formaEnvio = formasAceitas.includes(formaPagamento)
      ? formaPagamento
      : formasAceitas[0];
    setEnviando(true);
    try {
      const res = await fetch(`/api/jogos/${dados.jogo.id}/inscricoes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ forma_pagamento: formaEnvio }),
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

  function cancelarInscricao() {
    if (!dados?.jogo?.id) return;
    setConfirmarCancelarAberto(true);
  }

  async function executarCancelarInscricao() {
    if (!dados?.jogo?.id) return;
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
      setConfirmarCancelarAberto(false);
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

  const tomMensagens = tomDoPlano(dados?.grupo?.plano ?? "pro");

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
      setToastMsg(PIX_MENSAGENS.formaAtualizada(tomMensagens));
      await carregar(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setEnviando(false);
    }
  }

  useEffect(() => {
    const inscAtual = dados?.minhaInscricao;
    if (
      !inscAtual?.id ||
      inscAtual.tipo !== "titular" ||
      inscAtual.forma_pagamento !== "pix" ||
      (inscAtual.status_pagamento !== "pendente" &&
        inscAtual.status_pagamento !== "contestado")
    ) {
      return;
    }
    const chave = `${inscAtual.id}:${inscAtual.status_pagamento}`;
    if (telaPixLogadaRef.current === chave) return;
    telaPixLogadaRef.current = chave;
    registrarEventoPix(inscAtual.id, "pix_tela_aberta", {
      detalhes: {
        status_pagamento: inscAtual.status_pagamento,
        tipo: inscAtual.tipo,
      },
    });
  }, [dados?.minhaInscricao, registrarEventoPix]);

  async function aoSelecionarArquivo(novoArquivo: File | null) {
    setArquivo(novoArquivo);
    setArquivoPreparado(null);
    setErroArquivo(null);
    setResumoAnalise(null);
    setTokenValidacao(null);
    setAlertaComprovanteIncompleto(false);

    if (!novoArquivo || !dados?.minhaInscricao?.id) return;

    registrarEventoPix(dados.minhaInscricao.id, "pix_arquivo_selecionado", {
      detalhes: {
        arquivo_nome: novoArquivo.name.slice(0, 120),
        arquivo_tipo: novoArquivo.type || "(vazio)",
        arquivo_kb: Math.round(novoArquivo.size / 1024),
      },
    });

    setAnalisandoArquivo(true);
    try {
      const preparado = await prepararComprovanteParaUpload(
        novoArquivo,
        tomMensagens,
      );
      setArquivoPreparado(preparado);

      const ext =
        preparado.contentType === "application/pdf"
          ? "pdf"
          : preparado.contentType === "image/png"
            ? "png"
            : "jpg";
      const formData = new FormData();
      formData.append(
        "arquivo",
        new File([preparado.blob], `comprovante.${ext}`, {
          type: preparado.contentType,
        }),
      );
      const qtdVagas =
        1 + (pagarParaOutros ? inscricoesAdicionaisIds.length : 0);
      formData.append("quantidade_vagas", String(qtdVagas));

      const res = await fetch(
        `/api/inscricoes/${dados.minhaInscricao.id}/comprovante/analisar`,
        {
          method: "POST",
          body: formData,
        },
      );
      const json = await res.json();

      if (!res.ok) {
        const msg =
          json.erro || PIX_MENSAGENS.naoEhComprovanteFallback(tomMensagens);
        setErroArquivo(msg);
        setArquivoPreparado(null);
        return;
      }

      if (json.ia_ativa && json.analise) {
        if (typeof json.token_validacao === "string") {
          setTokenValidacao(json.token_validacao);
        }
        let preencheuCodigo = false;
        if (
          typeof json.analise.codigo_transacao === "string" &&
          json.analise.codigo_valido_e2e
        ) {
          setCodigoTransacao(json.analise.codigo_transacao);
          preencheuCodigo = true;
        }
        if (typeof json.analise.data_hora_iso === "string") {
          const dt = new Date(json.analise.data_hora_iso);
          if (!Number.isNaN(dt.getTime())) {
            setDataHoraPix(formatarParaDatetimeLocal(dt));
          }
        }
        setResumoAnalise({
          valor:
            typeof json.analise.valor === "number" ? json.analise.valor : null,
          destinatario_nome:
            typeof json.analise.destinatario_nome === "string"
              ? json.analise.destinatario_nome
              : null,
          preencheuCodigo,
          aviso: typeof json.aviso === "string" ? json.aviso : null,
        });
        setMostrarCamposManuais(!preencheuCodigo);
        setAlertaComprovanteIncompleto(!preencheuCodigo);
      }
    } catch (err) {
      const msgErro =
        err instanceof Error
          ? err.message
          : PIX_MENSAGENS.erroLerArquivo(tomMensagens);
      setErroArquivo(msgErro);
      setArquivoPreparado(null);
      registrarEventoPix(dados.minhaInscricao.id, "pix_analise_erro", {
        mensagem: msgErro,
        detalhes: { etapa: "cliente_preparo_ou_rede" },
      });
    } finally {
      setAnalisandoArquivo(false);
    }
  }

  async function enviarComprovante(e: React.FormEvent) {
    e.preventDefault();
    if (enviandoComprovante || analisandoArquivo || !dados?.minhaInscricao?.id) {
      return;
    }
    if (!arquivo) {
      setToastTipo("erro");
      setToastMsg(PIX_MENSAGENS.selecioneComprovante(tomMensagens));
      return;
    }
    if (erroArquivo) {
      setToastTipo("erro");
      setToastMsg(erroArquivo);
      return;
    }

    const validacaoE2e = validarCodigoPixE2E(codigoTransacao, tomMensagens);
    if (!validacaoE2e.valido) {
      setToastTipo("erro");
      setToastMsg(validacaoE2e.erro);
      registrarEventoPix(dados.minhaInscricao.id, "pix_registro_erro", {
        mensagem: validacaoE2e.erro,
        detalhes: { etapa: "e2e_cliente" },
      });
      return;
    }

    registrarEventoPix(dados.minhaInscricao.id, "pix_confirmar_clicado", {
      detalhes: {
        quantidade_vagas:
          1 + (pagarParaOutros ? inscricoesAdicionaisIds.length : 0),
        tem_token: Boolean(tokenValidacao),
      },
    });

    setEnviandoComprovante(true);
    let etapaAtual: "upload" | "registro" = "upload";
    try {
      // 1. Usa o arquivo já preparado ou comprime no navegador
      const preparado =
        arquivoPreparado ??
        (await prepararComprovanteParaUpload(arquivo, tomMensagens));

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
        throw new Error(
          jsonUrl.erro || PIX_MENSAGENS.erroIniciarUpload(tomMensagens),
        );
      }

      // 3. Envia arquivo direto ao Supabase Storage via URL assinada
      const resUpload = await fetch(jsonUrl.signedUrl, {
        method: "PUT",
        headers: { "Content-Type": preparado.contentType },
        body: preparado.blob,
      });
      if (!resUpload.ok) {
        throw new Error(PIX_MENSAGENS.falhaEnviarArquivo(tomMensagens));
      }

      // 4. Registra código da transação, data/hora e caminho no banco (servidor revalida tudo)
      etapaAtual = "registro";
      const resReg = await fetch(
        `/api/inscricoes/${dados.minhaInscricao.id}/comprovante`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            codigo_transacao: validacaoE2e.codigo,
            data_hora_pix: new Date(dataHoraPix).toISOString(),
            comprovante_path: jsonUrl.path,
            token_validacao: tokenValidacao ?? undefined,
            inscricoes_adicionais_ids:
              pagarParaOutros && inscricoesAdicionaisIds.length > 0
                ? inscricoesAdicionaisIds
                : undefined,
          }),
        },
      );
      const jsonReg = await resReg.json();
      if (!resReg.ok) {
        throw new Error(
          jsonReg.erro || PIX_MENSAGENS.erroRegistrarPix(tomMensagens),
        );
      }

      const qtdPagas =
        typeof jsonReg.quantidade_vagas === "number"
          ? jsonReg.quantidade_vagas
          : 1;
      setArquivo(null);
      setArquivoPreparado(null);
      setErroArquivo(null);
      setResumoAnalise(null);
      setTokenValidacao(null);
      setCodigoTransacao("");
      setMostrarCamposManuais(false);
      setPagarParaOutros(false);
      setInscricoesAdicionaisIds([]);
      setBuscaPixConjunto("");
      setToastTipo("sucesso");
      setToastMsg(
        qtdPagas > 1
          ? `Pix conjunto confirmado para ${qtdPagas} vagas!`
          : PIX_MENSAGENS.sucessoPagamento(tomMensagens),
      );
      await carregar(grupoId);
    } catch (err) {
      const msgErro =
        err instanceof Error ? err.message : "Erro ao enviar comprovante.";
      setToastTipo("erro");
      setToastMsg(msgErro);
      registrarEventoPix(
        dados.minhaInscricao.id,
        etapaAtual === "upload" ? "pix_upload_erro" : "pix_registro_erro",
        {
          mensagem: msgErro,
          detalhes: { etapa: etapaAtual },
        },
      );
    } finally {
      setEnviandoComprovante(false);
    }
  }

  async function copiarChavePix() {
    if (!dados?.grupo.chave_pix) return;
    await navigator.clipboard.writeText(dados.grupo.chave_pix);
    setToastTipo("sucesso");
    setToastMsg(PIX_MENSAGENS.chaveCopiada(tomMensagens));
  }

  const jogo = dados?.jogo ?? null;
  const fuso = dados?.grupo.fuso || "America/Sao_Paulo";
  const inscricao = dados?.minhaInscricao ?? null;
  const ultimoPag = dados?.ultimoPagamento ?? null;
  const creditoUtilizado = dados?.creditoUtilizado ?? null;
  const titularesPendentesElegiveis = (dados?.lista?.titulares ?? []).filter(
    (t) =>
      t.id !== inscricao?.id &&
      t.forma_pagamento === "pix" &&
      (t.status_pagamento === "pendente" || t.status_pagamento === "contestado"),
  );
  const meusConvidadosPendentes = titularesPendentesElegiveis.filter(
    (t) =>
      t.eh_convidado &&
      Boolean(dados?.membro?.id) &&
      t.convidado_por_membro_id === dados?.membro?.id,
  );
  const outrosTitularesPendentes = titularesPendentesElegiveis.filter(
    (t) =>
      !(
        t.eh_convidado &&
        Boolean(dados?.membro?.id) &&
        t.convidado_por_membro_id === dados?.membro?.id
      ),
  );
  const termoBusca = buscaPixConjunto.trim().toLowerCase();
  const outrosTitularesFiltrados = termoBusca
    ? outrosTitularesPendentes.filter((t) =>
        t.apelido.toLowerCase().includes(termoBusca),
      )
    : outrosTitularesPendentes;
  const quantidadeVagasPix =
    1 + (pagarParaOutros ? inscricoesAdicionaisIds.length : 0);
  const valorTotalEsperadoPix = jogo
    ? Number((jogo.valor * quantidadeVagasPix).toFixed(2))
    : 0;
  const codigoNormalizado = normalizarCodigoPix(codigoTransacao);
  const statusCodigoPix =
    codigoNormalizado.length > 0
      ? validarCodigoPixE2E(codigoNormalizado, tomMensagens)
      : null;

  return (
    <PageContainer variante="padrao" className="space-y-5">
      <VoltarMaisTopo />
      <Toast mensagem={toastMsg} tipo={toastTipo} onFechar={fecharToast} />
      <ConfirmDialog
        aberto={confirmarCancelarAberto}
        titulo="Cancelar sua inscrição?"
        descricao={
          dados?.minhaInscricao?.status_pagamento === "pago" &&
          !dados.minhaInscricao.pago_com_credito
            ? "Você já pagou via Pix. Ao cancelar, sua vaga será liberada imediatamente, mas o estorno ou crédito não é automático — fale com o ADM do grupo para combinar."
            : dados?.minhaInscricao?.status_pagamento === "pago" &&
                dados.minhaInscricao.pago_com_credito
              ? "Sua vaga será liberada imediatamente para a fila de espera e o crédito utilizado voltará a ficar disponível."
              : "Sua vaga será liberada imediatamente para a fila de espera."
        }
        labelConfirmar="Sim, cancelar inscrição"
        variante="destrutivo"
        processando={enviando}
        onCancelar={() => setConfirmarCancelarAberto(false)}
        onConfirmar={executarCancelarInscricao}
      />

      {alertaComprovanteIncompleto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-comprovante-incompleto"
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-2xl dark:border-[#1e3a6e] dark:bg-[#0c1d3a]">
            <div className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-lg font-extrabold text-amber-700 dark:bg-amber-900/50 dark:text-amber-300"
              >
                !
              </span>
              <div className="min-w-0">
                <h2
                  id="titulo-comprovante-incompleto"
                  className="text-base font-extrabold text-[#1a1a2e] dark:text-white"
                >
                  Comprovante sem o código do Pix
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#475569] dark:text-[#cbd5e1]">
                  A imagem mostrou os dados iniciais, mas{" "}
                  <strong>faltou o Código da transação Pix</strong> (32
                  caracteres que começam com <strong>E</strong>). Isso acontece
                  quando você envia um <strong>print da tela</strong> e a parte
                  de baixo fica cortada.
                </p>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-100">
              <p className="font-extrabold">Como enviar do jeito certo:</p>
              <ol className="list-decimal space-y-1.5 pl-4 leading-relaxed">
                <li>
                  No app do seu banco, toque em{" "}
                  <strong>Enviar / Compartilhar / Salvar comprovante</strong>{" "}
                  (em <strong>PDF</strong> ou <strong>imagem completa</strong>{" "}
                  — <strong>não tire print da tela</strong>).
                </li>
                <li>
                  Clique em <strong>OK</strong> abaixo, toque em{" "}
                  <strong>Trocar</strong> e envie o arquivo salvo.
                </li>
              </ol>
              <p className="pt-1 text-[11px] text-amber-900/90 dark:text-amber-200/90">
                Se preferir, copie o código <strong>E...</strong> no final do
                comprovante do banco e cole manualmente no campo abaixo.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setAlertaComprovanteIncompleto(false)}
              className="h-11 w-full rounded-xl bg-[#0066e6] px-4 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#0052bd] active:scale-[0.99]"
            >
              OK, entendi
            </button>
          </div>
        </div>
      )}

      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
          Minha inscrição
        </h1>
        {dados?.grupo && (
          <p className="text-sm text-[#5a6270]">{dados.grupo.nome}</p>
        )}
      </div>

      {carregando ? (
        <AppLoader mensagem="Carregando sua inscrição..." />
      ) : !jogo ? (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-sm text-[#5a6270]">
          Nenhum jogo encontrado para este grupo.
        </div>
      ) : (
        <section className="overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white shadow-xs dark:border-[#1e3a6e] dark:bg-[#0c1d3a]">
          {/* Cabeçalho integrado ao card único */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e2e8f0] bg-gradient-to-r from-[#f8fbff] to-[#eef5ff] p-5 text-[#0f172a] dark:border-[#1e3a6e] dark:from-[#021849] dark:via-[#06204f] dark:to-[#0a2a6b] dark:text-white sm:px-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#0066e6] dark:text-[#38c6ff]">
                Rodada atual
              </p>
              <p className="mt-1 text-lg font-extrabold capitalize tracking-tight text-[#0f172a] dark:text-white">
                {formatarDataHoraFuso(jogo.data_hora, fuso)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-3 py-1.5 font-extrabold text-[#0052bd] dark:border-[#38c6ff]/30 dark:bg-[#071e52] dark:text-white">
                R$ {jogo.valor.toFixed(2).replace(".", ",")}
              </span>
              <span className="rounded-xl border border-[#d5dbe6] bg-white px-3 py-1.5 font-medium text-[#475569] dark:border-white/15 dark:bg-white/10 dark:text-[#c5d5e9]">
                {jogo.titulares}/{jogo.vagas_titulares ?? 15} titulares ·{" "}
                {jogo.suplentes}/{jogo.vagas_suplentes ?? 5} suplentes
              </span>
            </div>
          </div>

          <div className="space-y-4 p-5 sm:p-6">
            {!dados?.permissoes.podeInscrever ? (
              <p className="text-sm text-[#5a6270]">
                Você está visualizando este grupo como Superadmin, sem cadastro de
                jogador nele. Para jogar, entre pelo link de convite do grupo.
              </p>
            ) : inscricao ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] p-4">
                  <p className="text-sm font-bold text-[#021849]">
                    Você está na lista como{" "}
                    <span className="text-[#0066e6]">
                      {inscricao.tipo === "titular"
                        ? `Titular #${inscricao.ordem}`
                        : `Suplente #${inscricao.ordem}`}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-[#334155] dark:text-[#cbd5e1]">
                    Posição travada:{" "}
                    <span className="font-bold capitalize text-[#1a1a2e] dark:text-white">
                      {inscricao.posicao}
                    </span>{" "}
                    · Pagamento:{" "}
                    <span className="font-bold uppercase text-[#1a1a2e] dark:text-white">
                      {inscricao.pago_com_credito
                        ? "CRÉDITO"
                        : inscricao.forma_pagamento}
                    </span>
                    {!inscricao.pago_com_credito && (
                      <>
                        {" "}
                        (
                        {inscricao.status_pagamento === "mensalista"
                          ? "Coberto pela mensalidade"
                          : inscricao.status_pagamento === "local"
                            ? "Pagamento no local"
                            : inscricao.status_pagamento === "pago"
                              ? "Pago (Pix)"
                              : inscricao.status_pagamento === "contestado"
                                ? "Comprovante contestado"
                                : "Pendente"}
                        )
                      </>
                    )}
                  </p>
                  {inscricao.tipo === "titular" &&
                    inscricao.prazo_pagamento &&
                    inscricao.status_pagamento === "pendente" && (
                      <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                        <p className="font-bold text-red-800">
                          Prazo de pagamento:{" "}
                          {formatarDataHoraFuso(
                            inscricao.prazo_pagamento,
                            fuso,
                          )}
                        </p>
                        <p className="mt-1 leading-relaxed">
                          O não pagamento acarreta na retirada da lista, o
                          jogador será removido para a lista de suplentes em
                          último lugar.
                        </p>
                      </div>
                    )}
                  {inscricao.tipo === "suplente" &&
                    inscricao.prazo_pagamento &&
                    inscricao.status_pagamento === "pendente" && (
                      <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                        <p className="font-bold text-red-800">
                          Não Pagou: você foi movido para o último lugar da lista
                          de suplentes por não pagamento dentro do prazo.
                        </p>
                      </div>
                    )}
                </div>

                {/* Aviso de contestação */}
                {inscricao.status_pagamento === "contestado" && ultimoPag && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
                    <p className="font-bold">
                      {PIX_MENSAGENS.contestadoTitulo(tomMensagens)}
                    </p>
                    {ultimoPag.motivo_contestacao && (
                      <p className="mt-1">Motivo: {ultimoPag.motivo_contestacao}</p>
                    )}
                    <p className="mt-1">
                      {PIX_MENSAGENS.contestadoSubtitulo(tomMensagens)}
                    </p>
                  </div>
                )}

                {/* Confirmação do pagamento com crédito */}
                {inscricao.status_pagamento === "pago" &&
                  inscricao.pago_com_credito && (
                    <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-xs text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-950/35 dark:text-emerald-100">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold text-emerald-900 dark:text-emerald-200">
                          Pago com crédito
                        </p>
                        {creditoUtilizado &&
                          Math.abs(creditoUtilizado.valor - jogo.valor) >=
                            0.01 && (
                            <span className="rounded-lg bg-emerald-100 px-2 py-0.5 font-extrabold text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">
                              R${" "}
                              {creditoUtilizado.valor
                                .toFixed(2)
                                .replace(".", ",")}
                            </span>
                          )}
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        {(creditoUtilizado?.pago_em ||
                          creditoUtilizado?.criado_em) && (
                          <div>
                            <p className="text-[11px] text-emerald-800/80 dark:text-emerald-200/75">
                              {creditoUtilizado?.pago_em
                                ? "Pago em"
                                : "Gerado em"}
                            </p>
                            <p className="font-semibold text-emerald-950 dark:text-emerald-100">
                              {formatarDataCurtaFuso(
                                (creditoUtilizado.pago_em ??
                                  creditoUtilizado.criado_em) as string,
                                fuso,
                              )}
                            </p>
                          </div>
                        )}
                        {(creditoUtilizado?.utilizado_em ||
                          inscricao.criado_em) && (
                          <div>
                            <p className="text-[11px] text-emerald-800/80 dark:text-emerald-200/75">
                              Usado em
                            </p>
                            <p className="font-semibold text-emerald-950 dark:text-emerald-100">
                              {formatarDataCurtaFuso(
                                (creditoUtilizado?.utilizado_em ??
                                  inscricao.criado_em) as string,
                                fuso,
                              )}
                            </p>
                          </div>
                        )}
                      </div>

                      {dados.permissoes.podeCancelar && (
                        <p className="border-t border-emerald-200/70 pt-2 text-[11px] text-emerald-800/90 dark:border-emerald-500/20 dark:text-emerald-200/80">
                          Cancelando no prazo, o crédito volta automaticamente
                          ao seu saldo.
                        </p>
                      )}
                    </div>
                  )}

                {/* Confirmação do Pix pago */}
                {inscricao.status_pagamento === "pago" &&
                  !inscricao.pago_com_credito &&
                  ultimoPag && (
                  <div className="rounded-xl border border-[#e2e8f0] bg-[#f4f7fc] p-3.5 text-xs text-[#5a6270] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#9fb3d1]">
                    <p className="font-bold text-[#1a1a2e] dark:text-white">
                      {ultimoPag.origem === "mercadopago"
                        ? "Pago via Mercado Pago (Pix automático)"
                        : "Comprovante Pix registrado"}
                    </p>
                    <p className="mt-1">
                      Código:{" "}
                      <code className="rounded bg-white px-1.5 py-0.5 font-semibold text-[#1a1a2e] dark:bg-[#0b1e42] dark:text-white">
                        {ultimoPag.codigo_transacao}
                      </code>
                    </p>
                    <p className="mt-0.5">
                      Data/hora:{" "}
                      {formatarDataHoraFuso(ultimoPag.data_hora_pix, fuso)} · Pago:{" "}
                      <strong>
                        R${" "}
                        {(ultimoPag.valor_bruto_mp ?? ultimoPag.valor)
                          .toFixed(2)
                          .replace(".", ",")}
                      </strong>
                      {ultimoPag.origem === "mercadopago" &&
                        (ultimoPag.taxa_mp ?? 0) > 0 && (
                          <>
                            {" "}
                            (Taxa MP: R${" "}
                            {(ultimoPag.taxa_mp ?? 0).toFixed(2).replace(".", ",")} ·
                            Líquido: R${" "}
                            {(ultimoPag.valor_liquido_mp ?? ultimoPag.valor)
                              .toFixed(2)
                              .replace(".", ",")}
                            )
                          </>
                        )}
                    </p>
                    {ultimoPag.estornado && (
                      <p className="mt-1 font-semibold text-amber-700">
                        Pagamento marcado como estornado no histórico.
                      </p>
                    )}
                  </div>
                )}

                {/* Troca de forma de pagamento (até o prazo, se ainda não pago) */}
                {dados.permissoes.podeTrocarForma &&
                  (() => {
                    const formasAceitas = dados.grupo
                      .formas_pagamento_aceitas?.length
                      ? dados.grupo.formas_pagamento_aceitas
                      : (["pix", "dinheiro", "cartao"] as const);
                    if (formasAceitas.length <= 1) return null;
                    return (
                      <div>
                        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#5a6270]">
                          Trocar forma de pagamento
                        </p>
                        <div
                          className={`grid gap-2 ${
                            formasAceitas.length === 2
                              ? "grid-cols-2"
                              : "grid-cols-3"
                          }`}
                        >
                          {formasAceitas.map((forma) => {
                            const ativo = inscricao.forma_pagamento === forma;
                            return (
                              <button
                                key={forma}
                                type="button"
                                disabled={enviando}
                                onClick={() => trocarFormaPagamento(forma)}
                                className={`min-h-11 rounded-xl border px-2 py-2.5 text-xs font-bold capitalize transition ${
                                  ativo
                                    ? "border-[#0066e6] bg-[#0066e6] text-white shadow-sm"
                                    : "border-[#e2e8f0] bg-white text-[#1a1a2e] hover:bg-[#f4f7fc]"
                                } disabled:opacity-60`}
                              >
                                {forma === "cartao" ? "Cartão" : forma}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                {/* Aviso para suplente: pagamento só é liberado se subir para titular */}
                {inscricao.tipo === "suplente" &&
                  inscricao.status_pagamento !== "pago" &&
                  inscricao.status_pagamento !== "mensalista" && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                      <p className="font-bold">
                        Você está na fila de suplentes — ainda não precisa pagar.
                      </p>
                      <p className="mt-1 leading-relaxed">
                        O pagamento (Pix) só é liberado caso você suba para a
                        lista de titulares. Fique de olho nas notificações!
                      </p>
                    </div>
                  )}

                {/* Pix automático via Mercado Pago (quando ativo no grupo) */}
                {inscricao.tipo === "titular" &&
                  dados.grupo.mp_pix_ativo &&
                  dados.jogo &&
                  inscricao.forma_pagamento === "pix" &&
                  (inscricao.status_pagamento === "pendente" ||
                    inscricao.status_pagamento === "contestado") && (
                    <PixMercadoPagoCard
                      inscricaoId={inscricao.id}
                      valorJogo={dados.jogo.valor}
                      taxaModo={dados.grupo.mp_taxa_modo ?? "absorver"}
                      titularesPendentes={titularesPendentesElegiveis}
                      onPago={() => {
                        setToastTipo("sucesso");
                        setToastMsg("Pagamento Pix confirmado automaticamente!");
                        void carregar(grupoId);
                      }}
                    />
                  )}

                {/* Formulário de envio de comprovante Pix (apenas quando MP Pix automático não está ativo) */}
                {inscricao.tipo === "titular" &&
                  !dados.grupo.mp_pix_ativo &&
                  inscricao.forma_pagamento === "pix" &&
                  (inscricao.status_pagamento === "pendente" ||
                    inscricao.status_pagamento === "contestado") && (
                    <form
                      onSubmit={enviarComprovante}
                      className="space-y-3.5 rounded-xl border border-[#e2e8f0] bg-[#f4f7fc] p-4"
                    >
                      <p className="text-sm font-bold text-[#1a1a2e]">
                        Enviar comprovante Pix
                      </p>

                      {dados.grupo.chave_pix && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e2e8f0] bg-white px-3.5 py-2.5 text-xs">
                          <span className="min-w-0 break-all text-[#5a6270]">
                            Chave Pix:{" "}
                            <strong className="text-[#1a1a2e]">
                              {dados.grupo.chave_pix}
                            </strong>
                          </span>
                          <button
                            type="button"
                            onClick={copiarChavePix}
                            className="inline-flex min-h-11 shrink-0 items-center rounded-lg bg-[#e8f4ff] px-3.5 py-2 font-bold text-[#0066e6] hover:bg-[#d6ebff]"
                          >
                            Copiar
                          </button>
                        </div>
                      )}

                      <div>
                        <input
                          id="comprovante-pix-arquivo"
                          type="file"
                          accept="image/jpeg,image/png,application/pdf"
                          disabled={analisandoArquivo || enviandoComprovante}
                          onChange={(e) => {
                            void aoSelecionarArquivo(
                              e.target.files?.[0] ?? null,
                            );
                          }}
                          className="sr-only"
                        />

                        {analisandoArquivo ? (
                          <div className="flex items-center gap-3 rounded-xl border-2 border-[#0066e6] bg-[#e8f4ff] px-3.5 py-3 text-left dark:border-[#3b82f6] dark:bg-[#0d2142]">
                            <span
                              aria-hidden="true"
                              className="h-6 w-6 shrink-0 animate-spin rounded-full border-2 border-[#0066e6]/30 border-t-[#0066e6]"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-[#021849] dark:text-white">
                                Lendo comprovante Pix...
                              </p>
                              <p className="text-[11px] text-[#5a6270] dark:text-[#94a3b8]">
                                Preenchendo código E... e data automaticamente
                              </p>
                            </div>
                          </div>
                        ) : resumoAnalise && !erroArquivo ? (
                          <div className="space-y-2.5 rounded-xl border-2 border-[#0066e6] bg-[#e8f4ff]/70 p-3.5 text-xs text-[#021849] dark:border-[#3b82f6] dark:bg-[#0d2142] dark:text-white">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-extrabold text-[#021849] dark:text-white">
                                  Comprovante lido — falta confirmar
                                  {resumoAnalise.valor !== null
                                    ? ` · R$ ${resumoAnalise.valor.toFixed(2).replace(".", ",")}`
                                    : ""}
                                </p>
                                {resumoAnalise.destinatario_nome && (
                                  <p className="mt-0.5 text-xs text-[#334155] dark:text-[#cbd5e1]">
                                    Destinatário:{" "}
                                    <strong>
                                      {resumoAnalise.destinatario_nome}
                                    </strong>
                                  </p>
                                )}
                              </div>
                              <label
                                htmlFor="comprovante-pix-arquivo"
                                className="shrink-0 cursor-pointer rounded-lg border border-[#cbd5e1] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#021849] hover:bg-[#f1f5f9] dark:border-[#3b5580] dark:bg-[#0b1930] dark:text-white"
                              >
                                Trocar
                              </label>
                            </div>

                            {resumoAnalise.preencheuCodigo &&
                              statusCodigoPix?.valido && (
                                <button
                                  type="submit"
                                  disabled={enviandoComprovante || analisandoArquivo}
                                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#007a38] px-4 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#00602c] active:scale-[0.99] disabled:opacity-60"
                                >
                                  {enviandoComprovante
                                    ? "Confirmando pagamento..."
                                    : quantidadeVagasPix > 1
                                      ? `Confirmar pagamento Pix (${quantidadeVagasPix} vagas)`
                                      : "Confirmar pagamento Pix agora"}
                                </button>
                              )}

                            {resumoAnalise.preencheuCodigo &&
                              statusCodigoPix?.valido && (
                                <div className="rounded-xl border border-[#cbd5e1] bg-white/90 px-3 py-2 text-[11px] text-[#1a1a2e] dark:border-[#243c63] dark:bg-[#0b1930]/80 dark:text-white">
                                  <p className="font-semibold text-[#475569] dark:text-[#94a3b8]">
                                    Dados lidos automaticamente:
                                  </p>
                                  <p className="mt-0.5 break-all font-mono text-[11px] text-[#1a1a2e] dark:text-white">
                                    {codigoNormalizado}
                                  </p>
                                  {dataHoraPix && (
                                    <p className="mt-0.5 text-[#5a6270] dark:text-[#94a3b8]">
                                      Data/hora:{" "}
                                      {formatarDataHoraFuso(
                                        new Date(dataHoraPix).toISOString(),
                                        fuso,
                                      )}
                                    </p>
                                  )}
                                </div>
                              )}

                            {!resumoAnalise.preencheuCodigo && (
                              <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-600/60 dark:bg-amber-950/50 dark:text-amber-200">
                                Faltou o código da transação (
                                <strong>E...</strong>) na imagem. Toque em{" "}
                                <strong>Trocar</strong> e envie o comprovante{" "}
                                <strong>salvo/compartilhado em PDF ou imagem completa</strong>{" "}
                                (não use print cortado), ou cole o código de 32
                                caracteres abaixo.
                              </div>
                            )}

                            {resumoAnalise.aviso && (
                              <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
                                {resumoAnalise.aviso}
                              </p>
                            )}
                          </div>
                        ) : (
                          <label
                            htmlFor="comprovante-pix-arquivo"
                            className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed px-3.5 py-3 text-left transition ${
                              erroArquivo
                                ? "border-red-400 bg-red-50/70 hover:bg-red-50 dark:border-red-500/70 dark:bg-red-950/30"
                                : "border-[#0066e6] bg-[#e8f4ff]/70 hover:bg-[#e8f4ff] dark:border-[#3b82f6] dark:bg-[#0d2142] dark:hover:bg-[#122b54]"
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base font-bold text-white shadow-sm ${
                                erroArquivo ? "bg-red-600" : "bg-[#0066e6]"
                              }`}
                            >
                              ↑
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-extrabold text-[#021849] dark:text-white">
                                {erroArquivo
                                  ? "Toque para enviar outro comprovante"
                                  : "Toque para enviar o comprovante Pix"}
                              </p>
                              <p className="mt-0.5 text-[11px] leading-snug text-[#475569] dark:text-[#94a3b8]">
                                Salve/compartilhe o comprovante completo (PDF ou
                                imagem até 2 MB) · evite print cortado
                              </p>
                              {arquivo && !erroArquivo && (
                                <span className="mt-1 inline-block max-w-full truncate rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#1a1a2e] shadow-xs dark:bg-[#162a4a] dark:text-white">
                                  {arquivo.name}
                                </span>
                              )}
                            </div>
                          </label>
                        )}

                        {erroArquivo && (
                          <p className="mt-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                            {erroArquivo}
                          </p>
                        )}
                      </div>

                      {titularesPendentesElegiveis.length > 0 && (
                        <div
                          className={`space-y-2.5 rounded-xl border p-3 transition ${
                            !pagarParaOutros &&
                            resumoAnalise?.valor !== null &&
                            resumoAnalise?.valor !== undefined &&
                            jogo &&
                            resumoAnalise.valor >= jogo.valor * 2 - 0.01
                              ? "border-amber-400 bg-amber-50/70 dark:border-amber-500/70 dark:bg-amber-950/30"
                              : "border-[#e2e8f0] bg-white dark:border-[#1e3458] dark:bg-[#0d1c36]"
                          }`}
                        >
                          <label className="flex cursor-pointer items-start gap-2.5 text-xs font-bold text-[#1a1a2e] dark:text-white">
                            <input
                              type="checkbox"
                              checked={pagarParaOutros}
                              disabled={analisandoArquivo || enviandoComprovante}
                              onChange={(e) => {
                                const marcado = e.target.checked;
                                setPagarParaOutros(marcado);
                                if (!marcado) {
                                  setInscricoesAdicionaisIds([]);
                                  setBuscaPixConjunto("");
                                }
                              }}
                              className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#cbd5e1] text-[#0066e6] focus:ring-[#0066e6]"
                            />
                            <span>
                              Pagamento em conjunto (2+ jogadores)
                              <span className="mt-0.5 block text-[11px] font-normal text-[#5a6270] dark:text-[#94a3b8]">
                                {!pagarParaOutros &&
                                resumoAnalise?.valor !== null &&
                                resumoAnalise?.valor !== undefined &&
                                jogo &&
                                resumoAnalise.valor >= jogo.valor * 2 - 0.01
                                  ? `O comprovante é de R$ ${resumoAnalise.valor.toFixed(2).replace(".", ",")}. Marque aqui para selecionar o(s) outro(s) jogador(es).`
                                  : "Marque se este Pix também paga outro(s) titular(es) ou convidado(s)."}
                              </span>
                            </span>
                          </label>

                          {pagarParaOutros && (
                            <div className="space-y-2.5 border-t border-[#e2e8f0] pt-2.5 dark:border-[#1e3458]">
                              {meusConvidadosPendentes.length > 0 && (
                                <div className="space-y-1.5">
                                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#0066e6]">
                                    Seus convidados pendentes
                                  </p>
                                  <div className="space-y-1">
                                    {meusConvidadosPendentes.map((t) => {
                                      const selecionado =
                                        inscricoesAdicionaisIds.includes(t.id);
                                      return (
                                        <label
                                          key={t.id}
                                          className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                                            selecionado
                                              ? "border-[#0066e6] bg-[#e8f4ff] font-semibold text-[#021849]"
                                              : "border-[#e2e8f0] bg-[#f8fafc] text-[#1a1a2e]"
                                          }`}
                                        >
                                          <span className="flex items-center gap-2">
                                            <input
                                              type="checkbox"
                                              checked={selecionado}
                                              disabled={
                                                analisandoArquivo ||
                                                enviandoComprovante
                                              }
                                              onChange={(e) => {
                                                setInscricoesAdicionaisIds(
                                                  (atual) =>
                                                    e.target.checked
                                                      ? [...atual, t.id]
                                                      : atual.filter(
                                                          (id) => id !== t.id,
                                                        ),
                                                );
                                              }}
                                              className="h-4 w-4 rounded border-[#cbd5e1] text-[#0066e6]"
                                            />
                                            <span>{t.apelido}</span>
                                          </span>
                                          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#5a6270]">
                                            Convidado
                                          </span>
                                        </label>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              {outrosTitularesPendentes.length > 0 && (
                                <div className="space-y-1.5">
                                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#5a6270]">
                                    Membros titulares com Pix pendente
                                  </p>
                                  {outrosTitularesPendentes.length > 6 && (
                                    <div className="relative">
                                      <Search
                                        size={14}
                                        strokeWidth={2}
                                        aria-hidden="true"
                                        className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[#5a6270] dark:text-[#9fb3d1]"
                                      />
                                      <input
                                        type="search"
                                        value={buscaPixConjunto}
                                        onChange={(e) =>
                                          setBuscaPixConjunto(e.target.value)
                                        }
                                        placeholder="Buscar jogador pelo apelido..."
                                        aria-label="Buscar jogador pelo apelido"
                                        className="min-h-9 w-full rounded-lg border border-[#cbd5e1] bg-[#f8fafc] py-1.5 pr-8 pl-8 text-xs text-[#1a1a2e] outline-none focus:border-[#0066e6] [&::-webkit-search-cancel-button]:appearance-none dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#f1f5f9] dark:focus:border-[#38c6ff]"
                                      />
                                      {buscaPixConjunto && (
                                        <button
                                          type="button"
                                          onClick={() => setBuscaPixConjunto("")}
                                          aria-label="Limpar busca de jogador"
                                          className="absolute top-1/2 right-1 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[#5a6270] transition-colors hover:bg-[#e2e8f0]/60 hover:text-[#1a1a2e] dark:text-[#9fb3d1] dark:hover:bg-[#1e3a6e]/50 dark:hover:text-white"
                                        >
                                          <X
                                            size={13}
                                            strokeWidth={2}
                                            aria-hidden="true"
                                          />
                                        </button>
                                      )}
                                    </div>
                                  )}
                                  <div className="max-h-40 space-y-1 overflow-y-auto pr-0.5">
                                    {outrosTitularesFiltrados.map((t) => {
                                      const selecionado =
                                        inscricoesAdicionaisIds.includes(t.id);
                                      return (
                                        <label
                                          key={t.id}
                                          className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                                            selecionado
                                              ? "border-[#0066e6] bg-[#e8f4ff] font-semibold text-[#021849]"
                                              : "border-[#e2e8f0] bg-[#f8fafc] text-[#1a1a2e]"
                                          }`}
                                        >
                                          <span className="flex items-center gap-2">
                                            <input
                                              type="checkbox"
                                              checked={selecionado}
                                              disabled={
                                                analisandoArquivo ||
                                                enviandoComprovante
                                              }
                                              onChange={(e) => {
                                                setInscricoesAdicionaisIds(
                                                  (atual) =>
                                                    e.target.checked
                                                      ? [...atual, t.id]
                                                      : atual.filter(
                                                          (id) => id !== t.id,
                                                        ),
                                                );
                                              }}
                                              className="h-4 w-4 rounded border-[#cbd5e1] text-[#0066e6]"
                                            />
                                            <span>{t.apelido}</span>
                                          </span>
                                          {t.eh_convidado && (
                                            <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#5a6270]">
                                              Conv. {t.convidado_por_apelido ?? ""}
                                            </span>
                                          )}
                                        </label>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              <div className="rounded-lg bg-[#f4f7fc] px-3 py-2 text-xs text-[#1a1a2e]">
                                Total esperado no comprovante:{" "}
                                <strong>
                                  {quantidadeVagasPix}× R${" "}
                                  {jogo.valor.toFixed(2).replace(".", ",")} = R${" "}
                                  {valorTotalEsperadoPix
                                    .toFixed(2)
                                    .replace(".", ",")}
                                </strong>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex justify-center">
                        <button
                          type="button"
                          onClick={() =>
                            setMostrarCamposManuais((atual) => !atual)
                          }
                          className="text-xs font-semibold text-[#5a6270] underline-offset-2 hover:text-[#0066e6] hover:underline"
                        >
                          {mostrarCamposManuais
                            ? "Ocultar campos manuais"
                            : resumoAnalise?.preencheuCodigo
                              ? "Conferir ou editar código/data manualmente"
                              : "Não conseguiu enviar a foto? Preencher código manualmente"}
                        </button>
                      </div>

                      {mostrarCamposManuais && (
                        <div className="space-y-3 rounded-xl border border-[#e2e8f0] bg-white/70 p-3">
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <label
                                htmlFor="pix-codigo-transacao"
                                className="block text-xs font-semibold text-[#1a1a2e]"
                              >
                                Código / ID da transação Pix (32 caracteres)
                              </label>
                              <span
                                className={`text-xs font-semibold ${
                                  statusCodigoPix?.valido
                                    ? "text-emerald-700"
                                    : codigoNormalizado.length > 0
                                      ? "text-red-600"
                                      : "text-[#5a6270]"
                                }`}
                              >
                                {codigoNormalizado.length}/32
                              </span>
                            </div>
                            <input
                              id="pix-codigo-transacao"
                              type="text"
                              required
                              minLength={32}
                              maxLength={40}
                              spellCheck={false}
                              autoComplete="off"
                              placeholder="Ex.: E18236120202612022003s0123456789"
                              value={codigoTransacao}
                              onChange={(e) =>
                                setCodigoTransacao(
                                  normalizarCodigoPix(e.target.value),
                                )
                              }
                              className={`mt-1.5 block w-full rounded-xl border bg-white px-3.5 py-2.5 font-mono text-xs text-[#1a1a2e] outline-none focus:ring-2 ${
                                statusCodigoPix && !statusCodigoPix.valido
                                  ? "border-red-300 focus:border-red-500 focus:ring-red-200"
                                  : statusCodigoPix?.valido
                                    ? "border-emerald-300 focus:border-emerald-500 focus:ring-emerald-200"
                                    : "border-[#cbd5e1] focus:border-[#0066e6] focus:ring-[#0066e6]/20"
                              }`}
                            />
                            {statusCodigoPix && !statusCodigoPix.valido ? (
                              <p className="mt-1 text-xs text-red-600">
                                {statusCodigoPix.erro}
                              </p>
                            ) : (
                              <p className="mt-1 text-xs text-[#5a6270]">
                                Padrão Banco Central: começa com &quot;E&quot; e
                                tem 32 caracteres (consta no comprovante do
                                banco).
                              </p>
                            )}
                          </div>

                          <div>
                            <label
                              htmlFor="pix-data-hora"
                              className="block text-xs font-semibold text-[#1a1a2e]"
                            >
                              Data e hora do Pix
                            </label>
                            <input
                              id="pix-data-hora"
                              type="datetime-local"
                              required
                              value={dataHoraPix}
                              onChange={(e) => setDataHoraPix(e.target.value)}
                              className="mt-1.5 block w-full min-w-0 max-w-full appearance-none rounded-xl border border-[#cbd5e1] bg-white px-3.5 py-2.5 text-xs text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:ring-2 focus:ring-[#0066e6]/20"
                            />
                          </div>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={
                          enviandoComprovante ||
                          analisandoArquivo ||
                          Boolean(erroArquivo) ||
                          !arquivo ||
                          !statusCodigoPix?.valido
                        }
                        className="h-12 w-full rounded-xl bg-[#0066e6] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {analisandoArquivo
                          ? "Validando comprovante..."
                          : enviandoComprovante
                            ? "Confirmando pagamento..."
                            : "Confirmar pagamento Pix"}
                      </button>
                    </form>
                  )}

                {dados.permissoes.podeCancelar &&
                  dados.minhaInscricao?.status_pagamento === "pago" &&
                  !dados.minhaInscricao.pago_com_credito && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-100">
                      Você já pagou via Pix. Ao cancelar, o estorno ou crédito não é
                      automático — fale com o ADM para combinar.
                    </div>
                  )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <Link
                    href={`/lista?grupoId=${grupoId}`}
                    className="tap-target text-xs font-bold text-[#0066e6] hover:underline"
                  >
                    Ver lista completa →
                  </Link>

                  {dados.permissoes.podeCancelar ? (
                    <button
                      type="button"
                      disabled={enviando}
                      onClick={cancelarInscricao}
                      className="min-h-11 rounded-xl border border-red-200 px-3.5 py-2 text-xs font-bold text-red-700 transition hover:bg-red-50 disabled:opacity-60"
                    >
                      {enviando ? "Cancelando..." : "Cancelar minha inscrição"}
                    </button>
                  ) : (
                    <span className="text-xs text-[#5a6270]">
                      Prazo para cancelar encerrado. Fale com o ADM.
                    </span>
                  )}
                </div>
              </div>
            ) : jogo.status === "agendado" ? (
              <div className="space-y-3">
                <p className="text-sm text-[#5a6270]">
                  A lista ainda não abriu. Abertura prevista:{" "}
                  <strong className="capitalize text-[#1a1a2e]">
                    {formatarDataHoraFuso(jogo.abertura_prevista, fuso)}
                  </strong>
                  .
                </p>
                {dados.permissoes.podeLiberar && (
                  <button
                    type="button"
                    disabled={enviando}
                    onClick={liberarLista}
                    className="rounded-xl bg-[#0066e6] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
                  >
                    {enviando ? "Liberando..." : "Liberar lista agora"}
                  </button>
                )}
              </div>
            ) : jogo.status !== "aberto" ? (
              <p className="text-sm text-[#5a6270]">
                A lista está fechada no momento ({jogo.titulares + jogo.suplentes}/
                {jogo.vagas_totais ?? 20} inscritos).
              </p>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between rounded-xl bg-[#f4f7fc] px-4 py-3 text-xs">
                  <span className="text-[#5a6270]">
                    Sua posição atual:{" "}
                    <strong className="capitalize text-[#1a1a2e]">
                      {dados.membro?.posicao}
                    </strong>
                  </span>
                  <Link
                    href="/perfil"
                    className="font-bold text-[#0066e6] hover:underline"
                  >
                    Trocar antes de entrar
                  </Link>
                </div>

                <div>
                  <p className="mb-2 text-sm font-bold text-[#1a1a2e]">
                    Escolha a forma de pagamento
                  </p>
                  <div className="space-y-2.5">
                    {(() => {
                      const formasAceitas = dados?.grupo
                        .formas_pagamento_aceitas?.length
                        ? dados.grupo.formas_pagamento_aceitas
                        : (["pix", "dinheiro", "cartao"] as const);
                      const formaAtual = formasAceitas.includes(formaPagamento)
                        ? formaPagamento
                        : formasAceitas[0];
                      return OPCOES_PAGAMENTO.filter((op) =>
                        formasAceitas.includes(op.valor),
                      ).map((op) => {
                        const ativo = formaAtual === op.valor;
                        return (
                          <button
                            key={op.valor}
                            type="button"
                            onClick={() => setFormaPagamento(op.valor)}
                            className={`w-full rounded-xl border p-3.5 text-left transition ${
                              ativo
                                ? "border-[#0066e6] bg-[#e8f4ff]"
                                : "border-[#e2e8f0] bg-white hover:bg-[#f4f7fc]"
                            }`}
                          >
                            <p className="text-sm font-bold text-[#1a1a2e]">
                              {op.titulo}
                            </p>
                            <p className="text-xs text-[#5a6270]">
                              {op.descricao}
                            </p>
                          </button>
                        );
                      });
                    })()}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={enviando}
                  onClick={confirmarInscricao}
                  className="h-12 w-full rounded-xl bg-[#0066e6] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
                >
                  {enviando ? "Inscrevendo..." : "✓ Confirmar inscrição"}
                </button>
              </div>
            )}
          </div>
        </section>
      )}
      <VoltarMaisRodape />
    </PageContainer>
  );
}
