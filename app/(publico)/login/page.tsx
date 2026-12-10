"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PasswordInput } from "@/src/components/PasswordInput";
import { InstalarAppBanner } from "@/src/components/InstalarAppBanner";
import { sanitizarDestinoPosLogin } from "@/src/lib/redirect-seguro";
import {
  mascararTelefoneDigitacao,
  normalizarTelefone,
} from "@/src/lib/telefone";

function LoginForm() {
  const searchParams = useSearchParams();
  const nextDestino = sanitizarDestinoPosLogin(searchParams.get("next"));
  const [telefone, setTelefone] = useState("");
  const [senha, setSenha] = useState("");
  const [erroTelefone, setErroTelefone] = useState<string | null>(null);
  const [erroSenha, setErroSenha] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [erroLogo, setErroLogo] = useState(false);
  const [carregando, setCarregando] = useState(false);

  useEffect(() => {
    let ativo = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => {
        if (!ativo || !res.ok) return;
        const data = await res.json();
        if (!ativo || !data?.usuario) return;
        if (data.usuario.senha_temporaria) {
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.assign("/trocar-senha");
        } else {
          window.location.assign(nextDestino);
        }
      })
      .catch(() => {
        // segue normalmente na tela de login
      });
    return () => {
      ativo = false;
    };
  }, [nextDestino]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setErroTelefone(null);
    setErroSenha(null);

    const digitos = normalizarTelefone(telefone);
    if (digitos.length < 10) {
      setErroTelefone("Informe o WhatsApp completo com DDD (ex.: (11) 99999-8888).");
      return;
    }
    if (!senha) {
      setErroSenha("Informe sua senha.");
      return;
    }

    setCarregando(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ telefone: digitos, senha }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível entrar.");
        return;
      }

      if (data.usuario?.senha_temporaria) {
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/trocar-senha");
      } else {
        window.location.assign(nextDestino);
      }
    } catch {
      setErro("Erro de conexão. Tente novamente.");
    } finally {
      setCarregando(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center bg-gradient-to-b from-[#021849] via-[#06204f] to-[#0a2a6b] px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          {!erroLogo && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src="/logo-peneira.png"
              alt="Peneira FC"
              onError={() => setErroLogo(true)}
              className="mx-auto mb-3 h-28 w-28 object-contain drop-shadow-[0_10px_24px_rgba(0,102,230,0.45)]"
            />
          )}
          <p className="text-xs font-semibold uppercase tracking-wider text-[#38c6ff]">
            Seu grupo. Seu futebol.
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white">
            Peneira FC
          </h1>
          <p className="mt-1.5 px-2 text-sm text-[#c5d5e9]">
            Entre com seu WhatsApp para confirmar presença e acompanhar os times
          </p>
        </div>

        <InstalarAppBanner modo="login" />

        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 shadow-xl sm:p-7">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="telefone"
                className="block text-sm font-semibold text-[#1a1a2e]"
              >
                Telefone (WhatsApp com DDD)
              </label>
              <input
                id="telefone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                required
                placeholder="(11) 99999-8888"
                aria-invalid={Boolean(erroTelefone)}
                aria-describedby={erroTelefone ? "login-erro-telefone" : undefined}
                value={telefone}
                onChange={(e) => {
                  setTelefone(mascararTelefoneDigitacao(e.target.value));
                  if (erroTelefone) setErroTelefone(null);
                }}
                className={`mt-1.5 block w-full rounded-xl border bg-[#f8fafc] px-3.5 py-3 text-sm text-[#1a1a2e] placeholder:text-[#5a6270] outline-none transition focus:bg-white focus:ring-2 ${
                  erroTelefone
                    ? "border-red-400 focus:border-red-500 focus:ring-red-200"
                    : "border-[#cbd5e1] focus:border-[#0066e6] focus:ring-[#0066e6]/20"
                }`}
              />
              {erroTelefone && (
                <p id="login-erro-telefone" className="mt-1.5 text-xs font-medium text-red-700">
                  {erroTelefone}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="senha"
                className="block text-sm font-semibold text-[#1a1a2e]"
              >
                Senha
              </label>
              <PasswordInput
                id="senha"
                autoComplete="current-password"
                required
                aria-invalid={Boolean(erroSenha)}
                aria-describedby={erroSenha ? "login-erro-senha" : undefined}
                value={senha}
                onChange={(e) => {
                  setSenha(e.target.value);
                  if (erroSenha) setErroSenha(null);
                }}
                className="py-3"
              />
              {erroSenha && (
                <p id="login-erro-senha" className="mt-1.5 text-xs font-medium text-red-700">
                  {erroSenha}
                </p>
              )}
            </div>

            {erro && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
                {erro}
              </div>
            )}

            <button
              type="submit"
              disabled={carregando}
              className="mt-2 flex h-12 w-full items-center justify-center rounded-xl bg-[#0066e6] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
            >
              {carregando ? "Entrando..." : "Acesso às Partidas"}
            </button>
          </form>

          <div className="mt-6 rounded-xl bg-[#f4f7fc] p-3.5 text-center text-xs leading-relaxed text-[#5a6270]">
            <p>
              Ainda não tem conta? Peça o{" "}
              <strong className="text-[#1a1a2e]">link de convite</strong> ao ADM
              do seu grupo.
            </p>
            <p className="mt-1">
              Esqueceu a senha? Solicite uma{" "}
              <strong className="text-[#1a1a2e]">senha temporária</strong> ao
              ADM.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
