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
      <p className="text-center text-sm text-[#5a6270]">Validando convite...</p>
    );
  }

  if (erroConvite) {
    return (
      <div className="space-y-4 text-center">
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700">
          {erroConvite}
        </div>
        <Link
          href="/login"
          className="inline-block text-sm font-bold text-[#007a38] hover:underline"
        >
          Ir para o login
        </Link>
      </div>
    );
  }

  if (sucesso) {
    return (
      <div className="space-y-4 text-center">
        <div className="rounded-xl border border-[#cfe6dc] bg-[#e8f4ee] p-4 text-sm text-[#03173d]">
          <p className="font-bold text-[#007a38]">Cadastro recebido!</p>
          <p className="mt-1">{sucesso}</p>
        </div>
        <Link
          href="/login"
          className="inline-block rounded-xl bg-[#007a38] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#00602c]"
        >
          Ir para o login
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-5 text-center">
        <span className="inline-block rounded-full bg-[#e8f4ee] px-3 py-1 text-xs font-bold text-[#007a38]">
          Convite para {nomeGrupo}
        </span>
        <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
          Solicitar cadastro
        </h1>
        <p className="mt-1 text-xs text-[#5a6270]">
          Seu cadastro será liberado após aprovação do ADM do grupo.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="block text-sm font-semibold text-[#1a1a2e]">
            Nome completo
          </label>
          <input
            type="text"
            required
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            className="mt-1 block w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#007a38] focus:bg-white focus:ring-2 focus:ring-[#007a38]/20"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-[#1a1a2e]">
            Apelido (como aparece na lista)
          </label>
          <input
            type="text"
            required
            value={apelido}
            onChange={(e) => setApelido(e.target.value)}
            className="mt-1 block w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#007a38] focus:bg-white focus:ring-2 focus:ring-[#007a38]/20"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-[#1a1a2e]">
            Telefone (WhatsApp com DDD)
          </label>
          <input
            type="tel"
            inputMode="numeric"
            required
            placeholder="(11) 99999-8888"
            value={telefone}
            onChange={(e) => setTelefone(e.target.value)}
            className="mt-1 block w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#007a38] focus:bg-white focus:ring-2 focus:ring-[#007a38]/20"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-[#1a1a2e]">
            Posição
          </label>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {(["linha", "goleiro"] as const).map((op) => (
              <button
                key={op}
                type="button"
                onClick={() => setPosicao(op)}
                className={`rounded-xl border px-3 py-2.5 text-sm font-bold capitalize transition ${
                  posicao === op
                    ? "border-[#007a38] bg-[#e8f4ee] text-[#007a38]"
                    : "border-[#cbd5e1] bg-white text-[#5a6270] hover:bg-[#f5f7fa]"
                }`}
              >
                {op}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold text-[#1a1a2e]">
            E-mail <span className="font-normal text-[#5a6270]">(opcional)</span>
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 block w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#007a38] focus:bg-white focus:ring-2 focus:ring-[#007a38]/20"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-[#1a1a2e]">
            Senha (mínimo 6 caracteres)
          </label>
          <input
            type="password"
            required
            minLength={6}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            className="mt-1 block w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#007a38] focus:bg-white focus:ring-2 focus:ring-[#007a38]/20"
          />
        </div>

        {erro && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
            {erro}
          </div>
        )}

        <button
          type="submit"
          disabled={enviando}
          className="h-12 w-full rounded-xl bg-[#007a38] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#00602c] disabled:opacity-60"
        >
          {enviando ? "Enviando..." : "Enviar cadastro"}
        </button>
      </form>

      <p className="mt-4 text-center text-xs text-[#5a6270]">
        Já tem conta aprovada?{" "}
        <Link href="/login" className="font-bold text-[#007a38] hover:underline">
          Entrar
        </Link>
      </p>
    </div>
  );
}
