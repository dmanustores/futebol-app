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

      <ul className="divide-y divide-zinc-100">
        {vinculos.map((v) => {
          const editando = editandoApelidoGrupo === v.grupoId;
          const salvandoApelido = salvandoApelidoGrupo === v.grupoId;

          return (
            <li
              key={v.grupoId}
              className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
            >
              <div className="min-w-0 flex-1">
                <p className="font-medium text-zinc-900">{v.grupoNome}</p>

                {editando ? (
                  <form
                    onSubmit={(e) => salvarApelido(e, v)}
                    className="mt-1.5 flex flex-wrap items-center gap-2"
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
                      className="w-44 rounded-lg border border-zinc-300 px-2.5 py-1 text-xs text-zinc-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 disabled:opacity-60"
                    />
                    <button
                      type="submit"
                      disabled={salvandoApelido}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {salvandoApelido ? "Salvando..." : "Salvar"}
                    </button>
                    <button
                      type="button"
                      disabled={salvandoApelido}
                      onClick={cancelarEdicaoApelido}
                      className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-60"
                    >
                      Cancelar
                    </button>
                  </form>
                ) : (
                  <div className="mt-0.5 flex items-center gap-2">
                    <p className="text-xs text-zinc-500">
                      Apelido: <span className="font-medium text-zinc-700">{v.apelido}</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => iniciarEdicaoApelido(v)}
                      className="text-xs font-medium text-emerald-700 hover:text-emerald-800 hover:underline"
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
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold capitalize transition ${
                        ativo
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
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
