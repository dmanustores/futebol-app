"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, ChevronUp, Copy, MessageCircle, X } from "lucide-react";
import { ConfirmDialog } from "@/src/components/ConfirmDialog";
import {
  avaliarPendenciasMesesCaixa,
  calcularTimestampMovimentacaoManual,
  CATEGORIAS_ENTRADA,
  CATEGORIAS_SAIDA,
  formatarMesReferencia,
  navegarMes,
  obterLabelCategoriaCaixa,
  type ResumoCaixaMes,
} from "@/src/domain/caixa";
import { formatarMoedaReal as real } from "@/src/domain/moeda";
import {
  formatarDataHoraCurtaFuso,
  formatarDataHoraFuso,
} from "@/src/domain/tempo";

interface CaixaMesDados {
  id: string;
  ano: number;
  mes: number;
  status: "aberto" | "fechado";
  saldo_inicial: number;
  saldo_final: number | null;
  observacao_abertura: string | null;
  observacao_fechamento: string | null;
  aberto_por?: string | null;
  aberto_em: string;
  aberto_por_nome?: string | null;
  fechado_em: string | null;
  fechado_por_nome?: string | null;
}

interface MovimentacaoItem {
  id: string;
  tipo: "entrada" | "saida";
  categoria: string;
  descricao: string;
  valor: number;
  data_movimentacao: string;
  hora_movimentacao?: string | null;
  criado_por?: string | null;
  criado_em: string;
  criado_por_nome: string | null;
}

interface HistoricoCaixaItem {
  id: string;
  acao: string;
  entidade: string;
  usuarioNome: string | null;
  antes: Record<string, unknown> | null;
  depois: Record<string, unknown> | null;
  criado_em: string;
}

interface PixDetalheItem {
  id: string;
  jogadorNome: string;
  valor: number;
  origem: "manual" | "mercadopago";
  valorBrutoMp: number | null;
  taxaMp: number;
  dataHora: string;
  dataJogo: string | null;
}

interface MensalidadeDetalheItem {
  id: string;
  jogadorNome: string;
  valor: number;
  formaPagamento: string | null;
  origem: "manual" | "mercadopago";
  pagoEm: string | null;
}

interface MesDisponivel {
  id: string;
  ano: number;
  mes: number;
  status: "aberto" | "fechado";
  saldo_inicial: number;
  saldo_final: number | null;
}

interface CaixaResponse {
  grupo: { id: string; nome: string; fuso: string };
  periodo: { ano: number; mes: number };
  caixaMes: CaixaMesDados | null;
  resumo: ResumoCaixaMes | null;
  movimentacoes: MovimentacaoItem[];
  pixDetalhes?: PixDetalheItem[];
  mensalidadesDetalhes?: MensalidadeDetalheItem[];
  historicoCaixa?: HistoricoCaixaItem[];
  sugestaoSaldoInicial: number;
  mesAnteriorFechado: { ano: number; mes: number } | null;
  pixPrevistoNoMes: { total: number; quantidade: number };
  mesesDisponiveis: MesDisponivel[];
  permissoes: {
    podeGerenciarAdm: boolean;
    podeExcluirQualquerCaixa?: boolean;
    usuarioAtualId?: string;
  };
}

type RelatorioCaixaCard = "abertura" | "entradas" | "saidas" | "saldo" | null;

function formatarDataCurta(yyyyMmDd: string): string {
  const partes = yyyyMmDd.split("-");
  if (partes.length !== 3) return yyyyMmDd;
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

function dataIsoNoFuso(iso: string, fuso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: fuso,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  } catch {
    return iso.slice(0, 10);
  }
}

function dataPadraoParaPeriodo(ano: number, mes: number): string {
  const hoje = new Date();
  if (hoje.getFullYear() === ano && hoje.getMonth() + 1 === mes) {
    const d = String(hoje.getDate()).padStart(2, "0");
    const m = String(mes).padStart(2, "0");
    return `${ano}-${m}-${d}`;
  }
  return `${ano}-${String(mes).padStart(2, "0")}-01`;
}

function horaPadraoAgora(): string {
  const agora = new Date();
  return `${String(agora.getHours()).padStart(2, "0")}:${String(
    agora.getMinutes(),
  ).padStart(2, "0")}`;
}

function formatarDiaMesComHora(yyyyMmDd: string, hhMm: string): string {
  const partes = yyyyMmDd.split("-");
  if (partes.length !== 3) return `${yyyyMmDd}, ${hhMm}`;
  return `${partes[2]}/${partes[1]}, ${hhMm}`;
}

function sanitizarEntradaMoeda(valor: string, permitirNegativo = false): string {
  const limpo = valor.replace(/[^\d,.-]/g, "");
  const negativo = permitirNegativo && limpo.startsWith("-") ? "-" : "";
  const semSinal = limpo.replace(/-/g, "");
  const normalizado = semSinal.replace(/\./g, ",");
  const partes = normalizado.split(",");
  if (partes.length === 1) {
    return `${negativo}${partes[0]}`;
  }
  const inteira = partes[0];
  const decimal = partes.slice(1).join("").slice(0, 2);
  return `${negativo}${inteira},${decimal}`;
}

function parseValorMonetario(texto: string): number {
  const trimmed = texto.trim().replace(/\s+/g, "");
  if (!trimmed) return Number.NaN;
  const comPonto = trimmed.includes(",")
    ? trimmed.replace(/\./g, "").replace(",", ".")
    : trimmed;
  return Number(comPonto);
}

interface Props {
  grupoId: string;
  onNotificar: (msg: string, tipo: "sucesso" | "erro") => void;
}

export function CaixaMensalClient({ grupoId, onNotificar }: Props) {
  const agora = new Date();
  const [ano, setAno] = useState(agora.getFullYear());
  const [mes, setMes] = useState(agora.getMonth() + 1);
  const [dados, setDados] = useState<CaixaResponse | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);

  // Formulário de abertura
  const [saldoInicialInput, setSaldoInicialInput] = useState("");
  const [obsAbertura, setObsAbertura] = useState("");

  // Formulário de movimentação
  const [formMovAberto, setFormMovAberto] = useState(false);
  const [tipoMov, setTipoMov] = useState<"saida" | "entrada">("saida");
  const [categoriaMov, setCategoriaMov] = useState<string>("aluguel_campo");
  const [valorMov, setValorMov] = useState("");
  const [descricaoMov, setDescricaoMov] = useState("");
  const [dataMov, setDataMov] = useState(() =>
    dataPadraoParaPeriodo(agora.getFullYear(), agora.getMonth() + 1),
  );
  const [horaMov, setHoraMov] = useState(() => horaPadraoAgora());

  // Confirmação de fechamento inline
  const [confirmandoFechamento, setConfirmandoFechamento] = useState(false);
  const [obsFechamento, setObsFechamento] = useState("");
  const [confirmacaoCaixa, setConfirmacaoCaixa] = useState<
    | { tipo: "excluir_mov"; mov: MovimentacaoItem }
    | { tipo: "excluir_abertura" }
    | { tipo: "abrir_mes_com_pix"; saldoNum: number }
    | { tipo: "reabrir_mes" }
    | null
  >(null);
  const [historicoExpandido, setHistoricoExpandido] = useState(false);
  const [relatorioCard, setRelatorioCard] = useState<RelatorioCaixaCard>(null);
  const [filtroEntradasRelatorio, setFiltroEntradasRelatorio] = useState<
    "todas" | "pix" | "mensalidades" | "manuais"
  >("todas");
  const [extratoExpandido, setExtratoExpandido] = useState(false);
  const [extratoOrdem, setExtratoOrdem] = useState<"crescente" | "decrescente">(
    "crescente",
  );
  const [extratoFiltro, setExtratoFiltro] = useState<
    "tudo" | "entradas" | "saidas" | "manuais"
  >("tudo");
  const [copiadoExtrato, setCopiadoExtrato] = useState(false);

  function toggleRelatorio(card: Exclude<RelatorioCaixaCard, null>) {
    setRelatorioCard((atual) => (atual === card ? null : card));
    setFiltroEntradasRelatorio("todas");
  }

  const carregar = useCallback(
    async (idGrupo: string, anoAlvo: number, mesAlvo: number) => {
      try {
        const res = await fetch(
          `/api/grupos/${idGrupo}/caixa?ano=${anoAlvo}&mes=${mesAlvo}`,
        );
        const json = await res.json();
        if (!res.ok) {
          onNotificar(json.erro || "Erro ao carregar caixa do mês.", "erro");
          setDados(null);
          return;
        }
        const resposta = json as CaixaResponse;
        setDados(resposta);
        setSaldoInicialInput(
          resposta.sugestaoSaldoInicial !== 0
            ? resposta.sugestaoSaldoInicial.toFixed(2).replace(".", ",")
            : "",
        );
        setValorMov("");
        setDataMov(dataPadraoParaPeriodo(anoAlvo, mesAlvo));
        setConfirmandoFechamento(false);
        setObsFechamento("");
      } catch {
        onNotificar("Erro de conexão ao carregar o caixa.", "erro");
      } finally {
        setCarregando(false);
      }
    },
    [onNotificar],
  );

  useEffect(() => {
    if (!grupoId) return;
    let ativo = true;
    (async () => {
      await carregar(grupoId, ano, mes);
      if (!ativo) return;
    })();
    return () => {
      ativo = false;
    };
  }, [grupoId, ano, mes, carregar]);

  function mudarPeriodo(novoAno: number, novoMes: number) {
    setCarregando(true);
    setRelatorioCard(null);
    setAno(novoAno);
    setMes(novoMes);
  }

  const relatorioDados = useMemo(() => {
    if (!dados?.caixaMes || !dados.resumo) {
      return {
        entradas: [] as Array<{
          id: string;
          origemTipo: "pix" | "mensalidades" | "manuais";
          titulo: string;
          subtitulo: string;
          dataTexto: string;
          timestampMs: number;
          valor: number;
        }>,
        saidas: [] as Array<{
          id: string;
          titulo: string;
          subtitulo: string;
          dataTexto: string;
          timestampMs: number;
          valor: number;
        }>,
        todas: [] as Array<{
          id: string;
          direcao: "entrada" | "saida";
          titulo: string;
          subtitulo: string;
          dataTexto: string;
          timestampMs: number;
          valor: number;
          movOriginal: MovimentacaoItem | null;
        }>,
        comSaldoCrescente: [] as Array<{
          id: string;
          direcao: "entrada" | "saida";
          titulo: string;
          subtitulo: string;
          dataTexto: string;
          timestampMs: number;
          valor: number;
          movOriginal: MovimentacaoItem | null;
          anteriorAbertura: boolean;
          saldoApos: number;
        }>,
      };
    }

    const fuso = dados.grupo.fuso;
    const entradas: Array<{
      id: string;
      origemTipo: "pix" | "mensalidades" | "manuais";
      titulo: string;
      subtitulo: string;
      dataTexto: string;
      timestampMs: number;
      valor: number;
    }> = [];

    for (const p of dados.pixDetalhes ?? []) {
      const ms = Date.parse(p.dataHora) || 0;
      const origemLabel =
        p.origem === "mercadopago"
          ? `Pix Mercado Pago${p.taxaMp > 0 ? ` (taxa ${real(p.taxaMp)})` : ""}`
          : "Pix manual";
      entradas.push({
        id: `pix-${p.id}`,
        origemTipo: "pix",
        titulo: p.jogadorNome,
        subtitulo: origemLabel,
        dataTexto: formatarDataHoraCurtaFuso(p.dataHora, fuso),
        timestampMs: ms,
        valor: p.valor,
      });
    }

    for (const m of dados.mensalidadesDetalhes ?? []) {
      const ms = m.pagoEm ? Date.parse(m.pagoEm) || 0 : 0;
      const origemLabel =
        m.origem === "mercadopago"
          ? "Mensalidade · Mercado Pago"
          : `Mensalidade${m.formaPagamento ? ` · ${m.formaPagamento}` : ""}`;
      entradas.push({
        id: `mens-${m.id}`,
        origemTipo: "mensalidades",
        titulo: m.jogadorNome,
        subtitulo: origemLabel,
        dataTexto: m.pagoEm
          ? formatarDataHoraCurtaFuso(m.pagoEm, fuso)
          : `${String(dados.periodo.mes).padStart(2, "0")}/${dados.periodo.ano}`,
        timestampMs: ms,
        valor: m.valor,
      });
    }

    const saidas: Array<{
      id: string;
      titulo: string;
      subtitulo: string;
      dataTexto: string;
      timestampMs: number;
      valor: number;
    }> = [];

    for (const mov of dados.movimentacoes) {
      const horaInformada = mov.hora_movimentacao?.trim() || null;
      const mesmoDia = dataIsoNoFuso(mov.criado_em, fuso) === mov.data_movimentacao;
      const ms = calcularTimestampMovimentacaoManual({
        data_movimentacao: mov.data_movimentacao,
        hora_movimentacao: horaInformada,
        criado_em: mov.criado_em,
        fuso,
      });
      const sub = `${obterLabelCategoriaCaixa(mov.categoria)}${
        mov.criado_por_nome ? ` · por ${mov.criado_por_nome}` : ""
      }`;
      const dataTexto = horaInformada
        ? formatarDiaMesComHora(mov.data_movimentacao, horaInformada)
        : mesmoDia
          ? formatarDataHoraCurtaFuso(mov.criado_em, fuso)
          : `${formatarDataCurta(mov.data_movimentacao)} (lançado ${formatarDataHoraCurtaFuso(mov.criado_em, fuso)})`;
      if (mov.tipo === "entrada") {
        entradas.push({
          id: `mov-${mov.id}`,
          origemTipo: "manuais",
          titulo: mov.descricao,
          subtitulo: sub,
          dataTexto,
          timestampMs: ms,
          valor: mov.valor,
        });
      } else {
        saidas.push({
          id: `mov-${mov.id}`,
          titulo: mov.descricao,
          subtitulo: sub,
          dataTexto,
          timestampMs: ms,
          valor: mov.valor,
        });
      }
    }

    entradas.sort((a, b) => b.timestampMs - a.timestampMs);
    saidas.sort((a, b) => b.timestampMs - a.timestampMs);

    const todas = [
      ...entradas.map((e) => ({
        id: e.id,
        direcao: "entrada" as const,
        titulo: e.titulo,
        subtitulo: e.subtitulo,
        dataTexto: e.dataTexto,
        timestampMs: e.timestampMs,
        valor: e.valor,
        movOriginal:
          e.origemTipo === "manuais"
            ? dados.movimentacoes.find((m) => `mov-${m.id}` === e.id) ?? null
            : null,
      })),
      ...saidas.map((s) => ({
        id: s.id,
        direcao: "saida" as const,
        titulo: s.titulo,
        subtitulo: s.subtitulo,
        dataTexto: s.dataTexto,
        timestampMs: s.timestampMs,
        valor: s.valor,
        movOriginal:
          dados.movimentacoes.find((m) => `mov-${m.id}` === s.id) ?? null,
      })),
    ].sort((a, b) => b.timestampMs - a.timestampMs);

    // Calcula saldo acumulado em ordem cronológica apenas a partir da abertura do caixa
    const abertoEmMs = dados.caixaMes?.aberto_em
      ? Date.parse(dados.caixaMes.aberto_em) || 0
      : 0;
    const emOrdemCrescente = [...todas].sort(
      (a, b) => a.timestampMs - b.timestampMs,
    );
    let saldoAntesAbertura = 0;
    let saldoCorrente = Number(dados.resumo.saldoInicial) || 0;
    const comSaldoCrescente = emOrdemCrescente.map((item) => {
      const anteriorAbertura =
        abertoEmMs > 0 && item.timestampMs > 0 && item.timestampMs < abertoEmMs;
      if (anteriorAbertura) {
        saldoAntesAbertura =
          item.direcao === "entrada"
            ? Math.round((saldoAntesAbertura + item.valor + Number.EPSILON) * 100) /
              100
            : Math.round((saldoAntesAbertura - item.valor + Number.EPSILON) * 100) /
              100;
        return {
          ...item,
          anteriorAbertura: true,
          saldoApos: saldoAntesAbertura,
        };
      }
      saldoCorrente =
        item.direcao === "entrada"
          ? Math.round((saldoCorrente + item.valor + Number.EPSILON) * 100) /
            100
          : Math.round((saldoCorrente - item.valor + Number.EPSILON) * 100) /
            100;
      return {
        ...item,
        anteriorAbertura: false,
        saldoApos: saldoCorrente,
      };
    });

    return { entradas, saidas, todas, comSaldoCrescente };
  }, [dados]);

  function trocarTipoMov(novoTipo: "saida" | "entrada") {
    setTipoMov(novoTipo);
    setCategoriaMov(
      novoTipo === "saida"
        ? CATEGORIAS_SAIDA[0].valor
        : CATEGORIAS_ENTRADA[0].valor,
    );
  }

  async function executarAbrirMes(saldoNum: number) {
    setEnviando(true);
    try {
      const res = await fetch(`/api/grupos/${grupoId}/caixa`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ano,
          mes,
          saldo_inicial: saldoNum,
          observacao_abertura: obsAbertura.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onNotificar(json.erro || "Não foi possível abrir o mês.", "erro");
        return;
      }
      setConfirmacaoCaixa(null);
      setObsAbertura("");
      onNotificar(
        `Caixa de ${formatarMesReferencia(ano, mes)} aberto com sucesso.`,
        "sucesso",
      );
      await carregar(grupoId, ano, mes);
    } catch {
      onNotificar("Erro de conexão.", "erro");
    } finally {
      setEnviando(false);
    }
  }

  async function abrirMes(e: React.FormEvent) {
    e.preventDefault();
    const saldoNum =
      saldoInicialInput.trim() === ""
        ? 0
        : parseValorMonetario(saldoInicialInput);
    if (Number.isNaN(saldoNum)) {
      onNotificar("Informe um saldo inicial válido (ex.: 150,00).", "erro");
      return;
    }

    if ((dados?.pixPrevistoNoMes.quantidade ?? 0) > 0) {
      setConfirmacaoCaixa({ tipo: "abrir_mes_com_pix", saldoNum });
      return;
    }

    await executarAbrirMes(saldoNum);
  }

  async function registrarMovimentacao(e: React.FormEvent) {
    e.preventDefault();
    if (!dados?.caixaMes) return;

    const valorNum = parseValorMonetario(valorMov);
    if (Number.isNaN(valorNum) || valorNum <= 0) {
      onNotificar("Informe um valor maior que zero.", "erro");
      return;
    }
      if (descricaoMov.trim().length < 2) {
        onNotificar("Informe uma descrição para o lançamento.", "erro");
        return;
      }
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(horaMov.trim())) {
        onNotificar("Informe a hora da movimentação (HH:MM).", "erro");
        return;
      }

      setEnviando(true);
      try {
        const res = await fetch(
          `/api/grupos/${grupoId}/caixa/${dados.caixaMes.id}/movimentacoes`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              tipo: tipoMov,
              categoria: categoriaMov,
              descricao: descricaoMov.trim(),
              valor: valorNum,
              data_movimentacao: dataMov,
              hora_movimentacao: horaMov.trim(),
            }),
          },
        );
      const json = await res.json();
      if (!res.ok) {
        onNotificar(json.erro || "Não foi possível registrar.", "erro");
        return;
      }
      setValorMov("");
      setDescricaoMov("");
      onNotificar(
        tipoMov === "saida" ? "Saída registrada no caixa." : "Entrada registrada no caixa.",
        "sucesso",
      );
      await carregar(grupoId, ano, mes);
    } catch {
      onNotificar("Erro de conexão.", "erro");
    } finally {
      setEnviando(false);
    }
  }

  function excluirMovimentacao(mov: MovimentacaoItem) {
    if (!dados?.caixaMes) return;
    setConfirmacaoCaixa({ tipo: "excluir_mov", mov });
  }

  async function executarExcluirMovimentacao(mov: MovimentacaoItem) {
    if (!dados?.caixaMes) return;
    setEnviando(true);
    try {
      const res = await fetch(
        `/api/grupos/${grupoId}/caixa/${dados.caixaMes.id}/movimentacoes/${mov.id}`,
        { method: "DELETE" },
      );
      const json = await res.json();
      if (!res.ok) {
        onNotificar(json.erro || "Não foi possível excluir.", "erro");
        return;
      }
      setConfirmacaoCaixa(null);
      onNotificar("Lançamento excluído.", "sucesso");
      await carregar(grupoId, ano, mes);
    } catch {
      onNotificar("Erro de conexão.", "erro");
    } finally {
      setEnviando(false);
    }
  }

  async function fecharMes() {
    if (!dados?.caixaMes) return;
    setEnviando(true);
    try {
      const res = await fetch(
        `/api/grupos/${grupoId}/caixa/${dados.caixaMes.id}/fechar`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            observacao_fechamento: obsFechamento.trim() || undefined,
          }),
        },
      );
      const json = await res.json();
      if (!res.ok) {
        onNotificar(json.erro || "Não foi possível fechar o mês.", "erro");
        return;
      }
      onNotificar(
        `Caixa de ${formatarMesReferencia(ano, mes)} fechado.`,
        "sucesso",
      );
      await carregar(grupoId, ano, mes);
    } catch {
      onNotificar("Erro de conexão.", "erro");
    } finally {
      setEnviando(false);
    }
  }

  async function executarExcluirAbertura() {
    if (!dados?.caixaMes) return;
    setEnviando(true);
    try {
      const res = await fetch(
        `/api/grupos/${grupoId}/caixa/${dados.caixaMes.id}`,
        { method: "DELETE" },
      );
      const json = await res.json();
      if (!res.ok) {
        onNotificar(
          json.erro || "Não foi possível excluir a abertura do caixa.",
          "erro",
        );
        return;
      }
      setConfirmacaoCaixa(null);
      onNotificar("Abertura do caixa excluída.", "sucesso");
      await carregar(grupoId, ano, mes);
    } catch {
      onNotificar("Erro de conexão.", "erro");
    } finally {
      setEnviando(false);
    }
  }

  function reabrirMes() {
    if (!dados?.caixaMes) return;
    setConfirmacaoCaixa({ tipo: "reabrir_mes" });
  }

  async function executarReabrirMes() {
    if (!dados?.caixaMes) return;
    setEnviando(true);
    try {
      const res = await fetch(
        `/api/grupos/${grupoId}/caixa/${dados.caixaMes.id}/reabrir`,
        { method: "POST" },
      );
      const json = await res.json();
      if (!res.ok) {
        onNotificar(json.erro || "Não foi possível reabrir o mês.", "erro");
        return;
      }
      setConfirmacaoCaixa(null);
      onNotificar("Mês reaberto para lançamentos.", "sucesso");
      await carregar(grupoId, ano, mes);
    } catch {
      onNotificar("Erro de conexão.", "erro");
    } finally {
      setEnviando(false);
    }
  }

  const anterior = navegarMes(ano, mes, -1);
  const proximo = navegarMes(ano, mes, 1);
  const categoriasAtuais =
    tipoMov === "saida" ? CATEGORIAS_SAIDA : CATEGORIAS_ENTRADA;
  const pendenciasMeses =
    dados?.permissoes.podeGerenciarAdm
      ? avaliarPendenciasMesesCaixa({
          mesesDisponiveis: dados.mesesDisponiveis,
          anoAtual: agora.getFullYear(),
          mesAtual: agora.getMonth() + 1,
        })
      : { mesAnteriorAberto: null, mesAtualNaoAberto: null };

  const podeExcluirMov = (mov: MovimentacaoItem): boolean => {
    if (!dados || dados.caixaMes?.status !== "aberto") return false;
    if (dados.permissoes.podeExcluirQualquerCaixa) return true;
    return Boolean(
      dados.permissoes.podeGerenciarAdm &&
        dados.permissoes.usuarioAtualId &&
        mov.criado_por === dados.permissoes.usuarioAtualId,
    );
  };

  const podeExcluirAbertura = Boolean(
    dados?.caixaMes?.status === "aberto" &&
      (dados.permissoes.podeExcluirQualquerCaixa ||
        (dados.permissoes.podeGerenciarAdm &&
          dados.permissoes.usuarioAtualId &&
          dados.caixaMes.aberto_por === dados.permissoes.usuarioAtualId)),
  );

  return (
    <div className="space-y-5">
      <ConfirmDialog
        aberto={confirmacaoCaixa !== null}
        titulo={
          confirmacaoCaixa?.tipo === "excluir_mov"
            ? `Excluir lançamento "${confirmacaoCaixa.mov.descricao}"?`
            : confirmacaoCaixa?.tipo === "excluir_abertura"
              ? `Excluir abertura de ${formatarMesReferencia(ano, mes)}?`
              : confirmacaoCaixa?.tipo === "abrir_mes_com_pix"
                ? `Confirmar abertura com ${real(confirmacaoCaixa.saldoNum)}?`
                : `Reabrir caixa de ${formatarMesReferencia(ano, mes)}?`
        }
        descricao={
          confirmacaoCaixa?.tipo === "excluir_mov"
            ? `O lançamento de ${real(confirmacaoCaixa.mov.valor)} será removido permanentemente deste mês.`
            : confirmacaoCaixa?.tipo === "excluir_abertura"
              ? "A abertura deste mês será removida permanentemente (só é possível se não houver lançamentos manuais vinculados)."
              : confirmacaoCaixa?.tipo === "abrir_mes_com_pix"
                ? `Já existem ${dados?.pixPrevistoNoMes.quantidade ?? 0} Pix recebidos antes desta abertura de Caixa (${real(dados?.pixPrevistoNoMes.total ?? 0)}). O saldo inicial informado já considera esses recebimentos? Apenas novos Pix a partir de agora serão somados.`
                : "O mês voltará a aceitar novos lançamentos e ajustes até ser fechado novamente."
        }
        labelConfirmar={
          confirmacaoCaixa?.tipo === "excluir_mov"
            ? "Sim, excluir lançamento"
            : confirmacaoCaixa?.tipo === "excluir_abertura"
              ? "Sim, excluir abertura"
              : confirmacaoCaixa?.tipo === "abrir_mes_com_pix"
                ? "Sim, abrir caixa"
                : "Reabrir caixa"
        }
        variante={
          confirmacaoCaixa?.tipo === "excluir_mov" ||
          confirmacaoCaixa?.tipo === "excluir_abertura"
            ? "destrutivo"
            : "primario"
        }
        processando={enviando}
        onCancelar={() => setConfirmacaoCaixa(null)}
        onConfirmar={() => {
          if (!confirmacaoCaixa) return;
          if (confirmacaoCaixa.tipo === "excluir_mov") {
            return executarExcluirMovimentacao(confirmacaoCaixa.mov);
          }
          if (confirmacaoCaixa.tipo === "excluir_abertura") {
            return executarExcluirAbertura();
          }
          if (confirmacaoCaixa.tipo === "abrir_mes_com_pix") {
            return executarAbrirMes(confirmacaoCaixa.saldoNum);
          }
          return executarReabrirMes();
        }}
      />
      {/* Navegação de período */}
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-4">
        <div className="flex w-full items-center justify-between gap-2 sm:max-w-md">
          <button
            type="button"
            onClick={() => mudarPeriodo(anterior.ano, anterior.mes)}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-sm font-bold text-[#1a1a2e] transition hover:bg-[#f1f5f9]"
            aria-label="Mês anterior"
          >
            ←
          </button>
          <div className="min-w-0 flex-1 text-center">
            <p className="text-base font-extrabold text-[#1a1a2e]">
              {formatarMesReferencia(ano, mes)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => mudarPeriodo(proximo.ano, proximo.mes)}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-sm font-bold text-[#1a1a2e] transition hover:bg-[#f1f5f9]"
            aria-label="Próximo mês"
          >
            →
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          {dados?.caixaMes ? (
            <span
              className={`rounded-xl border px-3.5 py-1.5 text-xs font-bold ${
                dados.caixaMes.status === "aberto"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:text-emerald-300"
                  : "border-red-300 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-950/50 dark:text-red-300"
              }`}
            >
              {dados.caixaMes.status === "aberto" ? "Mês aberto" : "Mês fechado"}
            </span>
          ) : (
            !carregando && (
              <span className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-1.5 text-xs font-bold text-red-700 dark:border-red-500/40 dark:bg-red-950/50 dark:text-red-300">
                Não aberto
              </span>
            )
          )}

          {dados?.permissoes.podeGerenciarAdm &&
            dados.caixaMes?.status === "aberto" && (
              <button
                type="button"
                disabled={enviando}
                onClick={() => setConfirmandoFechamento((v) => !v)}
                className="inline-flex min-h-11 items-center rounded-xl border border-[#0066e6] bg-[#0066e6] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#0052bd] disabled:opacity-50"
              >
                Fechar mês
              </button>
            )}

          {dados?.permissoes.podeGerenciarAdm &&
            dados.caixaMes?.status === "fechado" && (
              <button
                type="button"
                disabled={enviando}
                onClick={reabrirMes}
                className="inline-flex min-h-11 items-center rounded-xl border border-[#cbd5e1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1a1a2e] transition hover:bg-[#f4f7fc] disabled:opacity-50"
              >
                Reabrir mês
              </button>
            )}
        </div>
      </div>

      {/* Avisos de fechamento / abertura para ADM */}
      {dados?.permissoes.podeGerenciarAdm &&
        (pendenciasMeses.mesAnteriorAberto ||
          pendenciasMeses.mesAtualNaoAberto) && (
          <div className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-center text-xs text-amber-950">
            {pendenciasMeses.mesAnteriorAberto && (
              <div className="flex flex-col items-center justify-center gap-2">
                <p>
                  <strong>Atenção ADM:</strong> o caixa de{" "}
                  <strong>
                    {formatarMesReferencia(
                      pendenciasMeses.mesAnteriorAberto.ano,
                      pendenciasMeses.mesAnteriorAberto.mes,
                    )}
                  </strong>{" "}
                  ainda está aberto. Feche o mês anterior para consolidar o
                  saldo final.
                </p>
                {(ano !== pendenciasMeses.mesAnteriorAberto.ano ||
                  mes !== pendenciasMeses.mesAnteriorAberto.mes) && (
                  <button
                    type="button"
                    onClick={() =>
                      mudarPeriodo(
                        pendenciasMeses.mesAnteriorAberto!.ano,
                        pendenciasMeses.mesAnteriorAberto!.mes,
                      )
                    }
                    className="inline-flex min-h-11 items-center rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-bold text-amber-950 transition hover:bg-amber-100 lg:min-h-9"
                  >
                    Ir para{" "}
                    {String(pendenciasMeses.mesAnteriorAberto.mes).padStart(
                      2,
                      "0",
                    )}
                    /{pendenciasMeses.mesAnteriorAberto.ano}
                  </button>
                )}
              </div>
            )}
            {pendenciasMeses.mesAtualNaoAberto && (
              <div className="flex flex-col items-center justify-center gap-2">
                <p>
                  <strong>Mês atual não aberto:</strong> o caixa de{" "}
                  <strong>
                    {formatarMesReferencia(
                      pendenciasMeses.mesAtualNaoAberto.ano,
                      pendenciasMeses.mesAtualNaoAberto.mes,
                    )}
                  </strong>{" "}
                  ainda não foi aberto pelo ADM.
                </p>
                {(ano !== pendenciasMeses.mesAtualNaoAberto.ano ||
                  mes !== pendenciasMeses.mesAtualNaoAberto.mes) && (
                  <button
                    type="button"
                    onClick={() =>
                      mudarPeriodo(
                        pendenciasMeses.mesAtualNaoAberto!.ano,
                        pendenciasMeses.mesAtualNaoAberto!.mes,
                      )
                    }
                    className="inline-flex min-h-11 items-center rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-bold text-amber-950 transition hover:bg-amber-100 lg:min-h-9"
                  >
                    Ir para{" "}
                    {String(pendenciasMeses.mesAtualNaoAberto.mes).padStart(
                      2,
                      "0",
                    )}
                    /{pendenciasMeses.mesAtualNaoAberto.ano}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

      {/* Histórico rápido de meses existentes */}
      {dados && dados.mesesDisponiveis.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-semibold uppercase tracking-wider text-[#5a6270]">
            Histórico:
          </span>
          {dados.mesesDisponiveis.slice(0, 8).map((m) => {
            const ativo = m.ano === ano && m.mes === mes;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => mudarPeriodo(m.ano, m.mes)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  ativo
                    ? "bg-[#0066e6] text-white"
                    : "border border-[#e2e8f0] bg-white text-[#5a6270] hover:bg-[#f4f7fc]"
                }`}
              >
                {String(m.mes).padStart(2, "0")}/{m.ano}{" "}
                {m.status === "fechado" ? "•" : ""}
              </button>
            );
          })}
        </div>
      )}

      {carregando ? (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-sm text-[#5a6270]">
          Carregando caixa...
        </div>
      ) : !dados ? (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-sm text-[#5a6270]">
          Não foi possível carregar o caixa deste grupo.
        </div>
      ) : !dados.caixaMes ? (
        /* Mês ainda não aberto */
        <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-[#1a1a2e]">
              Abrir caixa de {formatarMesReferencia(ano, mes)}
            </h2>
            <p className="mt-1 text-sm text-[#5a6270]">
              Os novos recebimentos Pix válidos a partir da abertura entram
              automaticamente no caixa.{" "}
              {dados.pixPrevistoNoMes.quantidade > 0 && (
                <span className="font-semibold text-[#0066e6]">
                  Já existem {dados.pixPrevistoNoMes.quantidade} Pix recebidos
                  antes desta abertura ({real(dados.pixPrevistoNoMes.total)}) —
                  informe abaixo o saldo real atual da conta.
                </span>
              )}
            </p>
          </div>

          {dados.permissoes.podeGerenciarAdm ? (
            <form onSubmit={abrirMes} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="caixa-saldo-inicial"
                    className="block text-xs font-semibold uppercase tracking-wider text-[#5a6270]"
                  >
                    Saldo inicial em caixa (R$)
                  </label>
                  <input
                    id="caixa-saldo-inicial"
                    name="caixa_saldo_inicial"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={saldoInicialInput}
                    onChange={(e) =>
                      setSaldoInicialInput(
                        sanitizarEntradaMoeda(e.target.value, true),
                      )
                    }
                    placeholder="0,00"
                    className="mt-1 w-full rounded-xl border border-[#cbd5e1] bg-white px-3.5 py-2 text-sm font-semibold text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                  />
                  <p className="mt-1 text-xs text-[#5a6270]">
                    {dados.mesAnteriorFechado
                      ? `Sugerido do fechamento de ${formatarMesReferencia(
                          dados.mesAnteriorFechado.ano,
                          dados.mesAnteriorFechado.mes,
                        )}.`
                      : "Informe quanto dinheiro já existe em caixa hoje (ou 0,00)."}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="caixa-obs-abertura"
                    className="block text-xs font-semibold uppercase tracking-wider text-[#5a6270]"
                  >
                    Observação de abertura (opcional)
                  </label>
                  <input
                    id="caixa-obs-abertura"
                    type="text"
                    value={obsAbertura}
                    onChange={(e) => setObsAbertura(e.target.value)}
                    placeholder="Ex.: Sobra em espécie / conta Pix"
                    maxLength={300}
                    className="mt-1 w-full rounded-xl border border-[#cbd5e1] bg-white px-3.5 py-2 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={enviando}
                className="rounded-xl bg-[#0066e6] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#0052bd] disabled:opacity-50"
              >
                {enviando
                  ? "Abrindo..."
                  : `Abrir caixa de ${formatarMesReferencia(ano, mes)}`}
              </button>
            </form>
          ) : (
            <p className="rounded-xl bg-[#f4f7fc] p-4 text-sm text-[#5a6270]">
              O administrador ainda não abriu o caixa deste mês.
            </p>
          )}
        </section>
      ) : (
        /* Mês aberto ou fechado */
        <>
          {/* Painel de confirmação de fechamento */}
          {confirmandoFechamento && dados.resumo && (
            <section className="rounded-2xl border border-[#021849]/20 bg-[#f8fafc] p-5 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-[#021849]">
                  Confirmar fechamento de {formatarMesReferencia(ano, mes)}
                </h3>
                <p className="mt-1 text-xs text-[#5a6270]">
                  O saldo final de{" "}
                  <strong className="text-[#1a1a2e]">
                    {real(dados.resumo.saldoAtual)}
                  </strong>{" "}
                  será congelado e usado como sugestão de saldo inicial para o
                  próximo mês.
                </p>
              </div>

              <input
                type="text"
                value={obsFechamento}
                onChange={(e) => setObsFechamento(e.target.value)}
                placeholder="Observação do fechamento (opcional)"
                maxLength={300}
                className="w-full rounded-xl border border-[#cbd5e1] bg-white px-3.5 py-2 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6]"
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={enviando}
                  onClick={fecharMes}
                  className="rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#0052bd] disabled:opacity-50"
                >
                  {enviando ? "Fechando..." : "Confirmar fechamento"}
                </button>
                <button
                  type="button"
                  disabled={enviando}
                  onClick={() => setConfirmandoFechamento(false)}
                  className="rounded-xl border border-[#cbd5e1] bg-white px-4 py-2 text-xs font-semibold text-[#5a6270] transition hover:bg-[#f1f5f9]"
                >
                  Cancelar
                </button>
              </div>
            </section>
          )}

          {/* Banner quando mês fechado */}
          {dados.caixaMes.status === "fechado" && (
            <div className="rounded-2xl border border-[#cbd5e1] bg-[#f8fafc] p-4 text-xs text-[#5a6270]">
              <p className="font-semibold text-[#021849]">
                Mês fechado
                {dados.caixaMes.fechado_em
                  ? ` em ${formatarDataHoraFuso(
                      dados.caixaMes.fechado_em,
                      dados.grupo.fuso,
                    )}`
                  : ""}
                .
              </p>
              {dados.caixaMes.observacao_fechamento && (
                <p className="mt-1">
                  Observação: {dados.caixaMes.observacao_fechamento}
                </p>
              )}
            </div>
          )}

          {/* Cards de resumo clicáveis com relatório detalhado */}
          {dados.resumo && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <button
                type="button"
                onClick={() => toggleRelatorio("abertura")}
                aria-expanded={relatorioCard === "abertura"}
                className={`group flex flex-col justify-between rounded-2xl border p-4 text-left transition active:scale-[0.98] ${
                  relatorioCard === "abertura"
                    ? "border-[#0066e6] bg-[#f0f7ff] ring-2 ring-[#0066e6]/20 dark:border-[#38bdf8] dark:bg-[#0d2244] dark:ring-[#38bdf8]/20"
                    : "border-[#e2e8f0] bg-white hover:border-[#0066e6]/50 dark:border-[#1e3a5f] dark:bg-[#0d1c36] dark:hover:border-[#38bdf8]/50"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#5a6270] dark:text-[#94a3b8]">
                    Saldo inicial
                  </p>
                  {relatorioCard === "abertura" ? (
                    <ChevronUp size={14} className="shrink-0 text-[#0066e6] dark:text-[#38bdf8]" />
                  ) : (
                    <ChevronDown size={14} className="shrink-0 text-[#94a3b8] group-hover:text-[#0066e6] dark:group-hover:text-[#38bdf8]" />
                  )}
                </div>
                <p className="mt-1.5 text-xl font-extrabold text-[#1a1a2e] dark:text-white">
                  {real(dados.resumo.saldoInicial)}
                </p>
                <p className="mt-0.5 text-[11px] text-[#5a6270] dark:text-[#94a3b8]">
                  aberto em {formatarDataHoraCurtaFuso(dados.caixaMes.aberto_em, dados.grupo.fuso)}
                </p>
              </button>

              <button
                type="button"
                onClick={() => toggleRelatorio("entradas")}
                aria-expanded={relatorioCard === "entradas"}
                className={`group flex flex-col justify-between rounded-2xl border p-4 text-left transition active:scale-[0.98] ${
                  relatorioCard === "entradas"
                    ? "border-[#0066e6] bg-[#f0f7ff] ring-2 ring-[#0066e6]/20 dark:border-[#38bdf8] dark:bg-[#0d2244] dark:ring-[#38bdf8]/20"
                    : "border-[#e2e8f0] bg-white hover:border-[#0066e6]/50 dark:border-[#1e3a5f] dark:bg-[#0d1c36] dark:hover:border-[#38bdf8]/50"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#5a6270] dark:text-[#94a3b8]">
                    Entradas
                  </p>
                  {relatorioCard === "entradas" ? (
                    <ChevronUp size={14} className="shrink-0 text-[#0066e6] dark:text-[#38bdf8]" />
                  ) : (
                    <ChevronDown size={14} className="shrink-0 text-[#94a3b8] group-hover:text-[#0066e6] dark:group-hover:text-[#38bdf8]" />
                  )}
                </div>
                <p className="mt-1.5 text-xl font-extrabold text-[#0066e6] dark:text-[#38bdf8]">
                  {real(dados.resumo.totalEntradas)}
                </p>
                <p className="mt-0.5 text-[11px] text-[#5a6270] dark:text-[#94a3b8]">
                  {relatorioDados.entradas.length > 0
                    ? `${relatorioDados.entradas.length} registro(s) · ver linhas`
                    : "sem entradas"}
                </p>
              </button>

              <button
                type="button"
                onClick={() => toggleRelatorio("saidas")}
                aria-expanded={relatorioCard === "saidas"}
                className={`group flex flex-col justify-between rounded-2xl border p-4 text-left transition active:scale-[0.98] ${
                  relatorioCard === "saidas"
                    ? "border-rose-500 bg-rose-50/70 ring-2 ring-rose-500/20 dark:border-rose-400 dark:bg-rose-950/30 dark:ring-rose-400/20"
                    : "border-[#e2e8f0] bg-white hover:border-rose-400/60 dark:border-[#1e3a5f] dark:bg-[#0d1c36] dark:hover:border-rose-400/50"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#5a6270] dark:text-[#94a3b8]">
                    Saídas
                  </p>
                  {relatorioCard === "saidas" ? (
                    <ChevronUp size={14} className="shrink-0 text-rose-600 dark:text-rose-400" />
                  ) : (
                    <ChevronDown size={14} className="shrink-0 text-[#94a3b8] group-hover:text-rose-600 dark:group-hover:text-rose-400" />
                  )}
                </div>
                <p className="mt-1.5 text-xl font-extrabold text-red-700 dark:text-rose-400">
                  {real(dados.resumo.totalSaidas)}
                </p>
                <p className="mt-0.5 text-[11px] text-[#5a6270] dark:text-[#94a3b8]">
                  {relatorioDados.saidas.length > 0
                    ? `${relatorioDados.saidas.length} saída(s) · ver linhas`
                    : "campo / retiradas"}
                </p>
              </button>

              <button
                type="button"
                onClick={() => toggleRelatorio("saldo")}
                aria-expanded={relatorioCard === "saldo"}
                className={`group flex flex-col justify-between rounded-2xl border p-4 text-left transition active:scale-[0.98] ${
                  relatorioCard === "saldo"
                    ? "border-[#0066e6] bg-[#f0f7ff] ring-2 ring-[#0066e6]/20 dark:border-[#38bdf8] dark:bg-[#0d2244] dark:ring-[#38bdf8]/20"
                    : "border-[#e2e8f0] bg-white hover:border-[#0066e6]/50 dark:border-[#1e3a5f] dark:bg-[#0d1c36] dark:hover:border-[#38bdf8]/50"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#5a6270] dark:text-[#94a3b8]">
                    Saldo em caixa
                  </p>
                  {relatorioCard === "saldo" ? (
                    <ChevronUp size={14} className="shrink-0 text-[#0066e6] dark:text-[#38bdf8]" />
                  ) : (
                    <ChevronDown size={14} className="shrink-0 text-[#94a3b8] group-hover:text-[#0066e6] dark:group-hover:text-[#38bdf8]" />
                  )}
                </div>
                <p
                  className={`mt-1.5 text-xl font-extrabold ${
                    dados.resumo.saldoAtual >= 0
                      ? "text-[#021849] dark:text-white"
                      : "text-red-700 dark:text-rose-400"
                  }`}
                >
                  {real(dados.resumo.saldoAtual)}
                </p>
                <p className="mt-0.5 text-[11px] text-[#5a6270] dark:text-[#94a3b8]">
                  {dados.caixaMes.status === "fechado"
                    ? "fechamento · ver extrato"
                    : "extrato completo"}
                </p>
              </button>
            </div>
          )}

          {/* Painel de relatório específico do card selecionado */}
          {relatorioCard && dados.resumo && (
            <section className="rounded-2xl border border-[#cbd5e1] bg-white p-4 shadow-sm dark:border-[#1e3a6e] dark:bg-[#0b1933] sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e2e8f0] pb-3 dark:border-[#1e3a5f]">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#0066e6] dark:text-[#38bdf8]">
                    Relatório · {formatarMesReferencia(ano, mes)}
                  </p>
                  <h3 className="text-sm font-extrabold text-[#1a1a2e] dark:text-white">
                    {relatorioCard === "abertura"
                      ? "Abertura e fechamento do caixa"
                      : relatorioCard === "entradas"
                        ? "Detalhamento de entradas do mês"
                        : relatorioCard === "saidas"
                          ? "Detalhamento de saídas do mês"
                          : "Movimentação total do mês"}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "abertura", label: "Abertura" },
                      { id: "entradas", label: "Entradas" },
                      { id: "saidas", label: "Saídas" },
                      { id: "saldo", label: "Extrato total" },
                    ] as const
                  ).map((aba) => (
                    <button
                      key={aba.id}
                      type="button"
                      onClick={() => {
                        setRelatorioCard(aba.id);
                        setFiltroEntradasRelatorio("todas");
                      }}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                        relatorioCard === aba.id
                          ? "bg-[#0066e6] text-white"
                          : "border border-[#e2e8f0] bg-[#f8fafc] text-[#475569] hover:bg-[#f1f5f9] dark:border-[#1e3a5f] dark:bg-[#081326] dark:text-[#94a3b8] dark:hover:text-white"
                      }`}
                    >
                      {aba.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setRelatorioCard(null)}
                    aria-label="Fechar relatório"
                    className="ml-1 inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#e2e8f0] bg-[#f8fafc] text-[#5a6270] transition hover:bg-[#f1f5f9] hover:text-[#1a1a2e] dark:border-[#1e3a5f] dark:bg-[#081326] dark:text-[#94a3b8] dark:hover:text-white"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>

              {relatorioCard === "abertura" && (
                <div className="mt-3 space-y-3">
                  <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3.5 dark:border-[#1e3a5f] dark:bg-[#081326]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-[#5a6270] dark:text-[#94a3b8]">
                          Abertura do mês
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-[#1a1a2e] dark:text-white">
                          {formatarDataHoraFuso(
                            dados.caixaMes.aberto_em,
                            dados.grupo.fuso,
                          )}
                        </p>
                        {dados.caixaMes.aberto_por_nome && (
                          <p className="mt-0.5 text-xs text-[#5a6270] dark:text-[#94a3b8]">
                            Aberto por:{" "}
                            <strong className="text-[#1a1a2e] dark:text-white">
                              {dados.caixaMes.aberto_por_nome}
                            </strong>
                          </p>
                        )}
                      </div>
                      <span className="text-lg font-extrabold text-[#0066e6] dark:text-[#38bdf8]">
                        {real(dados.resumo.saldoInicial)}
                      </span>
                    </div>
                    <p className="mt-2 border-t border-[#e2e8f0] pt-2 text-xs text-[#5a6270] dark:border-[#1e3a5f] dark:text-[#94a3b8]">
                      Observação:{" "}
                      {dados.caixaMes.observacao_abertura?.trim()
                        ? dados.caixaMes.observacao_abertura
                        : "Nenhuma observação informada na abertura."}
                    </p>
                  </div>

                  {dados.caixaMes.status === "fechado" && (
                    <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3.5 dark:border-[#1e3a5f] dark:bg-[#081326]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider text-[#5a6270] dark:text-[#94a3b8]">
                            Fechamento do mês
                          </p>
                          <p className="mt-0.5 text-sm font-bold text-[#1a1a2e] dark:text-white">
                            {dados.caixaMes.fechado_em
                              ? formatarDataHoraFuso(
                                  dados.caixaMes.fechado_em,
                                  dados.grupo.fuso,
                                )
                              : "Data não registrada"}
                          </p>
                          {dados.caixaMes.fechado_por_nome && (
                            <p className="mt-0.5 text-xs text-[#5a6270] dark:text-[#94a3b8]">
                              Fechado por:{" "}
                              <strong className="text-[#1a1a2e] dark:text-white">
                                {dados.caixaMes.fechado_por_nome}
                              </strong>
                            </p>
                          )}
                        </div>
                        <span className="text-lg font-extrabold text-[#021849] dark:text-white">
                          {real(dados.resumo.saldoAtual)}
                        </span>
                      </div>
                      {dados.caixaMes.observacao_fechamento?.trim() && (
                        <p className="mt-2 border-t border-[#e2e8f0] pt-2 text-xs text-[#5a6270] dark:border-[#1e3a5f] dark:text-[#94a3b8]">
                          Observação: {dados.caixaMes.observacao_fechamento}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {relatorioCard === "entradas" && (
                <div className="mt-3 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          {
                            id: "todas",
                            label: `Todas (${relatorioDados.entradas.length})`,
                          },
                          {
                            id: "pix",
                            label: `Pix (${relatorioDados.entradas.filter((e) => e.origemTipo === "pix").length})`,
                          },
                          {
                            id: "mensalidades",
                            label: `Mensalidades (${relatorioDados.entradas.filter((e) => e.origemTipo === "mensalidades").length})`,
                          },
                          {
                            id: "manuais",
                            label: `Manuais (${relatorioDados.entradas.filter((e) => e.origemTipo === "manuais").length})`,
                          },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setFiltroEntradasRelatorio(f.id)}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                            filtroEntradasRelatorio === f.id
                              ? "bg-[#0066e6] text-white"
                              : "bg-[#f1f5f9] text-[#475569] hover:bg-[#e2e8f0] dark:bg-[#081326] dark:text-[#94a3b8] dark:hover:text-white"
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                    <span className="text-xs font-extrabold text-[#0066e6] dark:text-[#38bdf8]">
                      Total: {real(dados.resumo.totalEntradas)}
                    </span>
                  </div>

                  {(() => {
                    const filtradas =
                      filtroEntradasRelatorio === "todas"
                        ? relatorioDados.entradas
                        : relatorioDados.entradas.filter(
                            (e) => e.origemTipo === filtroEntradasRelatorio,
                          );
                    if (filtradas.length === 0) {
                      return (
                        <p className="py-4 text-center text-xs text-[#5a6270] dark:text-[#94a3b8]">
                          Nenhuma entrada encontrada neste filtro.
                        </p>
                      );
                    }
                    return (
                      <ul className="max-h-80 divide-y divide-[#f1f5f9] overflow-y-auto pr-1 dark:divide-[#1e3a5f]">
                        {filtradas.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-[#1a1a2e] dark:text-white">
                                {item.titulo}
                              </p>
                              <p className="truncate text-[11px] text-[#5a6270] dark:text-[#94a3b8]">
                                {item.subtitulo} · {item.dataTexto}
                              </p>
                            </div>
                            <span className="shrink-0 text-xs font-extrabold text-[#0066e6] dark:text-[#38bdf8]">
                              + {real(item.valor)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    );
                  })()}
                </div>
              )}

              {relatorioCard === "saidas" && (
                <div className="mt-3 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#5a6270] dark:text-[#94a3b8]">
                      {relatorioDados.saidas.length} saída(s) registrada(s) no mês
                    </span>
                    <span className="font-extrabold text-red-700 dark:text-rose-400">
                      Total: - {real(dados.resumo.totalSaidas)}
                    </span>
                  </div>

                  {relatorioDados.saidas.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#5a6270] dark:text-[#94a3b8]">
                      Nenhuma saída lançada neste mês.
                    </p>
                  ) : (
                    <ul className="max-h-80 divide-y divide-[#f1f5f9] overflow-y-auto pr-1 dark:divide-[#1e3a5f]">
                      {relatorioDados.saidas.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[#1a1a2e] dark:text-white">
                              {item.titulo}
                            </p>
                            <p className="truncate text-[11px] text-[#5a6270] dark:text-[#94a3b8]">
                              {item.subtitulo} · {item.dataTexto}
                            </p>
                          </div>
                          <span className="shrink-0 text-xs font-extrabold text-red-700 dark:text-rose-400">
                            - {real(item.valor)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {relatorioCard === "saldo" && (
                <div className="mt-3 space-y-3">
                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-2.5 text-center text-[11px] dark:border-[#1e3a5f] dark:bg-[#081326]">
                    <div>
                      <p className="font-semibold text-[#5a6270] dark:text-[#94a3b8]">
                        Abertura
                      </p>
                      <p className="font-extrabold text-[#1a1a2e] dark:text-white">
                        {real(dados.resumo.saldoInicial)}
                      </p>
                    </div>
                    <div>
                      <p className="font-semibold text-[#5a6270] dark:text-[#94a3b8]">
                        + Entradas
                      </p>
                      <p className="font-extrabold text-[#0066e6] dark:text-[#38bdf8]">
                        {real(dados.resumo.totalEntradas)}
                      </p>
                    </div>
                    <div>
                      <p className="font-semibold text-[#5a6270] dark:text-[#94a3b8]">
                        − Saídas
                      </p>
                      <p className="font-extrabold text-red-700 dark:text-rose-400">
                        {real(dados.resumo.totalSaidas)}
                      </p>
                    </div>
                  </div>

                  <ul className="max-h-80 divide-y divide-[#f1f5f9] overflow-y-auto pr-1 dark:divide-[#1e3a5f]">
                    {dados.caixaMes.status === "fechado" && (
                      <li className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[#1a1a2e] dark:text-white">
                            Fechamento do caixa
                          </p>
                          <p className="truncate text-[11px] text-[#5a6270] dark:text-[#94a3b8]">
                            {dados.caixaMes.fechado_em
                              ? formatarDataHoraCurtaFuso(
                                  dados.caixaMes.fechado_em,
                                  dados.grupo.fuso,
                                )
                              : "Mês fechado"}
                            {dados.caixaMes.fechado_por_nome
                              ? ` · por ${dados.caixaMes.fechado_por_nome}`
                              : ""}
                          </p>
                        </div>
                        <span className="shrink-0 text-xs font-extrabold text-[#021849] dark:text-white">
                          = {real(dados.resumo.saldoAtual)}
                        </span>
                      </li>
                    )}

                    {relatorioDados.todas.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[#1a1a2e] dark:text-white">
                            {item.titulo}
                          </p>
                          <p className="truncate text-[11px] text-[#5a6270] dark:text-[#94a3b8]">
                            {item.subtitulo} · {item.dataTexto}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 text-xs font-extrabold ${
                            item.direcao === "entrada"
                              ? "text-[#0066e6] dark:text-[#38bdf8]"
                              : "text-red-700 dark:text-rose-400"
                          }`}
                        >
                          {item.direcao === "entrada" ? "+ " : "- "}
                          {real(item.valor)}
                        </span>
                      </li>
                    ))}

                    <li className="flex items-center justify-between gap-3 py-2.5 last:pb-0">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#1a1a2e] dark:text-white">
                          Abertura do mês (Saldo inicial)
                        </p>
                        <p className="truncate text-[11px] text-[#5a6270] dark:text-[#94a3b8]">
                          {formatarDataHoraCurtaFuso(
                            dados.caixaMes.aberto_em,
                            dados.grupo.fuso,
                          )}
                          {dados.caixaMes.aberto_por_nome
                            ? ` · por ${dados.caixaMes.aberto_por_nome}`
                            : ""}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-extrabold text-[#1a1a2e] dark:text-white">
                        {real(dados.resumo.saldoInicial)}
                      </span>
                    </li>
                  </ul>
                </div>
              )}
            </section>
          )}

          {/* Barra visual animada do fluxo do mês */}
          {dados.resumo && (
            <div className="rounded-2xl border border-[#e2e8f0] bg-white px-4 py-3 dark:border-[#1e3a5f] dark:bg-[#0d1c36]">
              {(() => {
                const disponivelBruto = Math.max(
                  dados.resumo.saldoInicial + dados.resumo.totalEntradas,
                  0.01,
                );
                const pctSaida = Math.min(
                  100,
                  Math.round((dados.resumo.totalSaidas / disponivelBruto) * 100),
                );
                return (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#5a6270] dark:text-[#94a3b8]">
                      <span>Saídas sobre recursos do mês</span>
                      <span className="font-bold text-[#1a1a2e] dark:text-white">
                        {pctSaida}% utilizado
                      </span>
                    </div>
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#e8f4ff] dark:bg-[#162a4c]">
                      <div
                        className={`h-full transition-all duration-700 ease-out ${
                          pctSaida > 85
                            ? "bg-rose-600 dark:bg-rose-400"
                            : "bg-[#0066e6] dark:bg-[#38bdf8]"
                        }`}
                        style={{ width: `${pctSaida}%` }}
                      />
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* Formulário retrátil de nova movimentação (ADM + mês aberto) */}
          {dados.permissoes.podeGerenciarAdm &&
            dados.caixaMes.status === "aberto" && (
              <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 dark:border-[#1e3a5f] dark:bg-[#0d1c36] sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold uppercase tracking-wider text-[#1a1a2e] dark:text-white">
                      Movimentações manuais
                    </h2>
                    <p className="text-xs text-[#5a6270] dark:text-[#94a3b8]">
                      Lance aluguel do campo, despesas ou entradas extras.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormMovAberto((v) => !v)}
                    className={`inline-flex min-h-10 items-center rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                      formMovAberto
                        ? "border border-[#cbd5e1] bg-[#f8fafc] text-[#475569] hover:bg-[#f1f5f9] dark:border-[#334155] dark:bg-[#081326] dark:text-[#cbd5e1]"
                        : "bg-[#0066e6] text-white shadow-sm hover:bg-[#0052bd]"
                    }`}
                  >
                    {formMovAberto ? "Fechar formulário" : "+ Nova movimentação"}
                  </button>
                </div>

                {formMovAberto && (
                  <div className="mt-4 space-y-4 border-t border-[#f1f5f9] pt-4 dark:border-[#1e3a5f]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex rounded-xl border border-[#e2e8f0] bg-[#f4f7fc] p-1 dark:border-[#1e3a5f] dark:bg-[#081326]">
                        <button
                          type="button"
                          onClick={() => trocarTipoMov("saida")}
                          className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                            tipoMov === "saida"
                              ? "bg-red-700 text-white shadow-sm"
                              : "text-[#5a6270] hover:text-[#1a1a2e] dark:text-[#94a3b8] dark:hover:text-white"
                          }`}
                        >
                          Saída (Aluguel / Despesa)
                        </button>
                        <button
                          type="button"
                          onClick={() => trocarTipoMov("entrada")}
                          className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                            tipoMov === "entrada"
                              ? "bg-[#0066e6] text-white shadow-sm"
                              : "text-[#5a6270] hover:text-[#1a1a2e] dark:text-[#94a3b8] dark:hover:text-white"
                          }`}
                    >
                      Entrada (Local / Extra)
                    </button>
                  </div>
                </div>

                <form onSubmit={registrarMovimentacao} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="min-w-0">
                      <label
                        htmlFor="caixa-mov-categoria"
                        className="block text-xs font-semibold uppercase tracking-wider text-[#5a6270]"
                      >
                        Categoria
                      </label>
                      <select
                        id="caixa-mov-categoria"
                        value={categoriaMov}
                        onChange={(e) => setCategoriaMov(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                      >
                        {categoriasAtuais.map((c) => (
                          <option key={c.valor} value={c.valor}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="min-w-0">
                      <label
                        htmlFor="caixa-mov-valor"
                        className="block text-xs font-semibold uppercase tracking-wider text-[#5a6270]"
                      >
                        Valor (R$)
                      </label>
                      <input
                        id="caixa-mov-valor"
                        name="caixa_mov_valor"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={valorMov}
                        onChange={(e) =>
                          setValorMov(
                            sanitizarEntradaMoeda(e.target.value, false),
                          )
                        }
                        placeholder="0,00"
                        className="mt-1 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 py-2 text-sm font-semibold text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                        required
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="min-w-0">
                        <label
                          htmlFor="caixa-mov-data"
                          className="block text-xs font-semibold uppercase tracking-wider text-[#5a6270]"
                        >
                          Data
                        </label>
                        <input
                          id="caixa-mov-data"
                          name="caixa_mov_data"
                          type="date"
                          value={dataMov}
                          onChange={(e) => setDataMov(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                          required
                        />
                      </div>

                      <div className="min-w-0">
                        <label
                          htmlFor="caixa-mov-hora"
                          className="block text-xs font-semibold uppercase tracking-wider text-[#5a6270]"
                        >
                          Hora
                        </label>
                        <input
                          id="caixa-mov-hora"
                          name="caixa_mov_hora"
                          type="time"
                          value={horaMov}
                          onChange={(e) => setHoraMov(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                          required
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row">
                    <input
                      type="text"
                      value={descricaoMov}
                      onChange={(e) => setDescricaoMov(e.target.value)}
                      placeholder={
                        tipoMov === "saida"
                          ? "Ex.: Pagamento do aluguel do campo"
                          : "Ex.: Pagamentos recebidos em dinheiro no local"
                      }
                      maxLength={200}
                      className="flex-1 rounded-xl border border-[#cbd5e1] bg-white px-3.5 py-2 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                      required
                    />
                    <button
                      type="submit"
                      disabled={enviando}
                      className={`rounded-xl px-4 py-2 text-sm font-bold text-white transition disabled:opacity-50 ${
                        tipoMov === "saida"
                          ? "bg-red-700 hover:bg-red-800"
                          : "bg-[#0066e6] hover:bg-[#0052bd]"
                      }`}
                    >
                      {enviando
                        ? "Salvando..."
                        : tipoMov === "saida"
                          ? "Lançar saída"
                          : "Lançar entrada"}
                    </button>
                  </div>
                </form>
                  </div>
                )}
              </section>
            )}

          {/* Extrato completo do mês (clicável e expansível) */}
          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 dark:border-[#1e3a5f] dark:bg-[#0d1c36] sm:p-5">
            <button
              type="button"
              onClick={() => setExtratoExpandido((v) => !v)}
              aria-expanded={extratoExpandido}
              className="flex w-full items-center justify-between gap-3 text-left"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-[#1a1a2e] dark:text-white">
                    Extrato de {formatarMesReferencia(ano, mes)}
                  </h2>
                  <span className="rounded-full bg-[#e8f4ff] px-2 py-0.5 text-[11px] font-bold text-[#0066e6] dark:bg-[#162a4c] dark:text-[#38bdf8]">
                    {relatorioDados.comSaldoCrescente.length} mov.
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#5a6270] dark:text-[#94a3b8]">
                  {extratoExpandido
                    ? "Mostrando linha a linha desde a abertura com saldo acumulado."
                    : `Toque para expandir todas as linhas (abertura ${real(dados.resumo?.saldoInicial ?? 0)} → saldo ${real(dados.resumo?.saldoAtual ?? 0)}).`}
                </p>
              </div>
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#e2e8f0] bg-[#f8fafc] text-[#475569] dark:border-[#1e3a5f] dark:bg-[#081326] dark:text-[#94a3b8]">
                {extratoExpandido ? (
                  <ChevronUp size={16} />
                ) : (
                  <ChevronDown size={16} />
                )}
              </span>
            </button>

            {extratoExpandido && dados.resumo && (
              <div className="mt-4 space-y-3 border-t border-[#e2e8f0] pt-3.5 dark:border-[#1e3a5f]">
                {(() => {
                  const baseFiltrada = relatorioDados.comSaldoCrescente.filter(
                    (item) => {
                      if (extratoFiltro === "entradas")
                        return item.direcao === "entrada";
                      if (extratoFiltro === "saidas")
                        return item.direcao === "saida";
                      if (extratoFiltro === "manuais")
                        return item.movOriginal !== null;
                      return true;
                    },
                  );
                  const itensOrdenados =
                    extratoOrdem === "crescente"
                      ? baseFiltrada
                      : [...baseFiltrada].reverse();
                  const itensAntesAbertura = itensOrdenados.filter(
                    (i) => i.anteriorAbertura,
                  );
                  const itensAposAbertura = itensOrdenados.filter(
                    (i) => !i.anteriorAbertura,
                  );

                  const linhasTexto: string[] = [
                    `*Extrato de ${formatarMesReferencia(ano, mes)} — ${dados.grupo.nome}*`,
                    `Status: ${dados.caixaMes?.status === "fechado" ? "Caixa fechado" : "Caixa aberto"}`,
                    `Saldo inicial: ${real(dados.resumo!.saldoInicial)}`,
                    `Entradas (pós-abertura): + ${real(dados.resumo!.totalEntradas)} | Saídas (pós-abertura): - ${real(dados.resumo!.totalSaidas)}`,
                    `*${dados.caixaMes?.status === "fechado" ? "Saldo final" : "Saldo atual"}: ${real(dados.resumo!.saldoAtual)}*`,
                    "",
                  ];

                  const linhaAberturaTxt = `• Abertura (${formatarDataHoraCurtaFuso(
                    dados.caixaMes!.aberto_em,
                    dados.grupo.fuso,
                  )}): ${real(dados.resumo!.saldoInicial)}`;
                  const linhaFechamentoTxt =
                    dados.caixaMes!.status === "fechado"
                      ? `• Fechamento (${
                          dados.caixaMes!.fechado_em
                            ? formatarDataHoraCurtaFuso(
                                dados.caixaMes!.fechado_em,
                                dados.grupo.fuso,
                              )
                            : "Mês fechado"
                        }): ${real(dados.resumo!.saldoAtual)}`
                      : null;

                  const formatarLinhaItemTxt = (
                    item: (typeof itensOrdenados)[number],
                  ) => {
                    const sinal = item.direcao === "entrada" ? "+" : "-";
                    const sufixoSaldo = item.anteriorAbertura
                      ? ` | Saldo parcial: ${real(item.saldoApos)} (pré-abertura)`
                      : ` | Saldo: ${real(item.saldoApos)}`;
                    return `• ${item.dataTexto} · ${item.titulo} (${item.subtitulo}): ${sinal} ${real(item.valor)}${sufixoSaldo}`;
                  };

                  if (extratoOrdem === "crescente") {
                    for (const item of itensAntesAbertura) {
                      linhasTexto.push(formatarLinhaItemTxt(item));
                    }
                    if (extratoFiltro === "tudo") {
                      linhasTexto.push(linhaAberturaTxt);
                    }
                    for (const item of itensAposAbertura) {
                      linhasTexto.push(formatarLinhaItemTxt(item));
                    }
                    if (extratoFiltro === "tudo" && linhaFechamentoTxt) {
                      linhasTexto.push(linhaFechamentoTxt);
                    }
                  } else {
                    if (extratoFiltro === "tudo" && linhaFechamentoTxt) {
                      linhasTexto.push(linhaFechamentoTxt);
                    }
                    for (const item of itensAposAbertura) {
                      linhasTexto.push(formatarLinhaItemTxt(item));
                    }
                    if (extratoFiltro === "tudo") {
                      linhasTexto.push(linhaAberturaTxt);
                    }
                    for (const item of itensAntesAbertura) {
                      linhasTexto.push(formatarLinhaItemTxt(item));
                    }
                  }

                  const textoExtrato = linhasTexto.join("\n");
                  const textoWhatsapp =
                    textoExtrato.length > 3800
                      ? `${textoExtrato.slice(0, 3750)}\n...\n(Extrato completo copiado pelo app)`
                      : textoExtrato;
                  const urlWhatsapp = `https://wa.me/?text=${encodeURIComponent(textoWhatsapp)}`;

                  async function copiarExtrato() {
                    try {
                      await navigator.clipboard.writeText(textoExtrato);
                      setCopiadoExtrato(true);
                      onNotificar(
                        "Extrato copiado! Cole no WhatsApp ou onde preferir.",
                        "sucesso",
                      );
                      setTimeout(() => setCopiadoExtrato(false), 2500);
                    } catch {
                      onNotificar(
                        "Não foi possível copiar automaticamente.",
                        "erro",
                      );
                    }
                  }

                  const blocoAbertura = (
                    <li
                      key="extrato-abertura"
                      className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-bold text-[#1a1a2e] dark:text-white">
                          Abertura do caixa (Saldo inicial)
                        </p>
                        <p className="text-xs text-[#5a6270] dark:text-[#94a3b8]">
                          {formatarDataHoraFuso(
                            dados.caixaMes!.aberto_em,
                            dados.grupo.fuso,
                          )}
                          {dados.caixaMes!.aberto_por_nome
                            ? ` · por ${dados.caixaMes!.aberto_por_nome}`
                            : ""}
                          {dados.caixaMes!.observacao_abertura?.trim()
                            ? ` · "${dados.caixaMes!.observacao_abertura.trim()}"`
                            : ""}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-3 sm:justify-end">
                        <div className="text-left sm:text-right">
                          <p className="text-sm font-extrabold text-[#1a1a2e] dark:text-white">
                            {real(dados.resumo!.saldoInicial)}
                          </p>
                          <p className="text-[11px] text-[#5a6270] dark:text-[#94a3b8]">
                            Saldo inicial
                          </p>
                        </div>
                        {podeExcluirAbertura && (
                          <button
                            type="button"
                            disabled={enviando}
                            onClick={() =>
                              setConfirmacaoCaixa({ tipo: "excluir_abertura" })
                            }
                            className="inline-flex min-h-9 items-center rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-50 dark:border-rose-500/40 dark:text-rose-300 dark:hover:bg-rose-950/40"
                          >
                            Excluir abertura
                          </button>
                        )}
                      </div>
                    </li>
                  );

                  const blocoFechamento =
                    dados.caixaMes!.status === "fechado" ? (
                      <li
                        key="extrato-fechamento"
                        className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-sm font-bold text-[#1a1a2e] dark:text-white">
                            Fechamento do mês
                          </p>
                          <p className="text-xs text-[#5a6270] dark:text-[#94a3b8]">
                            {dados.caixaMes!.fechado_em
                              ? formatarDataHoraFuso(
                                  dados.caixaMes!.fechado_em,
                                  dados.grupo.fuso,
                                )
                              : "Mês fechado"}
                            {dados.caixaMes!.fechado_por_nome
                              ? ` · por ${dados.caixaMes!.fechado_por_nome}`
                              : ""}
                            {dados.caixaMes!.observacao_fechamento?.trim()
                              ? ` · "${dados.caixaMes!.observacao_fechamento.trim()}"`
                              : ""}
                          </p>
                        </div>
                        <div className="text-left sm:text-right">
                          <p className="text-sm font-extrabold text-[#021849] dark:text-white">
                            = {real(dados.resumo!.saldoAtual)}
                          </p>
                          <p className="text-[11px] text-[#5a6270] dark:text-[#94a3b8]">
                            Saldo final
                          </p>
                        </div>
                      </li>
                    ) : null;

                  return (
                    <>
                      {/* Controles de ordem, filtro e exportação */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          {(
                            [
                              { id: "tudo", label: "Tudo" },
                              { id: "entradas", label: "Entradas" },
                              { id: "saidas", label: "Saídas" },
                              { id: "manuais", label: "Manuais" },
                            ] as const
                          ).map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => setExtratoFiltro(f.id)}
                              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                                extratoFiltro === f.id
                                  ? "bg-[#0066e6] text-white"
                                  : "bg-[#f1f5f9] text-[#475569] hover:bg-[#e2e8f0] dark:bg-[#081326] dark:text-[#94a3b8] dark:hover:text-white"
                              }`}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setExtratoOrdem((o) =>
                                o === "crescente" ? "decrescente" : "crescente",
                              )
                            }
                            className="rounded-lg border border-[#cbd5e1] bg-[#f8fafc] px-2.5 py-1 text-[11px] font-bold text-[#1a1a2e] transition hover:bg-[#f1f5f9] dark:border-[#1e3a5f] dark:bg-[#081326] dark:text-[#cbd5e1]"
                          >
                            {extratoOrdem === "crescente"
                              ? "Desde a abertura ↑"
                              : "Mais recentes ↓"}
                          </button>

                          <button
                            type="button"
                            onClick={() => void copiarExtrato()}
                            title="Copiar linhas do extrato"
                            aria-label="Copiar linhas do extrato"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#cbd5e1] bg-[#f8fafc] px-2.5 py-1 text-[11px] font-bold text-[#1a1a2e] transition hover:bg-[#f1f5f9] dark:border-[#1e3a5f] dark:bg-[#081326] dark:text-[#cbd5e1]"
                          >
                            {copiadoExtrato ? (
                              <Check size={13} className="text-emerald-500" />
                            ) : (
                              <Copy size={13} />
                            )}
                            <span>{copiadoExtrato ? "Copiado!" : "Copiar"}</span>
                          </button>

                          <a
                            href={urlWhatsapp}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Enviar extrato pelo WhatsApp"
                            aria-label="Enviar extrato pelo WhatsApp"
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/60"
                          >
                            <MessageCircle size={13} />
                            <span>WhatsApp</span>
                          </a>
                        </div>
                      </div>

                      {(() => {
                        const renderLinhaExtrato = (
                          item: (typeof itensOrdenados)[number],
                        ) => (
                          <li
                            key={`extrato-${item.id}`}
                            className={`flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between ${
                              item.anteriorAbertura ? "opacity-80" : ""
                            }`}
                          >
                            <div className="min-w-0 space-y-0.5">
                              <p className="text-sm font-bold text-[#1a1a2e] dark:text-white">
                                {item.titulo}
                              </p>
                              <p className="text-xs text-[#5a6270] dark:text-[#94a3b8]">
                                {item.dataTexto} · {item.subtitulo}
                              </p>
                            </div>

                            <div className="flex items-center justify-between gap-3 sm:justify-end">
                              <div className="text-left sm:text-right">
                                <p
                                  className={`text-sm font-extrabold ${
                                    item.direcao === "entrada"
                                      ? "text-[#0066e6] dark:text-[#38bdf8]"
                                      : "text-red-700 dark:text-rose-400"
                                  }`}
                                >
                                  {item.direcao === "entrada" ? "+ " : "- "}
                                  {real(item.valor)}
                                </p>
                                <p className="text-[11px] text-[#5a6270] dark:text-[#94a3b8]">
                                  {item.anteriorAbertura
                                    ? `Pré-abertura: ${real(item.saldoApos)}`
                                    : `Saldo: ${real(item.saldoApos)}`}
                                </p>
                              </div>

                              {item.movOriginal &&
                                podeExcluirMov(item.movOriginal) && (
                                  <button
                                    type="button"
                                    disabled={enviando}
                                    onClick={() =>
                                      excluirMovimentacao(item.movOriginal!)
                                    }
                                    className="inline-flex min-h-9 items-center rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-50 dark:border-rose-500/40 dark:text-rose-300 dark:hover:bg-rose-950/40"
                                  >
                                    Excluir
                                  </button>
                                )}
                            </div>
                          </li>
                        );

                        return (
                          <ul className="divide-y divide-[#f1f5f9] dark:divide-[#1e3a5f]">
                            {itensOrdenados.length === 0 ? (
                              <>
                                {extratoFiltro === "tudo" &&
                                  (extratoOrdem === "crescente"
                                    ? blocoAbertura
                                    : blocoFechamento)}
                                <li className="py-4 text-center text-xs text-[#5a6270] dark:text-[#94a3b8]">
                                  Nenhuma movimentação encontrada neste filtro.
                                </li>
                                {extratoFiltro === "tudo" &&
                                  (extratoOrdem === "crescente"
                                    ? blocoFechamento
                                    : blocoAbertura)}
                              </>
                            ) : extratoOrdem === "crescente" ? (
                              <>
                                {itensAntesAbertura.map(renderLinhaExtrato)}
                                {extratoFiltro === "tudo" && blocoAbertura}
                                {itensAposAbertura.map(renderLinhaExtrato)}
                                {extratoFiltro === "tudo" && blocoFechamento}
                              </>
                            ) : (
                              <>
                                {extratoFiltro === "tudo" && blocoFechamento}
                                {itensAposAbertura.map(renderLinhaExtrato)}
                                {extratoFiltro === "tudo" && blocoAbertura}
                                {itensAntesAbertura.map(renderLinhaExtrato)}
                              </>
                            )}
                          </ul>
                        );
                      })()}
                    </>
                  );
                })()}
              </div>
            )}
          </section>
        </>
      )}

      {/* Histórico de alterações do caixa (auditoria mapeada) */}
      {(dados?.historicoCaixa?.length ?? 0) > 0 && (
        <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 dark:border-[#1e3a5f] dark:bg-[#0d1c36] sm:p-5">
          <button
            type="button"
            onClick={() => setHistoricoExpandido((v) => !v)}
            aria-expanded={historicoExpandido}
            className="flex w-full items-center justify-between gap-3 text-left"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#1a1a2e] dark:text-white">
                  Histórico do caixa
                </h2>
                <span className="rounded-full bg-[#f1f5f9] px-2 py-0.5 text-[11px] font-bold text-[#475569] dark:bg-[#081326] dark:text-[#94a3b8]">
                  {dados!.historicoCaixa!.length} reg.
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#5a6270] dark:text-[#94a3b8]">
                Aberturas, lançamentos, exclusões e fechamentos registrados no grupo.
              </p>
            </div>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#e2e8f0] bg-[#f8fafc] text-[#475569] dark:border-[#1e3a5f] dark:bg-[#081326] dark:text-[#94a3b8]">
              {historicoExpandido ? (
                <ChevronUp size={16} />
              ) : (
                <ChevronDown size={16} />
              )}
            </span>
          </button>

          {historicoExpandido && (
            <ul className="mt-4 divide-y divide-[#f1f5f9] border-t border-[#e2e8f0] pt-2 dark:divide-[#1e3a5f] dark:border-[#1e3a5f]">
              {dados!.historicoCaixa!.map((h) => {
                const payload = h.depois ?? h.antes ?? {};
                const descricaoLog =
                  typeof payload.descricao === "string"
                    ? payload.descricao
                    : null;
                const tipoMovLog =
                  payload.tipo === "entrada"
                    ? "Entrada"
                    : payload.tipo === "saida"
                      ? "Saída"
                      : null;
                const categoriaLog =
                  typeof payload.categoria === "string"
                    ? obterLabelCategoriaCaixa(payload.categoria)
                    : null;
                const dataMovLog =
                  typeof payload.data_movimentacao === "string"
                    ? formatarDataCurta(payload.data_movimentacao)
                    : null;
                const horaMovLog =
                  typeof payload.hora_movimentacao === "string" &&
                  payload.hora_movimentacao.trim()
                    ? payload.hora_movimentacao.trim()
                    : null;
                const competenciaLog =
                  typeof payload.ano === "number" &&
                  typeof payload.mes === "number"
                    ? formatarMesReferencia(payload.ano, payload.mes)
                    : null;
                const referenciaPartes: string[] = [];
                if (dataMovLog) {
                  referenciaPartes.push(
                    `Ref.: ${dataMovLog}${horaMovLog ? `, ${horaMovLog}` : ""}`,
                  );
                } else if (competenciaLog) {
                  referenciaPartes.push(`Ref.: ${competenciaLog}`);
                }
                if (tipoMovLog) referenciaPartes.push(tipoMovLog);
                if (categoriaLog) referenciaPartes.push(categoriaLog);

                const valorLog =
                  typeof payload.valor === "number"
                    ? `${payload.tipo === "saida" ? "- " : payload.tipo === "entrada" ? "+ " : ""}${real(payload.valor)}`
                    : typeof payload.saldo_inicial === "number"
                      ? real(payload.saldo_inicial)
                      : typeof payload.saldo_final === "number"
                        ? real(payload.saldo_final)
                        : null;
                const labelAcao =
                  h.acao === "caixa_mes_aberto"
                    ? "Caixa aberto"
                    : h.acao === "caixa_mes_abertura_excluida"
                      ? "Abertura excluída"
                      : h.acao === "caixa_mes_fechado"
                        ? "Caixa fechado"
                        : h.acao === "caixa_mes_reaberto"
                          ? "Caixa reaberto"
                          : h.acao === "caixa_movimentacao_criada"
                            ? "Lançamento criado"
                            : h.acao === "caixa_movimentacao_excluida"
                              ? "Lançamento excluído"
                              : h.acao;
                const ehExclusao =
                  h.acao === "caixa_movimentacao_excluida" ||
                  h.acao === "caixa_mes_abertura_excluida";

                return (
                  <li
                    key={h.id}
                    className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-bold text-[#1a1a2e] dark:text-white">
                        <span
                          className={
                            ehExclusao
                              ? "text-red-700 dark:text-rose-400"
                              : undefined
                          }
                        >
                          {labelAcao}
                        </span>
                        {descricaoLog ? ` · ${descricaoLog}` : ""}
                      </p>
                      {referenciaPartes.length > 0 && (
                        <p className="text-[11px] font-medium text-[#334155] dark:text-[#cbd5e1]">
                          {referenciaPartes.join(" · ")}
                        </p>
                      )}
                      <p className="text-[11px] text-[#5a6270] dark:text-[#94a3b8]">
                        {formatarDataHoraCurtaFuso(
                          h.criado_em,
                          dados!.grupo.fuso,
                        )}
                        {h.usuarioNome ? ` · por ${h.usuarioNome}` : ""}
                      </p>
                    </div>
                    {valorLog && (
                      <span
                        className={`text-xs font-extrabold ${
                          payload.tipo === "saida"
                            ? "text-red-700 dark:text-rose-400"
                            : payload.tipo === "entrada"
                              ? "text-[#0066e6] dark:text-[#38bdf8]"
                              : "text-[#1a1a2e] dark:text-[#cbd5e1]"
                        }`}
                      >
                        {valorLog}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
