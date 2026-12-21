"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { navegarMes } from "@/src/domain/caixa";
import { formatarMoedaReal as real } from "@/src/domain/moeda";
import { obterPartesNoFuso } from "@/src/domain/tempo";
import { AppLoader } from "@/src/components/AppLoader";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";

interface MensalidadeItem {
  membro_id: string;
  apelido: string;
  nome: string;
  posicao: "linha" | "goleiro";
  mensalidade_id: string | null;
  valor: number;
  status: "pendente" | "pago" | "isento";
  forma_pagamento: "pix" | "dinheiro" | "cartao" | null;
  observacao: string | null;
  pago_em: string | null;
}

interface MensalidadesResponse {
  ano: number;
  mes: number;
  mensalidade_ativa: boolean;
  valor_mensalidade: number;
  dia_vencimento_mensalidade: number;
  resumo: {
    totalMensalistas: number;
    pagos: number;
    isentos: number;
    pendentes: number;
    totalArrecadado: number;
  };
  itens: MensalidadeItem[];
}

interface MensalidadesGestaoClientProps {
  grupoId: string;
  fuso: string;
  podeGerenciar: boolean;
  onNotificar: (msg: { tipo: "ok" | "erro"; texto: string }) => void;
}

const MESES_NOMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

export function MensalidadesGestaoClient({
  grupoId,
  fuso,
  podeGerenciar,
  onNotificar,
}: MensalidadesGestaoClientProps) {
  const agoraPartes = obterPartesNoFuso(new Date(), fuso || "America/Sao_Paulo");
  const [periodo, setPeriodo] = useState({
    ano: agoraPartes.ano,
    mes: agoraPartes.mes,
  });
  const [dados, setDados] = useState<MensalidadesResponse | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [salvandoId, setSalvandoId] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/grupos/${grupoId}/mensalidades?ano=${periodo.ano}&mes=${periodo.mes}`,
        { cache: "no-store" },
      );
      const data = await res.json();
      if (!res.ok) {
        onNotificar({
          tipo: "erro",
          texto: data.erro || "Não foi possível carregar mensalidades.",
        });
        return;
      }
      setDados(data);
    } catch {
      onNotificar({ tipo: "erro", texto: "Erro de conexão ao carregar mensalidades." });
    } finally {
      setCarregando(false);
    }
  }, [grupoId, periodo.ano, periodo.mes, onNotificar]);

  useEffect(() => {
    let ativo = true;
    fetch(
      `/api/grupos/${grupoId}/mensalidades?ano=${periodo.ano}&mes=${periodo.mes}`,
      { cache: "no-store" },
    )
      .then(async (res) => {
        const data = await res.json();
        if (!ativo) return;
        if (!res.ok) {
          onNotificar({
            tipo: "erro",
            texto: data.erro || "Não foi possível carregar mensalidades.",
          });
          return;
        }
        setDados(data);
      })
      .catch(() => {
        if (!ativo) return;
        onNotificar({
          tipo: "erro",
          texto: "Erro de conexão ao carregar mensalidades.",
        });
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [grupoId, periodo.ano, periodo.mes, onNotificar]);

  async function atualizarStatus(
    item: MensalidadeItem,
    status: "pago" | "isento" | "pendente",
    forma_pagamento?: "pix" | "dinheiro" | "cartao",
  ) {
    if (salvandoId) return;
    setSalvandoId(item.membro_id);
    try {
      const res = await fetch(`/api/grupos/${grupoId}/mensalidades`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          membro_id: item.membro_id,
          ano: periodo.ano,
          mes: periodo.mes,
          status,
          forma_pagamento: status === "pago" ? (forma_pagamento ?? "pix") : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotificar({
          tipo: "erro",
          texto: data.erro || "Não foi possível atualizar a mensalidade.",
        });
        return;
      }
      onNotificar({
        tipo: "ok",
        texto:
          status === "pago"
            ? `Mensalidade de ${item.apelido} marcada como paga.`
            : status === "isento"
              ? `${item.apelido} marcado como isento no mês.`
              : `Mensalidade de ${item.apelido} reaberta como pendente.`,
      });
      await carregar();
    } catch {
      onNotificar({ tipo: "erro", texto: "Erro de conexão." });
    } finally {
      setSalvandoId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#e2e8f0] bg-white px-4 py-3 dark:border-[#1e3a6e] dark:bg-[#071633]">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#5a6270] dark:text-[#9fb3d1]">
            Competência
          </p>
          <p className="text-base font-extrabold text-[#1a1a2e] dark:text-[#f1f5f9]">
            {MESES_NOMES[periodo.mes - 1]} / {periodo.ano}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setCarregando(true);
              setPeriodo((p) => navegarMes(p.ano, p.mes, -1));
            }}
            aria-label="Mês anterior"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#cbd5e1] bg-[#f8fafc] text-[#1a1a2e] hover:border-[#0066e6] dark:border-[#1e3a6e] dark:bg-[#0b1e42] dark:text-[#f1f5f9]"
          >
            <ChevronLeft size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} />
          </button>
          <button
            type="button"
            onClick={() => {
              setCarregando(true);
              setPeriodo((p) => navegarMes(p.ano, p.mes, 1));
            }}
            aria-label="Próximo mês"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#cbd5e1] bg-[#f8fafc] text-[#1a1a2e] hover:border-[#0066e6] dark:border-[#1e3a6e] dark:bg-[#0b1e42] dark:text-[#f1f5f9]"
          >
            <ChevronRight size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} />
          </button>
        </div>
      </div>

      {carregando ? (
        <AppLoader mensagem="Carregando mensalidades..." />
      ) : !dados ? null : (
        <>
          {!dados.mensalidade_ativa && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
              O controle de mensalistas está desativado nas configurações deste grupo. Ative em{" "}
              <strong>Gestão → Configurações → Financeiro</strong>.
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-3.5 dark:border-[#1e3a6e] dark:bg-[#071633]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#5a6270] dark:text-[#9fb3d1]">
                Pagos
              </p>
              <p className="mt-1 text-xl font-extrabold text-emerald-700 dark:text-emerald-300">
                {dados.resumo.pagos}
              </p>
            </div>
            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-3.5 dark:border-[#1e3a6e] dark:bg-[#071633]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#5a6270] dark:text-[#9fb3d1]">
                Em aberto
              </p>
              <p className="mt-1 text-xl font-extrabold text-amber-700 dark:text-amber-300">
                {dados.resumo.pendentes}
              </p>
            </div>
            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-3.5 dark:border-[#1e3a6e] dark:bg-[#071633]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#5a6270] dark:text-[#9fb3d1]">
                Isentos
              </p>
              <p className="mt-1 text-xl font-extrabold text-[#1a1a2e] dark:text-[#f1f5f9]">
                {dados.resumo.isentos}
              </p>
            </div>
            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-3.5 dark:border-[#1e3a6e] dark:bg-[#071633]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#5a6270] dark:text-[#9fb3d1]">
                Arrecadado
              </p>
              <p className="mt-1 text-xl font-extrabold text-[#0066e6] dark:text-[#38c6ff]">
                {real(dados.resumo.totalArrecadado)}
              </p>
            </div>
          </div>

          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5 dark:border-[#1e3a6e] dark:bg-[#071633]">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#1a1a2e] dark:text-[#f1f5f9]">
                Mensalistas ({dados.itens.length})
              </h2>
              <span className="text-xs text-[#5a6270] dark:text-[#9fb3d1]">
                Valor padrão: {real(dados.valor_mensalidade)} · Vence dia{" "}
                {dados.dia_vencimento_mensalidade}
              </span>
            </div>

            {dados.itens.length === 0 ? (
              <p className="rounded-xl bg-[#f4f7fc] p-4 text-center text-sm text-[#5a6270] dark:bg-[#0b1e42] dark:text-[#9fb3d1]">
                Nenhum membro marcado como mensalista neste grupo. Marque em{" "}
                <strong>Gestão → Membros</strong>.
              </p>
            ) : (
              <ul className="divide-y divide-[#f1f5f9] dark:divide-[#1e3a6e]">
                {dados.itens.map((item) => {
                  const ocupado = salvandoId === item.membro_id;
                  return (
                    <li
                      key={item.membro_id}
                      className="flex flex-col gap-2.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
                            {item.apelido}
                          </span>
                          <span className="text-xs text-[#5a6270] dark:text-[#9fb3d1]">
                            ({item.nome})
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              item.status === "pago"
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : item.status === "isento"
                                  ? "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                                  : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                            }`}
                          >
                            {item.status === "pago"
                              ? `Pago${item.forma_pagamento ? ` · ${item.forma_pagamento.toUpperCase()}` : ""}`
                              : item.status === "isento"
                                ? "Isento"
                                : "Em aberto"}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#5a6270] dark:text-[#9fb3d1]">
                          Valor: {real(item.valor)}
                        </p>
                      </div>

                      {podeGerenciar && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.status !== "pago" && (
                            <>
                              <button
                                type="button"
                                disabled={ocupado || dados.valor_mensalidade <= 0}
                                onClick={() => atualizarStatus(item, "pago", "pix")}
                                className="min-h-9 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                              >
                                Pago (Pix)
                              </button>
                              <button
                                type="button"
                                disabled={ocupado || dados.valor_mensalidade <= 0}
                                onClick={() => atualizarStatus(item, "pago", "dinheiro")}
                                className="min-h-9 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                              >
                                Pago (Local)
                              </button>
                            </>
                          )}
                          {item.status !== "isento" && (
                            <button
                              type="button"
                              disabled={ocupado}
                              onClick={() => atualizarStatus(item, "isento")}
                              className="min-h-9 rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 py-1.5 text-xs font-semibold text-[#1a1a2e] transition hover:border-[#0066e6] disabled:opacity-50 dark:border-[#1e3a6e] dark:bg-[#0b1e42] dark:text-[#f1f5f9]"
                            >
                              Isentar
                            </button>
                          )}
                          {item.status !== "pendente" && (
                            <button
                              type="button"
                              disabled={ocupado}
                              onClick={() => atualizarStatus(item, "pendente")}
                              className="min-h-9 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                            >
                              Reabrir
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
        </>
      )}
    </div>
  );
}
