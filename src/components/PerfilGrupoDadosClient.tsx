"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { CartaJogadorCard } from "@/src/components/CartaJogadorCard";
import { useGrupoSalvo } from "@/src/components/GrupoSeletorTopo";
import { resolverGrupoId } from "@/src/components/GruposProvider";
import type { EstatisticasTemporada } from "@/src/domain/temporada";

export interface CreditoDisponivelItem {
  id: string;
  grupoId: string;
  grupoNome: string;
  valor: number;
  motivo: string;
  criado_em: string;
}

export interface CreditoUtilizadoItem {
  id: string;
  grupoId: string;
  grupoNome: string;
  valor: number;
  motivo: string;
  utilizado_em: string | null;
}

export interface HistoricoInscricaoItem {
  id: string;
  grupoId: string;
  grupoNome: string;
  dataCurta: string;
  tipo: string;
  presenca: string | null;
  statusPagamento: string;
  formaPagamento: string;
}

interface Props {
  nomeUsuario: string;
  grupos: Array<{ id: string; nome: string }>;
  statsPorGrupo: Record<string, EstatisticasTemporada>;
  statsFallback: EstatisticasTemporada;
  creditosDisponiveis: CreditoDisponivelItem[];
  creditosUtilizados: CreditoUtilizadoItem[];
  meuHistorico: HistoricoInscricaoItem[];
}

function rotuloPagamentoHistorico(
  status: string,
  forma: string,
): { texto: string; classe: string } {
  if (status === "mensalista") {
    return {
      texto: "Mensalista",
      classe:
        "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-[#6ee7b7]",
    };
  }
  if (status === "pago") {
    return {
      texto: "Pago (Pix)",
      classe:
        "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-[#6ee7b7]",
    };
  }
  if (status === "local") {
    return {
      texto: `No local (${forma === "cartao" ? "cartão" : "dinheiro"})`,
      classe:
        "bg-[#e8f4ff] text-[#0066e6] dark:bg-[#0066e6]/20 dark:text-[#38c6ff]",
    };
  }
  if (status === "contestado") {
    return {
      texto: "Contestado",
      classe: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-[#fecaca]",
    };
  }
  return {
    texto: "Pendente",
    classe:
      "bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-[#fde68a]",
  };
}

function rotuloPresencaHistorico(presenca: string | null): string {
  if (presenca === "presente") return "Presente";
  if (presenca === "falta") return "Falta";
  return "Sem registro";
}

function PerfilGrupoDadosConteudo({
  nomeUsuario,
  grupos,
  statsPorGrupo,
  statsFallback,
  creditosDisponiveis,
  creditosUtilizados,
  meuHistorico,
}: Props) {
  const searchParams = useSearchParams();
  const grupoSalvo = useGrupoSalvo();
  const grupoIdQuery = searchParams.get("grupoId") ?? "";

  const grupoAtivoId = resolverGrupoId(grupos, grupoIdQuery, grupoSalvo);
  const grupoAtivo = grupos.find((g) => g.id === grupoAtivoId) ?? null;

  const statsAtivo =
    (grupoAtivoId ? statsPorGrupo[grupoAtivoId] : undefined) ?? statsFallback;

  const creditosDispGrupo = grupoAtivoId
    ? creditosDisponiveis.filter((c) => c.grupoId === grupoAtivoId)
    : creditosDisponiveis;

  const creditosUtilGrupo = (
    grupoAtivoId
      ? creditosUtilizados.filter((c) => c.grupoId === grupoAtivoId)
      : creditosUtilizados
  ).slice(0, 5);

  const totalCreditoDisponivel = creditosDispGrupo.reduce(
    (acc, c) => acc + c.valor,
    0,
  );

  const historicoGrupo = (
    grupoAtivoId
      ? meuHistorico.filter((h) => h.grupoId === grupoAtivoId)
      : meuHistorico
  ).slice(0, 8);

  return (
    <>
      {/* Carta do Jogador com estatísticas reais da temporada do grupo ativo */}
      <CartaJogadorCard nomeUsuario={nomeUsuario} stats={statsAtivo} />

      {/* Créditos de partidas canceladas (ex.: chuva) do grupo ativo */}
      <section
        className={`rounded-2xl border p-5 ${
          totalCreditoDisponivel > 0
            ? "border-emerald-300 bg-emerald-50/70 dark:border-emerald-500/30 dark:bg-emerald-500/10"
            : "border-[#e2e8f0] bg-white dark:border-[#1e3a6e] dark:bg-[#0d1e3d]"
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#5a6270] dark:text-[#9fb3d1]">
              Crédito de partida
              {grupoAtivo ? ` · ${grupoAtivo.nome}` : ""}
            </p>
            <p
              className={`mt-1 font-mono text-2xl font-extrabold ${
                totalCreditoDisponivel > 0
                  ? "text-emerald-700 dark:text-[#6ee7b7]"
                  : "text-[#1a1a2e] dark:text-[#f1f5f9]"
              }`}
            >
              R$ {totalCreditoDisponivel.toFixed(2).replace(".", ",")}
            </p>
          </div>
          {totalCreditoDisponivel > 0 && (
            <span className="rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white">
              {creditosDispGrupo.length} disponível(is)
            </span>
          )}
        </div>

        {creditosDispGrupo.length > 0 ? (
          <div className="mt-3 space-y-2">
            <p className="text-xs font-medium text-emerald-800 dark:text-[#6ee7b7]">
              Será abatido automaticamente na próxima partida em que você entrar
              na lista.
            </p>
            <ul className="space-y-1.5">
              {creditosDispGrupo.map((c) => (
                <li
                  key={c.id}
                  className="flex items-center justify-between rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs dark:border-emerald-500/30 dark:bg-[#071633]"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
                      {c.grupoNome}
                    </p>
                    <p className="text-[#5a6270] dark:text-[#9fb3d1]">
                      {c.motivo}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono font-extrabold text-emerald-700 dark:text-[#6ee7b7]">
                    R$ {c.valor.toFixed(2).replace(".", ",")}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="mt-2 text-xs text-[#5a6270] dark:text-[#9fb3d1]">
            Nenhum crédito pendente. Quando uma partida paga for cancelada
            (chuva, falta de jogadores, feriado, etc.), seu crédito aparecerá
            aqui.
          </p>
        )}

        {creditosUtilGrupo.length > 0 && (
          <div className="mt-4 border-t border-[#e2e8f0] pt-3 dark:border-[#1e3a6e]">
            <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#5a6270] dark:text-[#9fb3d1]">
              Últimos créditos utilizados
            </p>
            <ul className="space-y-1">
              {creditosUtilGrupo.map((c) => (
                <li
                  key={c.id}
                  className="flex items-center justify-between text-xs text-[#5a6270] dark:text-[#9fb3d1]"
                >
                  <span>
                    {c.grupoNome} · {c.motivo}
                  </span>
                  <span className="shrink-0 font-mono font-semibold">
                    R$ {c.valor.toFixed(2).replace(".", ",")}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Meu histórico (só meu): presença e pagamento das últimas rodadas do grupo ativo */}
      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 dark:border-[#1e3a6e] dark:bg-[#0d1e3d]">
        <h2 className="text-base font-bold tracking-tight text-[#1a1a2e] dark:text-[#f1f5f9]">
          Meu histórico
        </h2>
        <p className="mt-0.5 text-xs text-[#5a6270] dark:text-[#9fb3d1]">
          Presença e pagamento das suas últimas inscrições
          {grupoAtivo ? ` em ${grupoAtivo.nome}` : ""} (visível só para você).
        </p>
        {historicoGrupo.length === 0 ? (
          <p className="mt-3 text-xs text-[#5a6270] dark:text-[#9fb3d1]">
            Nenhuma inscrição recente registrada.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-[#e2e8f0] dark:divide-[#1e3a6e]">
            {historicoGrupo.map((h) => {
              const pag = rotuloPagamentoHistorico(
                h.statusPagamento,
                h.formaPagamento,
              );
              return (
                <li
                  key={h.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-mono font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
                      {h.dataCurta} · {h.grupoNome}
                    </p>
                    <p className="text-[#5a6270] dark:text-[#9fb3d1]">
                      {h.tipo === "titular" ? "Titular" : "Suplente"} ·{" "}
                      {rotuloPresencaHistorico(h.presenca)}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${pag.classe}`}
                  >
                    {pag.texto}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

export function PerfilGrupoDadosClient(props: Props) {
  return (
    <Suspense fallback={null}>
      <PerfilGrupoDadosConteudo {...props} />
    </Suspense>
  );
}
