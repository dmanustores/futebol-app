"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PasswordInput } from "@/src/components/PasswordInput";
import {
  mascararTelefoneDigitacao,
  normalizarTelefone,
} from "@/src/lib/telefone";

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
  const [errosCampo, setErrosCampo] = useState<{
    nome?: string;
    apelido?: string;
    telefone?: string;
    senha?: string;
  }>({});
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
    const novosErros: typeof errosCampo = {};
    if (nome.trim().length < 2) {
      novosErros.nome = "Informe seu nome completo (mínimo 2 letras).";
    }
    if (apelido.trim().length < 2) {
      novosErros.apelido = "Informe seu apelido (mínimo 2 caracteres).";
    }
    const digitos = normalizarTelefone(telefone);
    if (digitos.length < 10) {
      novosErros.telefone = "Informe um WhatsApp válido com DDD.";
    }
    if (senha.length < 6) {
      novosErros.senha = "A senha deve ter pelo menos 6 caracteres.";
    }
    if (Object.keys(novosErros).length > 0) {
      setErrosCampo(novosErros);
      return;
    }
    setErrosCampo({});
    setEnviando(true);

    try {
      const res = await fetch("/api/auth/cadastro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          codigoConvite,
          nome,
          telefone: digitos,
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
          className="inline-block text-sm font-bold text-[#0066e6] hover:underline"
        >
          Ir para o login
        </Link>
      </div>
    );
  }

  if (sucesso) {
    return (
      <div className="space-y-4 text-center">
        <div className="rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] p-4 text-sm text-[#021849]">
          <p className="font-bold text-[#0066e6]">Cadastro recebido!</p>
          <p className="mt-1">{sucesso}</p>
        </div>
        <Link
          href="/login"
          className="inline-block rounded-xl bg-[#0066e6] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd]"
        >
          Ir para o login
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-5 text-center">
        <span className="inline-block rounded-full bg-[#e8f4ff] px-3 py-1 text-xs font-bold text-[#0066e6]">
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
          <label
            htmlFor="cadastro-nome"
            className="block text-sm font-semibold text-[#1a1a2e]"
          >
            Nome completo
          </label>
          <input
            id="cadastro-nome"
            type="text"
            required
            aria-invalid={Boolean(errosCampo.nome)}
            value={nome}
            onChange={(e) => {
              setNome(e.target.value);
              if (errosCampo.nome) setErrosCampo((p) => ({ ...p, nome: undefined }));
            }}
            className="mt-1 block min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20"
          />
          {errosCampo.nome && (
            <p className="mt-1 text-xs font-medium text-red-700">{errosCampo.nome}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="cadastro-apelido"
            className="block text-sm font-semibold text-[#1a1a2e]"
          >
            Apelido (como aparece na lista)
          </label>
          <input
            id="cadastro-apelido"
            type="text"
            required
            aria-invalid={Boolean(errosCampo.apelido)}
            value={apelido}
            onChange={(e) => {
              setApelido(e.target.value);
              if (errosCampo.apelido) setErrosCampo((p) => ({ ...p, apelido: undefined }));
            }}
            className="mt-1 block min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20"
          />
          {errosCampo.apelido && (
            <p className="mt-1 text-xs font-medium text-red-700">{errosCampo.apelido}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="cadastro-telefone"
            className="block text-sm font-semibold text-[#1a1a2e]"
          >
            Telefone (WhatsApp com DDD)
          </label>
          <input
            id="cadastro-telefone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            required
            aria-invalid={Boolean(errosCampo.telefone)}
            placeholder="(11) 99999-8888"
            value={telefone}
            onChange={(e) => {
              setTelefone(mascararTelefoneDigitacao(e.target.value));
              if (errosCampo.telefone) setErrosCampo((p) => ({ ...p, telefone: undefined }));
            }}
            className="mt-1 block min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20"
          />
          {errosCampo.telefone && (
            <p className="mt-1 text-xs font-medium text-red-700">{errosCampo.telefone}</p>
          )}
        </div>

        <div>
          <p className="block text-sm font-semibold text-[#1a1a2e]">
            Posição
          </p>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {(["linha", "goleiro"] as const).map((op) => (
              <button
                key={op}
                type="button"
                onClick={() => setPosicao(op)}
                className={`min-h-11 rounded-xl border px-3 py-2.5 text-sm font-bold capitalize transition ${
                  posicao === op
                    ? "border-[#0066e6] bg-[#e8f4ff] text-[#0066e6]"
                    : "border-[#cbd5e1] bg-white text-[#5a6270] hover:bg-[#f4f7fc]"
                }`}
              >
                {op}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label
            htmlFor="cadastro-email"
            className="block text-sm font-semibold text-[#1a1a2e]"
          >
            E-mail <span className="font-normal text-[#5a6270]">(opcional)</span>
          </label>
          <input
            id="cadastro-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 block min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20"
          />
        </div>

        <div>
          <label
            htmlFor="cadastro-senha"
            className="block text-sm font-semibold text-[#1a1a2e]"
          >
            Senha (mínimo 6 caracteres)
          </label>
          <PasswordInput
            id="cadastro-senha"
            required
            minLength={6}
            aria-invalid={Boolean(errosCampo.senha)}
            autoComplete="new-password"
            value={senha}
            onChange={(e) => {
              setSenha(e.target.value);
              if (errosCampo.senha) setErrosCampo((p) => ({ ...p, senha: undefined }));
            }}
          />
          {errosCampo.senha && (
            <p className="mt-1 text-xs font-medium text-red-700">{errosCampo.senha}</p>
          )}
        </div>

        {erro && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
            {erro}
          </div>
        )}

        <button
          type="submit"
          disabled={enviando}
          className="h-12 w-full rounded-xl bg-[#0066e6] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
        >
          {enviando ? "Enviando..." : "Enviar cadastro"}
        </button>
      </form>

      <p className="mt-4 text-center text-xs text-[#5a6270]">
        Já tem conta aprovada?{" "}
        <Link href="/login" className="font-bold text-[#0066e6] hover:underline">
          Entrar
        </Link>
      </p>
    </div>
  );
}
