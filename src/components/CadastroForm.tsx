"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

export function CadastroForm({ codigoConvite }: { codigoConvite: string }) {
  const [nomeGrupo, setNomeGrupo] = useState<string | null>(null);
  const [erroConvite, setErroConvite] = useState<string | null>(null);
  const [carregandoConvite, setCarregandoConvite] = useState(true);

  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [apelido, setApelido] = useState("");
  const [posicao, setPosicao] = useState<"linha" | "goleiro">("linha");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");

  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    fetch(`/api/convites/${encodeURIComponent(codigoConvite)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!ativo) return;
        if (!res.ok) {
          setErroConvite("Link de convite inválido ou expirado.");
        } else {
          setNomeGrupo(data.grupo?.nome ?? "Grupo");
        }
      })
      .catch(() => {
        if (ativo) setErroConvite("Não foi possível validar o convite.");
      })
      .finally(() => {
        if (ativo) setCarregandoConvite(false);
      });
    return () => {
      ativo = false;
    };
  }, [codigoConvite]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);

    try {
      const res = await fetch("/api/auth/cadastro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          codigoConvite,
          nome,
          telefone,
          apelido,
          posicao,
          email: email || undefined,
          senha,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível enviar o cadastro.");
        return;
      }

      setSucesso(
        data.mensagem ||
          "Cadastro enviado! Aguarde a aprovação do ADM do grupo.",
      );
    } catch {
      setErro("Erro de conexão. Tente novamente.");
    } finally {
      setEnviando(false);
    }
  }

  if (carregandoConvite) {
    return (
      <p className="text-center text-sm text-zinc-500">Validando convite...</p>
    );
  }

  if (erroConvite) {
    return (
      <div className="space-y-4 text-center">
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {erroConvite}
        </div>
        <Link
          href="/login"
          className="inline-block text-sm font-medium text-emerald-700 hover:underline"
        >
          Ir para o login
        </Link>
      </div>
    );
  }

  if (sucesso) {
    return (
      <div className="space-y-4 text-center">
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <p className="font-semibold">Cadastro recebido!</p>
          <p className="mt-1">{sucesso}</p>
        </div>
        <Link
          href="/login"
          className="inline-block rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          Ir para o login
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-5 text-center">
        <span className="inline-block rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
          Convite para {nomeGrupo}
        </span>
        <h1 className="mt-2 text-xl font-bold text-zinc-900">
          Solicitar cadastro
        </h1>
        <p className="mt-1 text-xs text-zinc-500">
          Seu cadastro será liberado após aprovação do ADM do grupo.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="block text-sm font-medium text-zinc-700">
            Nome completo
          </label>
          <input
            type="text"
            required
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-zinc-700">
            Apelido (como aparece na lista)
          </label>
          <input
            type="text"
            required
            value={apelido}
            onChange={(e) => setApelido(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-zinc-700">
            Telefone (WhatsApp com DDD)
          </label>
          <input
            type="tel"
            inputMode="numeric"
            required
            placeholder="(11) 99999-8888"
            value={telefone}
            onChange={(e) => setTelefone(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-zinc-700">
            Posição
          </label>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {(["linha", "goleiro"] as const).map((op) => (
              <button
                key={op}
                type="button"
                onClick={() => setPosicao(op)}
                className={`rounded-lg border px-3 py-2 text-sm font-medium capitalize transition ${
                  posicao === op
                    ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                    : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
                }`}
              >
                {op}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-zinc-700">
            E-mail <span className="text-zinc-400">(opcional)</span>
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-zinc-700">
            Senha (mínimo 6 caracteres)
          </label>
          <input
            type="password"
            required
            minLength={6}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
          />
        </div>

        {erro && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {erro}
          </div>
        )}

        <button
          type="submit"
          disabled={enviando}
          className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
        >
          {enviando ? "Enviando..." : "Enviar cadastro"}
        </button>
      </form>

      <p className="mt-4 text-center text-xs text-zinc-500">
        Já tem conta aprovada?{" "}
        <Link href="/login" className="font-medium text-emerald-700 hover:underline">
          Entrar
        </Link>
      </p>
    </div>
  );
}
