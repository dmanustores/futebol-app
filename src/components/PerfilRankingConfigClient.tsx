"use client";

import { useCallback, useState, type FormEvent } from "react";
import { Shirt } from "lucide-react";
import { Toast } from "@/src/components/Toast";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";

export interface PreferenciaRankingVinculo {
  grupoId: string;
  grupoNome: string;
  mostrarNoRanking: boolean;
  numeroCamisa: number | null;
}

export function PerfilRankingConfigClient({
  vinculosIniciais,
}: {
  vinculosIniciais: PreferenciaRankingVinculo[];
}) {
  const [vinculos, setVinculos] = useState(vinculosIniciais);
  const [camisasRascunho, setCamisasRascunho] = useState<
    Record<string, string>
  >(() => {
    const mapa: Record<string, string> = {};
    for (const v of vinculosIniciais) {
      mapa[v.grupoId] = v.numeroCamisa !== null ? String(v.numeroCamisa) : "";
    }
    return mapa;
  });
  const [salvandoGrupo, setSalvandoGrupo] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTipo, setToastTipo] = useState<"sucesso" | "erro">("sucesso");
  const fecharToast = useCallback(() => setToastMsg(null), []);

  async function alternarMostrarNoRanking(
    grupoId: string,
    novoValor: boolean,
  ) {
    const anterior =
      vinculos.find((v) => v.grupoId === grupoId)?.mostrarNoRanking ?? true;

    setSalvandoGrupo(grupoId);
    setVinculos((prev) =>
      prev.map((v) =>
        v.grupoId === grupoId ? { ...v, mostrarNoRanking: novoValor } : v,
      ),
    );

    try {
      const res = await fetch("/api/me/perfil-ranking", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grupoId, mostrarNoRanking: novoValor }),
      });
      const json = await res.json();
      if (!res.ok) {
        setVinculos((prev) =>
          prev.map((v) =>
            v.grupoId === grupoId ? { ...v, mostrarNoRanking: anterior } : v,
          ),
        );
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível atualizar a visibilidade.");
        return;
      }
      setToastTipo("sucesso");
      setToastMsg(
        novoValor
          ? "Seu nome agora aparece no ranking."
          : "Você foi ocultado do ranking público.",
      );
    } catch {
      setVinculos((prev) =>
        prev.map((v) =>
          v.grupoId === grupoId ? { ...v, mostrarNoRanking: anterior } : v,
        ),
      );
      setToastTipo("erro");
      setToastMsg("Erro de conexão ao salvar preferência.");
    } finally {
      setSalvandoGrupo(null);
    }
  }

  async function salvarCamisa(e: FormEvent, grupoId: string) {
    e.preventDefault();
    const raw = (camisasRascunho[grupoId] ?? "").trim();
    let numeroCamisa: number | null = null;

    if (raw !== "") {
      const num = Number(raw);
      if (!Number.isInteger(num) || num < 1 || num > 99) {
        setToastTipo("erro");
        setToastMsg("Informe um número de camisa entre 1 e 99.");
        return;
      }
      numeroCamisa = num;
    }

    setSalvandoGrupo(grupoId);
    try {
      const res = await fetch("/api/me/perfil-ranking", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grupoId, numeroCamisa }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível salvar o número da camisa.");
        return;
      }
      setVinculos((prev) =>
        prev.map((v) =>
          v.grupoId === grupoId ? { ...v, numeroCamisa } : v,
        ),
      );
      setToastTipo("sucesso");
      setToastMsg("Número da camisa salvo!");
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão ao salvar camisa.");
    } finally {
      setSalvandoGrupo(null);
    }
  }

  if (vinculos.length === 0) return null;

  return (
    <div className="space-y-3">
      <Toast mensagem={toastMsg} tipo={toastTipo} onFechar={fecharToast} />

      {vinculos.map((v) => {
        const ocupado = salvandoGrupo === v.grupoId;
        return (
          <div
            key={v.grupoId}
            className="space-y-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3.5 dark:border-[#1e3a6e] dark:bg-[#071633]"
          >
            {vinculos.length > 1 && (
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#5a6270] dark:text-[#9fb3d1]">
                {v.grupoNome}
              </p>
            )}

            {/* Número da camisa (opcional, 1..99) */}
            <form
              onSubmit={(e) => salvarCamisa(e, v.grupoId)}
              className="flex flex-wrap items-end justify-between gap-2"
            >
              <label className="flex-1 text-xs font-semibold text-[#1a1a2e] dark:text-[#f1f5f9]">
                <span className="mb-1 flex items-center gap-1.5">
                  <Shirt
                    size={ICON_SIZE.sm}
                    strokeWidth={ICON_STROKE}
                    className="text-[#0066e6] dark:text-[#38c6ff]"
                    aria-hidden="true"
                  />
                  Número da camisa (opcional, 1 a 99)
                </span>
                <input
                  type="number"
                  min={1}
                  max={99}
                  inputMode="numeric"
                  placeholder="Ex.: 10"
                  value={camisasRascunho[v.grupoId] ?? ""}
                  onChange={(e) =>
                    setCamisasRascunho((prev) => ({
                      ...prev,
                      [v.grupoId]: e.target.value,
                    }))
                  }
                  disabled={ocupado}
                  className="min-h-11 w-full max-w-[140px] rounded-xl border border-[#e2e8f0] bg-white px-3 py-2 font-mono text-sm font-bold text-[#1a1a2e] placeholder:text-[#5a6270] dark:border-[#1e3a6e] dark:bg-[#0d1e3d] dark:text-[#f1f5f9] dark:placeholder:text-[#9fb3d1]"
                />
              </label>

              <button
                type="submit"
                disabled={ocupado}
                className="inline-flex min-h-11 items-center rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#0052bd] disabled:opacity-60"
              >
                {ocupado ? "Salvando..." : "Salvar camisa"}
              </button>
            </form>

            {/* Interruptor Aparecer no ranking */}
            <div className="flex items-center justify-between gap-3 border-t border-[#e2e8f0] pt-3 dark:border-[#1e3a6e]">
              <div>
                <p className="text-xs font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
                  Aparecer no ranking
                </p>
                <p className="text-[11px] text-[#5a6270] dark:text-[#9fb3d1]">
                  Quando desligado, seu nome e perfil não aparecem para colegas.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={v.mostrarNoRanking}
                disabled={ocupado}
                onClick={() =>
                  alternarMostrarNoRanking(v.grupoId, !v.mostrarNoRanking)
                }
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                  v.mostrarNoRanking
                    ? "bg-[#0066e6]"
                    : "bg-[#cbd5e1] dark:bg-[#1e3a6e]"
                }`}
              >
                <span className="sr-only">Aparecer no ranking</span>
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                    v.mostrarNoRanking ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
