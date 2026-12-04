"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PasswordInput } from "@/src/components/PasswordInput";

export function TrocarSenhaForm({
  obrigatoria = false,
}: {
  obrigatoria?: boolean;
}) {
  const router = useRouter();
  const [senhaAtual, setSenhaAtual] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setSucesso(false);

    if (novaSenha !== confirmacao) {
      setErro("A confirmação da nova senha não confere.");
      return;
    }

    setEnviando(true);
    try {
      const res = await fetch("/api/auth/trocar-senha", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ senhaAtual, novaSenha }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível trocar a senha.");
        return;
      }

      setSucesso(true);
      setSenhaAtual("");
      setNovaSenha("");
      setConfirmacao("");

      if (obrigatoria) {
        router.replace("/inicio");
        router.refresh();
      }
    } catch {
      setErro("Erro de conexão. Tente novamente.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="senha-atual"
          className="block text-sm font-semibold text-[#1a1a2e]"
        >
          {obrigatoria ? "Senha temporária recebida" : "Senha atual"}
        </label>
        <PasswordInput
          id="senha-atual"
          required
          autoComplete="current-password"
          value={senhaAtual}
          onChange={(e) => setSenhaAtual(e.target.value)}
        />
      </div>

      <div>
        <label
          htmlFor="nova-senha"
          className="block text-sm font-semibold text-[#1a1a2e]"
        >
          Nova senha (mínimo 6 caracteres)
        </label>
        <PasswordInput
          id="nova-senha"
          required
          minLength={6}
          autoComplete="new-password"
          value={novaSenha}
          onChange={(e) => setNovaSenha(e.target.value)}
        />
      </div>

      <div>
        <label
          htmlFor="confirmar-nova-senha"
          className="block text-sm font-semibold text-[#1a1a2e]"
        >
          Confirmar nova senha
        </label>
        <PasswordInput
          id="confirmar-nova-senha"
          required
          minLength={6}
          autoComplete="new-password"
          value={confirmacao}
          onChange={(e) => setConfirmacao(e.target.value)}
        />
      </div>

      {erro && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
          {erro}
        </div>
      )}

      {sucesso && (
        <div className="rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-3.5 py-2.5 text-sm font-semibold text-[#0066e6]">
          Senha alterada com sucesso!
        </div>
      )}

      <button
        type="submit"
        disabled={enviando}
        className="h-11 w-full rounded-xl bg-[#0066e6] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
      >
        {enviando ? "Salvando..." : "Salvar nova senha"}
      </button>
    </form>
  );
}
