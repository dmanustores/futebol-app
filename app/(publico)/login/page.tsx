"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [telefone, setTelefone] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setCarregando(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ telefone, senha }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível entrar.");
        return;
      }

      if (data.usuario?.senha_temporaria) {
        router.replace("/trocar-senha");
      } else {
        router.replace("/inicio");
      }
      router.refresh();
    } catch {
      setErro("Erro de conexão. Tente novamente.");
    } finally {
      setCarregando(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center bg-gradient-to-b from-[#03173d] via-[#06204f] to-[#0a2a5e] px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#007a38] text-white shadow-lg ring-1 ring-[#8de6ad]/40">
            <svg
              className="h-7 w-7"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="9" />
              <polygon points="12 7.5 15.8 10.2 14.4 14.7 9.6 14.7 8.2 10.2" />
              <path d="M12 3v4.5M20.5 9.2l-4.7 1M17.3 19.3l-2.9-4.6M6.7 19.3l2.9-4.6M3.5 9.2l4.7 1" />
            </svg>
          </div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#8de6ad]">
            Seu grupo. Seu futebol.
          </p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-white">
            Lista de Futebol
          </h1>
          <p className="mt-1.5 text-sm text-[#c5d5e9]">
            Entre com seu WhatsApp para confirmar presença e acompanhar os times
          </p>
        </div>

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
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
                className="mt-1.5 block w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-3 text-sm text-[#1a1a2e] outline-none transition focus:border-[#007a38] focus:bg-white focus:ring-2 focus:ring-[#007a38]/20"
              />
            </div>

            <div>
              <label
                htmlFor="senha"
                className="block text-sm font-semibold text-[#1a1a2e]"
              >
                Senha
              </label>
              <input
                id="senha"
                type="password"
                autoComplete="current-password"
                required
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                className="mt-1.5 block w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-3 text-sm text-[#1a1a2e] outline-none transition focus:border-[#007a38] focus:bg-white focus:ring-2 focus:ring-[#007a38]/20"
              />
            </div>

            {erro && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
                {erro}
              </div>
            )}

            <button
              type="submit"
              disabled={carregando}
              className="mt-2 flex h-12 w-full items-center justify-center rounded-xl bg-[#007a38] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#00602c] disabled:opacity-60"
            >
              {carregando ? "Entrando..." : "Entrar no meu racha"}
            </button>
          </form>

          <div className="mt-6 rounded-xl bg-[#f5f7fa] p-3.5 text-center text-xs leading-relaxed text-[#5a6270]">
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
