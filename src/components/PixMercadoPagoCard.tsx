"use client";

import { useEffect, useState } from "react";
import { Check, Copy, QrCode } from "lucide-react";
import { calcularValorComTaxaMp } from "@/src/domain/mercadopago";
import { formatarMoedaReal as real } from "@/src/domain/moeda";

interface TitularPendenteOpcao {
  id: string;
  apelido: string;
}

interface PixMercadoPagoCardProps {
  inscricaoId: string;
  valorJogo: number;
  taxaModo: "absorver" | "repassar";
  titularesPendentes: TitularPendenteOpcao[];
  onPago: () => void;
}

interface CobrancaMpGerada {
  pagamentoMpId: string;
  valorBase: number;
  valorCobrado: number;
  taxaEstimada: number;
  taxaModo: "absorver" | "repassar";
  qrCode: string | null;
  qrCodeBase64: string | null;
}

export function PixMercadoPagoCard({
  inscricaoId,
  valorJogo,
  taxaModo,
  titularesPendentes,
  onPago,
}: PixMercadoPagoCardProps) {
  const [conjuntoAtivo, setConjuntoAtivo] = useState(false);
  const [extrasIds, setExtrasIds] = useState<string[]>([]);
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [cobranca, setCobranca] = useState<CobrancaMpGerada | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [statusAtual, setStatusAtual] = useState<string>("pending");

  const quantidadeVagas = 1 + (conjuntoAtivo ? extrasIds.length : 0);
  const valorBase = Number((valorJogo * quantidadeVagas).toFixed(2));
  const previsao = calcularValorComTaxaMp(valorBase, taxaModo);

  useEffect(() => {
    if (!cobranca || statusAtual === "approved") return;
    let ativo = true;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(
          `/api/pagamentos/mp/status?pagamentoMpId=${encodeURIComponent(cobranca.pagamentoMpId)}`,
          { cache: "no-store" },
        );
        if (!res.ok || !ativo) return;
        const data = await res.json();
        if (data.status === "approved") {
          setStatusAtual("approved");
          clearInterval(interval);
          onPago();
        }
      } catch {
        // segue tentando no próximo ciclo
      }
    }, 4000);
    return () => {
      ativo = false;
      clearInterval(interval);
    };
  }, [cobranca, statusAtual, onPago]);

  async function gerarPix() {
    if (gerando) return;
    setErro(null);
    setGerando(true);
    try {
      const res = await fetch("/api/pagamentos/mp/criar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tipo: "inscricao",
          inscricao_id: inscricaoId,
          ...(conjuntoAtivo && extrasIds.length > 0
            ? { inscricoes_adicionais_ids: extrasIds }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível gerar o Pix Mercado Pago.");
        return;
      }
      setCobranca(data);
      setStatusAtual("pending");
    } catch {
      setErro("Erro de conexão ao gerar Pix Mercado Pago.");
    } finally {
      setGerando(false);
    }
  }

  async function copiarCodigo() {
    if (!cobranca?.qrCode) return;
    try {
      await navigator.clipboard.writeText(cobranca.qrCode);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      // ignore
    }
  }

  function alternarExtra(id: string) {
    setExtrasIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-sky-200 bg-sky-50/70 p-4 dark:border-sky-800/60 dark:bg-sky-950/30">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-sm font-extrabold text-[#021849] dark:text-sky-200">
            <QrCode size={16} />
            Pix Automático (Mercado Pago)
          </p>
          <p className="mt-0.5 text-xs text-[#475569] dark:text-sky-100/80">
            Pague com QR Code ou Copia e Cola e sua vaga é confirmada na hora, sem enviar comprovante.
          </p>
        </div>
      </div>

      {!cobranca ? (
        <>
          {titularesPendentes.length > 0 && (
            <div className="space-y-2 rounded-xl border border-[#cbd5e1] bg-white p-3 text-xs dark:border-[#1e3a6e] dark:bg-[#071633]">
              <label className="flex cursor-pointer items-center gap-2 font-semibold text-[#1a1a2e] dark:text-[#f1f5f9]">
                <input
                  type="checkbox"
                  checked={conjuntoAtivo}
                  onChange={(e) => {
                    setConjuntoAtivo(e.target.checked);
                    if (!e.target.checked) setExtrasIds([]);
                  }}
                  className="h-4 w-4 rounded accent-[#0066e6]"
                />
                Pagamento em conjunto (2+ jogadores)
              </label>

              {conjuntoAtivo && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-[11px] text-[#5a6270] dark:text-[#9fb3d1]">
                    Marque quem você também está pagando neste Pix:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {titularesPendentes.map((t) => {
                      const marcado = extrasIds.includes(t.id);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => alternarExtra(t.id)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                            marcado
                              ? "border-[#0066e6] bg-[#0066e6] text-white"
                              : "border-[#cbd5e1] bg-[#f8fafc] text-[#1a1a2e] dark:border-[#1e3a6e] dark:bg-[#0b1e42] dark:text-[#f1f5f9]"
                          }`}
                        >
                          {t.apelido}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-xs dark:border-[#1e3a6e] dark:bg-[#071633]">
            <div>
              <span className="text-[#5a6270] dark:text-[#9fb3d1]">
                Total a pagar ({quantidadeVagas} {quantidadeVagas > 1 ? "vagas" : "vaga"}):
              </span>
              <strong className="ml-1.5 text-sm font-extrabold text-[#1a1a2e] dark:text-white">
                {real(previsao.valorCobrado)}
              </strong>
              {taxaModo === "repassar" && previsao.taxaEstimada > 0 && (
                <span className="block text-[11px] text-[#5a6270] dark:text-[#9fb3d1]">
                  ({real(previsao.valorBase)} + {real(previsao.taxaEstimada)} taxa MP)
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={gerando}
              onClick={gerarPix}
              className="min-h-10 rounded-xl bg-[#009ee3] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#0086c3] disabled:opacity-60"
            >
              {gerando ? "Gerando Pix..." : "Gerar Pix Mercado Pago"}
            </button>
          </div>
        </>
      ) : (
        <div className="space-y-3 rounded-xl border border-[#cbd5e1] bg-white p-3.5 text-center dark:border-[#1e3a6e] dark:bg-[#071633]">
          <p className="text-xs font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
            Valor: {real(cobranca.valorCobrado)} ·{" "}
            <span className="text-amber-700 dark:text-amber-300">
              Aguardando pagamento...
            </span>
          </p>

          {cobranca.qrCodeBase64 && (
            <div className="flex justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`data:image/png;base64,${cobranca.qrCodeBase64}`}
                alt="QR Code Pix Mercado Pago"
                className="h-44 w-44 rounded-xl border border-[#e2e8f0] bg-white p-2"
              />
            </div>
          )}

          {cobranca.qrCode && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={copiarCodigo}
                className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[#0066e6] px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-[#0052bd]"
              >
                {copiado ? <Check size={15} /> : <Copy size={15} />}
                {copiado ? "Código Pix copiado!" : "Copiar código Pix (Copia e Cola)"}
              </button>
              <p className="break-all rounded-lg bg-[#f8fafc] p-2 text-[10px] text-[#5a6270] dark:bg-[#0b1e42] dark:text-[#9fb3d1]">
                {cobranca.qrCode}
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={() => setCobranca(null)}
            className="text-xs font-semibold text-[#5a6270] hover:underline dark:text-[#9fb3d1]"
          >
            Cancelar / alterar vagas
          </button>
        </div>
      )}

      {erro && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
          {erro}
        </p>
      )}
    </div>
  );
}
