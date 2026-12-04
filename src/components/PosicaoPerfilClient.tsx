"use client";

import { useCallback, useState, type FormEvent } from "react";
import { Toast } from "@/src/components/Toast";

interface VinculoGrupo {
  grupoId: string;
  grupoNome: string;
  apelido: string;
  posicao: "linha" | "goleiro";
}

export function PosicaoPerfilClient({
  vinculosIniciais,
}: {
  vinculosIniciais: VinculoGrupo[];
}) {
  const [vinculos, setVinculos] = useState(vinculosIniciais);
  const [salvandoPosicaoGrupo, setSalvandoPosicaoGrupo] = useState<string | null>(null);
  const [editandoApelidoGrupo, setEditandoApelidoGrupo] = useState<string | null>(null);
  const [apelidoRascunho, setApelidoRascunho] = useState("");
  const [salvandoApelidoGrupo, setSalvandoApelidoGrupo] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function trocarPosicao(
    grupoId: string,
    novaPosicao: "linha" | "goleiro",
  ) {
    setSalvandoPosicaoGrupo(grupoId);
    setErro(null);
    setMensagem(null);

    const anterior =
      vinculos.find((v) => v.grupoId === grupoId)?.posicao ?? "linha";

    // Atualização otimista para resposta imediata na interface
    setVinculos((prev) =>
      prev.map((v) =>
        v.grupoId === grupoId ? { ...v, posicao: novaPosicao } : v,
      ),
    );

    try {
      const res = await fetch("/api/me/posicao", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grupoId, posicao: novaPosicao }),
      });
      const data = await res.json();
      if (!res.ok) {
        setVinculos((prev) =>
          prev.map((v) =>
            v.grupoId === grupoId ? { ...v, posicao: anterior } : v,
          ),
        );
        setErro(data.erro || "Não foi possível atualizar sua posição.");
        return;
      }

      setMensagem("Posição atualizada com sucesso!");
    } catch {
      setVinculos((prev) =>
        prev.map((v) =>
          v.grupoId === grupoId ? { ...v, posicao: anterior } : v,
        ),
      );
      setErro("Erro de conexão.");
    } finally {
      setSalvandoPosicaoGrupo(null);
    }
  }

  function iniciarEdicaoApelido(vinculo: VinculoGrupo) {
    setErro(null);
    setMensagem(null);
    setEditandoApelidoGrupo(vinculo.grupoId);
    setApelidoRascunho(vinculo.apelido);
  }

  function cancelarEdicaoApelido() {
    setEditandoApelidoGrupo(null);
    setApelidoRascunho("");
  }

  async function salvarApelido(e: FormEvent, vinculo: VinculoGrupo) {
    e.preventDefault();
    const novoApelido = apelidoRascunho.trim();

    if (novoApelido.length < 2) {
      setErro("O apelido deve ter pelo menos 2 caracteres.");
      setMensagem(null);
      return;
    }

    if (novoApelido === vinculo.apelido) {
      cancelarEdicaoApelido();
      return;
    }

    setSalvandoApelidoGrupo(vinculo.grupoId);
    setErro(null);
    setMensagem(null);

    try {
      const res = await fetch("/api/me/apelido", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          grupoId: vinculo.grupoId,
          apelido: novoApelido,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível atualizar seu apelido.");
        return;
      }

      setVinculos((prev) =>
        prev.map((v) =>
          v.grupoId === vinculo.grupoId ? { ...v, apelido: data.apelido } : v,
        ),
      );
      setEditandoApelidoGrupo(null);
      setApelidoRascunho("");
      setMensagem("Apelido atualizado com sucesso!");
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setSalvandoApelidoGrupo(null);
    }
  }

  const fecharToast = useCallback(() => {
    setMensagem(null);
    setErro(null);
  }, []);

  if (vinculos.length === 0) {
    return (
      <p className="text-sm text-zinc-500">
        Você ainda não é membro ativo de nenhum grupo.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <Toast
        mensagem={erro ?? mensagem}
        tipo={erro ? "erro" : "sucesso"}
        onFechar={fecharToast}
      />

      <ul className="divide-y divide-[#f1f5f9]">
        {vinculos.map((v) => {
          const editando = editandoApelidoGrupo === v.grupoId;
          const salvandoApelido = salvandoApelidoGrupo === v.grupoId;

          return (
            <li
              key={v.grupoId}
              className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                <p className="font-bold text-[#1a1a2e]">{v.grupoNome}</p>

                {editando ? (
                  <form
                    onSubmit={(e) => salvarApelido(e, v)}
                    className="mt-2 flex w-full flex-col gap-2 sm:flex-row sm:items-center"
                  >
                    <input
                      type="text"
                      value={apelidoRascunho}
                      onChange={(e) => setApelidoRascunho(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") cancelarEdicaoApelido();
                      }}
                      maxLength={60}
                      minLength={2}
                      required
                      autoFocus
                      disabled={salvandoApelido}
                      aria-label={`Apelido em ${v.grupoNome}`}
                      className="min-h-11 w-full min-w-0 rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 py-2 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20 disabled:opacity-60 sm:w-48"
                    />
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="submit"
                        disabled={salvandoApelido}
                        className="inline-flex min-h-11 items-center rounded-xl bg-[#0066e6] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#0052bd] disabled:opacity-60"
                      >
                        {salvandoApelido ? "Salvando..." : "Salvar"}
                      </button>
                      <button
                        type="button"
                        disabled={salvandoApelido}
                        onClick={cancelarEdicaoApelido}
                        className="inline-flex min-h-11 items-center rounded-xl border border-[#e2e8f0] bg-white px-3.5 py-2 text-xs font-semibold text-[#5a6270] transition hover:bg-[#f4f7fc] disabled:opacity-60"
                      >
                        Cancelar
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="mt-0.5 flex items-center gap-2">
                    <p className="text-xs text-[#5a6270]">
                      Apelido:{" "}
                      <span className="font-semibold text-[#1a1a2e]">
                        {v.apelido}
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={() => iniciarEdicaoApelido(v)}
                      className="tap-target text-xs font-bold text-[#0066e6] hover:underline"
                    >
                      Editar
                    </button>
                  </div>
                )}
              </div>

              <div className="flex gap-2">
                {(["linha", "goleiro"] as const).map((pos) => {
                  const ativo = v.posicao === pos;
                  return (
                    <button
                      key={pos}
                      type="button"
                      disabled={salvandoPosicaoGrupo === v.grupoId}
                      onClick={() => trocarPosicao(v.grupoId, pos)}
                      className={`inline-flex min-h-11 items-center rounded-xl border px-3.5 py-2 text-xs font-bold capitalize transition ${
                        ativo
                          ? "border-[#0066e6] bg-[#0066e6] text-white shadow-sm"
                          : "border-[#e2e8f0] bg-white text-[#5a6270] hover:bg-[#f4f7fc]"
                      } disabled:opacity-60`}
                    >
                      {pos}
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
