"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, ChevronDown, Copy, Crown, ShieldAlert, X } from "lucide-react";
import { AppLoader } from "@/src/components/AppLoader";
import { useGrupoSalvo } from "@/src/components/GrupoSeletorTopo";
import { resolverGrupoId, useGrupos } from "@/src/components/GruposProvider";
import { PageContainer } from "@/src/components/PageContainer";
import {
  NOMES_PLANOS,
  PRECOS_PLANOS,
  type PlanoAssinatura,
  type StatusPlanoGrupo,
} from "@/src/domain/planos";

interface DadosPlanoGrupo {
  grupo: {
    id: string;
    nome: string;
    assinatura_aceite_em: string | null;
    assinatura_aceite_versao: string | null;
  };
  situacao: {
    planoContratado: PlanoAssinatura;
    planoEfetivo: PlanoAssinatura;
    statusEfetivo: StatusPlanoGrupo;
    emTrial: boolean;
    emCarencia: boolean;
    listaBloqueada: boolean;
    isentoCobranca: boolean;
    venceEm: string | null;
    diasRestantes: number | null;
    diasCarenciaRestantes: number | null;
  };
  regras: {
    precos: Record<PlanoAssinatura, number>;
    trialDias: number;
    cicloDias: number;
    carenciaDias: number;
    arrependimentoDias: number;
    versaoTermoAtual: string;
  };
  mpPlataformaConfigurado: boolean;
  historicoPagamentos: Array<{
    id: string;
    plano: PlanoAssinatura;
    origem: string;
    status: string;
    valor: number;
    dias_concedidos: number;
    aceite_termos_em: string | null;
    versao_termo: string | null;
    qr_code?: string | null;
    qr_code_base64?: string | null;
    ticket_url?: string | null;
    expira_em?: string | null;
    aprovado_em: string | null;
    observacao: string | null;
    criado_em: string;
  }>;
}

interface CobrancaPixAtiva {
  id: string;
  plano: PlanoAssinatura;
  valor: number;
  qr_code: string | null;
  qr_code_base64: string | null;
  expira_em: string | null;
}

const RECURSOS_COMPARATIVO: Array<{
  nome: string;
  basic: string | boolean;
  pro: string | boolean;
}> = [
  { nome: "Jogos / listas por mês", basic: "Ilimitado", pro: "Ilimitado" },
  { nome: "Convidados por jogo", basic: "Até 5 (fixo)", pro: "Configurável" },
  { nome: "Times por rodada", basic: "Até 3 times", pro: "2 a 4 times" },
  { nome: "Sorteio automático + ajuste manual", basic: "2 sorteios/jogo", pro: "Até 4 + manual completo" },
  { nome: "Financeiro (validação local E2E/PDF)", basic: true, pro: true },
  { nome: "Pix Automático (Mercado Pago)", basic: false, pro: true },
  { nome: "Validação de comprovante por IA", basic: false, pro: true },
  { nome: "Caixa Mensal e Mensalistas", basic: false, pro: true },
  { nome: "Partidas ao Vivo (placar e cronômetro)", basic: "No dia do jogo", pro: "Completo + Gol por Voz" },
  { nome: "Histórico, Ranking (7 abas) e Carta", basic: false, pro: true },
  { nome: "Bot WhatsApp (Boleiro + Frases custom)", basic: false, pro: true },
  { nome: "Múltiplos ADMs e Logs de auditoria", basic: "1 ADM, sem logs", pro: "Ilimitado + Logs" },
];

function formatarMoeda(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatarData(iso: string | null) {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return "—";
  }
}

export function PlanoGrupoClient() {
  const { grupos } = useGrupos();
  const searchParams = useSearchParams();
  const grupoSalvo = useGrupoSalvo();
  const grupoId = resolverGrupoId(grupos, searchParams.get("grupoId"), grupoSalvo);

  const [dados, setDados] = useState<DadosPlanoGrupo | null>(null);
  const [planoSelecionado, setPlanoSelecionado] = useState<PlanoAssinatura>("pro");
  const [aceitouTermos, setAceitouTermos] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [cobrancaPix, setCobrancaPix] = useState<CobrancaPixAtiva | null>(null);
  const [copiouPix, setCopiouPix] = useState(false);
  const [mostrarComparativo, setMostrarComparativo] = useState(false);
  const [mostrarResumoTermos, setMostrarResumoTermos] = useState(false);

  const carregar = useCallback(async () => {
    if (!grupoId) return;
    setCarregando(true);
    setErro(null);
    try {
      const res = await fetch(`/api/grupos/${grupoId}/plano`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível carregar o plano do grupo.");
        return;
      }
      setDados(data);
      setPlanoSelecionado(data.situacao?.planoContratado ?? "pro");
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setCarregando(false);
    }
  }, [grupoId]);

  useEffect(() => {
    if (!grupoId) return;
    let ativo = true;
    fetch(`/api/grupos/${grupoId}/plano`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!ativo) return;
        if (!res.ok) {
          setErro(data.erro || "Não foi possível carregar o plano do grupo.");
          return;
        }
        setDados(data);
        setPlanoSelecionado(data.situacao?.planoContratado ?? "pro");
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

  useEffect(() => {
    if (!grupoId || !cobrancaPix?.id) return;
    const timer = setInterval(() => {
      fetch(
        `/api/grupos/${grupoId}/plano?pagamentoId=${encodeURIComponent(cobrancaPix.id)}`,
        { cache: "no-store" },
      )
        .then(async (res) => {
          if (!res.ok) return;
          const data = (await res.json()) as DadosPlanoGrupo;
          setDados(data);
          const item = data.historicoPagamentos?.find(
            (p) => p.id === cobrancaPix.id,
          );
          if (item?.status === "approved") {
            setCobrancaPix(null);
            setMensagem(
              `Pagamento confirmado! Plano ${NOMES_PLANOS[item.plano]} liberado por +30 dias.`,
            );
          } else if (
            item?.status === "rejected" ||
            item?.status === "cancelled"
          ) {
            setCobrancaPix(null);
            setErro("A cobrança Pix foi cancelada ou expirada. Gere uma nova.");
          }
        })
        .catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [grupoId, cobrancaPix]);

  async function copiarCodigoPix(codigo: string) {
    try {
      await navigator.clipboard.writeText(codigo);
      setCopiouPix(true);
      setTimeout(() => setCopiouPix(false), 2500);
    } catch {
      // ignora
    }
  }

  async function solicitarAssinatura(e: React.FormEvent) {
    e.preventDefault();
    if (!grupoId || !aceitouTermos) return;
    setErro(null);
    setMensagem(null);
    setEnviando(true);
    try {
      const res = await fetch(`/api/grupos/${grupoId}/plano`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plano: planoSelecionado,
          aceitouTermos: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível registrar a solicitação.");
        return;
      }
      if (data.mpConfigurado && data.pagamento?.qr_code) {
        setCobrancaPix({
          id: data.pagamento.id,
          plano: data.pagamento.plano,
          valor: Number(data.pagamento.valor),
          qr_code: data.pagamento.qr_code,
          qr_code_base64: data.pagamento.qr_code_base64 ?? null,
          expira_em: data.pagamento.expira_em ?? null,
        });
        setMensagem(
          `Pix gerado para o plano ${NOMES_PLANOS[planoSelecionado]}! Escaneie o QR Code ou copie o código abaixo.`,
        );
      } else {
        setMensagem(
          `Solicitação do plano ${NOMES_PLANOS[planoSelecionado]} registrada com aceite dos Termos (${dados?.regras.versaoTermoAtual}).`,
        );
      }
      setAceitouTermos(false);
      await carregar();
    } catch {
      setErro("Erro de conexão ao registrar solicitação.");
    } finally {
      setEnviando(false);
    }
  }

  if (carregando) {
    return (
      <PageContainer variante="padrao" className="py-12">
        <AppLoader />
      </PageContainer>
    );
  }

  if (!dados) {
    return (
      <PageContainer variante="padrao" className="space-y-4">
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800 dark:border-red-800/60 dark:bg-red-950/50 dark:text-red-200">
          {erro || "Grupo não encontrado ou sem permissão de administrador."}
        </div>
      </PageContainer>
    );
  }

  const { situacao, regras } = dados;

  return (
    <PageContainer variante="padrao" className="space-y-5">
      {/* Resumo da situação atual */}
      <section className="rounded-2xl border border-[#d5dbe6] bg-gradient-to-br from-white via-[#f8fbff] to-[#eaf2ff] p-5 shadow-xs dark:border-[#1e3a6e] dark:from-[#021849] dark:via-[#06204f] dark:to-[#0a2a6b]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#0066e6] dark:text-[#38c6ff]">
              Assinatura do Racha · {dados.grupo.nome}
            </p>
            <h1 className="mt-1 flex items-center gap-2 text-2xl font-extrabold text-[#021849] dark:text-white">
              <Crown className="h-6 w-6 text-amber-500" aria-hidden="true" />
              <span>
                Plano {NOMES_PLANOS[situacao.planoEfetivo]}
                {situacao.emTrial && " (Trial 15d)"}
              </span>
            </h1>
            <p className="mt-1 text-xs text-[#475569] dark:text-[#c5d5e9]">
              {situacao.isentoCobranca
                ? "Grupo em cortesia (isento de cobrança e sem data de vencimento)."
                : situacao.emCarencia
                  ? `Vencido — você está nos ${regras.carenciaDias} dias de tolerância (restam ${situacao.diasCarenciaRestantes}d antes de travar a lista).`
                  : situacao.listaBloqueada
                    ? "Assinatura vencida — abertura de novas listas bloqueada até a renovação."
                    : `Válido até ${formatarData(situacao.venceEm)} (${situacao.diasRestantes ?? 0} dia(s) restante(s)).`}
            </p>
          </div>
          <span className="rounded-full bg-[#0066e6] px-3 py-1 text-xs font-bold text-white">
            {situacao.statusEfetivo.toUpperCase()}
          </span>
        </div>

        {(situacao.emCarencia || situacao.listaBloqueada) && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Seus dados e histórico continuam salvos. Renove abaixo para manter ou liberar a lista semanal.
            </span>
          </div>
        )}
      </section>

      {mensagem && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200">
          {mensagem}
        </div>
      )}
      {erro && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-800 dark:border-red-800/60 dark:bg-red-950/50 dark:text-red-200">
          {erro}
        </div>
      )}

      {/* Comparativo Basic vs PRO */}
      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-xs dark:border-[#1e3a6e] dark:bg-[#0d1e3d]">
        <h2 className="text-base font-extrabold text-[#021849] dark:text-white">
          Comparativo dos planos (por grupo)
        </h2>
        <p className="mt-0.5 text-xs text-[#5a6270] dark:text-[#9fb3d1]">
          Uma assinatura por grupo libera o acesso para todos os jogadores do racha.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div
            className={`rounded-2xl border p-4 transition ${
              planoSelecionado === "basic"
                ? "border-[#0066e6] bg-[#f8fbff] dark:border-[#38c6ff] dark:bg-[#071633]"
                : "border-[#e2e8f0] dark:border-[#1e3a6e]"
            }`}
          >
            <p className="text-sm font-extrabold text-[#021849] dark:text-white">Basic</p>
            <p className="mt-1 text-2xl font-extrabold text-[#0066e6] dark:text-[#38c6ff]">
              {formatarMoeda(PRECOS_PLANOS.basic)}
              <span className="text-xs font-semibold text-[#5a6270]">/mês</span>
            </p>
            <p className="mt-1 text-xs text-[#5a6270] dark:text-[#9fb3d1]">
              Organização essencial da pelada semanal para 1 ADM.
            </p>
            <button
              type="button"
              onClick={() => setPlanoSelecionado("basic")}
              className={`mt-3 w-full rounded-xl px-3 py-2 text-xs font-bold transition ${
                planoSelecionado === "basic"
                  ? "bg-[#0066e6] text-white"
                  : "border border-[#cbd5e1] text-[#021849] hover:bg-[#f8fafc] dark:border-[#1e3a6e] dark:text-white"
              }`}
            >
              {planoSelecionado === "basic" ? "Selecionado: Basic" : "Escolher Basic"}
            </button>
          </div>

          <div
            className={`rounded-2xl border p-4 transition ${
              planoSelecionado === "pro"
                ? "border-[#0066e6] bg-[#f8fbff] dark:border-[#38c6ff] dark:bg-[#071633]"
                : "border-[#e2e8f0] dark:border-[#1e3a6e]"
            }`}
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-extrabold text-[#021849] dark:text-white">PRO</p>
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                COMPLETO
              </span>
            </div>
            <p className="mt-1 text-2xl font-extrabold text-[#0066e6] dark:text-[#38c6ff]">
              {formatarMoeda(PRECOS_PLANOS.pro)}
              <span className="text-xs font-semibold text-[#5a6270]">/mês</span>
            </p>
            <p className="mt-1 text-xs text-[#5a6270] dark:text-[#9fb3d1]">
              Todos os recursos: IA, Mercado Pago, Bot WhatsApp, Ranking e Voz.
            </p>
            <button
              type="button"
              onClick={() => setPlanoSelecionado("pro")}
              className={`mt-3 w-full rounded-xl px-3 py-2 text-xs font-bold transition ${
                planoSelecionado === "pro"
                  ? "bg-[#0066e6] text-white"
                  : "border border-[#cbd5e1] text-[#021849] hover:bg-[#f8fafc] dark:border-[#1e3a6e] dark:text-white"
              }`}
            >
              {planoSelecionado === "pro" ? "Selecionado: PRO" : "Escolher PRO"}
            </button>
          </div>
        </div>

        <div className="mt-4">
          <button
            type="button"
            aria-expanded={mostrarComparativo}
            onClick={() => setMostrarComparativo((v) => !v)}
            className="flex w-full items-center justify-between rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3.5 py-2.5 text-left text-xs font-bold text-[#021849] transition hover:bg-[#f1f5f9] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#e2e8f0] dark:hover:bg-[#0c234d]"
          >
            <span>
              {mostrarComparativo
                ? "Ocultar comparativo Basic × PRO"
                : "Ver diferenças entre Basic e PRO"}
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 transition-transform ${
                mostrarComparativo ? "rotate-180" : ""
              }`}
              aria-hidden="true"
            />
          </button>

          {mostrarComparativo && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#e2e8f0] text-[#5a6270] dark:border-[#1e3a6e] dark:text-[#9fb3d1]">
                    <th className="py-2 pr-2 font-bold">Recurso</th>
                    <th className="px-2 py-2 font-bold">Basic</th>
                    <th className="py-2 pl-2 font-bold">PRO</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e8f0] dark:divide-[#1e3a6e]">
                  {RECURSOS_COMPARATIVO.map((item) => (
                    <tr key={item.nome}>
                      <td className="py-2 pr-2 font-medium text-[#1a1a2e] dark:text-[#e2e8f0]">
                        {item.nome}
                      </td>
                      <td className="px-2 py-2 text-[#475569] dark:text-[#9fb3d1]">
                        {item.basic === true ? (
                          <Check className="h-4 w-4 text-emerald-600" />
                        ) : item.basic === false ? (
                          <X className="h-4 w-4 text-zinc-400" />
                        ) : (
                          item.basic
                        )}
                      </td>
                      <td className="py-2 pl-2 font-semibold text-[#021849] dark:text-white">
                        {item.pro === true ? (
                          <Check className="h-4 w-4 text-emerald-600" />
                        ) : item.pro === false ? (
                          <X className="h-4 w-4 text-zinc-400" />
                        ) : (
                          item.pro
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Termos e Contratação ("Li e aceito") */}
      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-xs dark:border-[#1e3a6e] dark:bg-[#0d1e3d]">
        <h2 className="text-base font-extrabold text-[#021849] dark:text-white">
          Contratação e Aceite dos Termos
        </h2>
        <div className="mt-3">
          <button
            type="button"
            aria-expanded={mostrarResumoTermos}
            onClick={() => setMostrarResumoTermos((v) => !v)}
            className="flex w-full items-center justify-between rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3.5 py-2.5 text-left text-xs font-bold text-[#021849] transition hover:bg-[#f1f5f9] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#e2e8f0] dark:hover:bg-[#0c234d]"
          >
            <span>
              {mostrarResumoTermos
                ? "Ocultar resumo das condições"
                : "Ler resumo das condições (ciclo, carência e cancelamento)"}
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 transition-transform ${
                mostrarResumoTermos ? "rotate-180" : ""
              }`}
              aria-hidden="true"
            />
          </button>

          {mostrarResumoTermos && (
            <div className="mt-2 space-y-1.5 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3.5 text-xs leading-relaxed text-[#475569] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#c5d5e9]">
              <p>
                • <strong>Plano selecionado:</strong> {NOMES_PLANOS[planoSelecionado]} —{" "}
                {formatarMoeda(regras.precos[planoSelecionado])} por ciclo de {regras.cicloDias} dias corridos (Pix via Mercado Pago).
              </p>
              <p>
                • <strong>Tolerância e bloqueio:</strong> após o vencimento há {regras.carenciaDias} dias corridos de carência com aviso. Após o prazo, novas listas ficam travadas até o pagamento, mantendo todos os dados salvos.
              </p>
              <p>
                • <strong>Cancelamento e arrependimento:</strong> sem multa ou fidelidade. Reembolso integral garantido em até {regras.arrependimentoDias} dias corridos da contratação inicial (Art. 49 do CDC). Após 7 dias, cancelamentos interrompem apenas renovações futuras, mantendo o acesso até o fim dos {regras.cicloDias} dias pagos.
              </p>
            </div>
          )}
        </div>

        <form onSubmit={solicitarAssinatura} className="mt-4 space-y-3">
          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[#1a1a2e] dark:text-[#e2e8f0]">
            <input
              type="checkbox"
              checked={aceitouTermos}
              onChange={(e) => setAceitouTermos(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[#cbd5e1] text-[#0066e6]"
            />
            <span>
              Li e aceito os{" "}
              <Link
                href="/termos"
                target="_blank"
                className="font-bold text-[#0066e6] underline dark:text-[#38c6ff]"
              >
                Termos de Uso, Assinatura e Cancelamento (versão {regras.versaoTermoAtual})
              </Link>
              .
            </span>
          </label>

          <button
            type="submit"
            disabled={!aceitouTermos || enviando}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#0066e6] px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#0052bd] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            {enviando
              ? "Gerando cobrança..."
              : dados.mpPlataformaConfigurado
                ? `Gerar Pix ${NOMES_PLANOS[planoSelecionado]} (${formatarMoeda(regras.precos[planoSelecionado])})`
                : `Confirmar aceite e solicitar ${NOMES_PLANOS[planoSelecionado]} (${formatarMoeda(regras.precos[planoSelecionado])})`}
          </button>
        </form>

        {cobrancaPix?.qr_code && (
          <div className="mt-4 space-y-3 rounded-2xl border border-[#bfdbfe] bg-[#f0f7ff] p-4 dark:border-[#1e3a6e] dark:bg-[#071633]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-[#021849] dark:text-white">
                Pix aguardando pagamento · {NOMES_PLANOS[cobrancaPix.plano]} (
                {formatarMoeda(cobrancaPix.valor)})
              </p>
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                Atualiza automaticamente
              </span>
            </div>

            {cobrancaPix.qr_code_base64 && (
              <div className="flex justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`data:image/png;base64,${cobrancaPix.qr_code_base64}`}
                  alt="QR Code Pix da assinatura"
                  className="h-44 w-44 rounded-xl border border-[#cbd5e1] bg-white p-2"
                />
              </div>
            )}

            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                readOnly
                value={cobrancaPix.qr_code}
                aria-label="Código Pix Copia e Cola"
                className="min-w-0 flex-1 rounded-xl border border-[#cbd5e1] bg-white px-3 py-2 font-mono text-[11px] text-[#1a1a2e] dark:border-[#1e3a6e] dark:bg-[#0d1e3d] dark:text-[#e2e8f0]"
              />
              <button
                type="button"
                onClick={() => void copiarCodigoPix(cobrancaPix.qr_code!)}
                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white hover:bg-[#0052bd]"
              >
                {copiouPix ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>Copiado!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    <span>Copiar Pix</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Histórico do grupo */}
      {dados.historicoPagamentos.length > 0 && (
        <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-xs dark:border-[#1e3a6e] dark:bg-[#0d1e3d]">
          <h2 className="text-sm font-extrabold text-[#021849] dark:text-white">
            Histórico de assinaturas deste grupo
          </h2>
          <ul className="mt-3 divide-y divide-[#e2e8f0] dark:divide-[#1e3a6e]">
            {dados.historicoPagamentos.map((p) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
              >
                <div>
                  <span className="font-bold text-[#021849] dark:text-white">
                    {NOMES_PLANOS[p.plano]}
                  </span>{" "}
                  · {formatarMoeda(Number(p.valor))} · {p.dias_concedidos}d
                  {p.versao_termo && (
                    <span className="ml-1.5 text-[11px] text-[#5a6270] dark:text-[#9fb3d1]">
                      (Termo {p.versao_termo})
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-semibold text-[#5a6270] dark:text-[#9fb3d1]">
                  {p.status === "approved" ? "Pago" : "Aguardando"} ·{" "}
                  {formatarData(p.aprovado_em ?? p.criado_em)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </PageContainer>
  );
}
