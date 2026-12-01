import { Suspense } from "react";
import { getDb } from "@/src/server/db";
import { obterSessao } from "@/src/server/auth/sessao";
import { formatarTelefone } from "@/src/lib/telefone";
import { TrocarSenhaForm } from "@/src/components/TrocarSenhaForm";
import { PosicaoPerfilClient } from "@/src/components/PosicaoPerfilClient";
import { TermoPerfilCard } from "@/src/components/TermoPerfilCard";

async function PerfilConteudo() {
  const sessao = await obterSessao();
  if (!sessao) return null;

  const { usuario } = sessao;

  const { data: usuarioDados } = await getDb()
    .from("usuarios")
    .select("aceitou_termo_em")
    .eq("id", usuario.id)
    .maybeSingle();

  const aceitouTermoEm =
    (usuarioDados?.aceitou_termo_em as string | null) ?? null;

  const { data: membros } = await getDb()
    .from("membros")
    .select("grupo_id, apelido, posicao, grupos!inner(nome)")
    .eq("usuario_id", usuario.id)
    .eq("status", "ativo");

  const vinculos = (membros ?? []).map((m) => {
    const g = Array.isArray(m.grupos) ? m.grupos[0] : m.grupos;
    return {
      grupoId: m.grupo_id,
      grupoNome: g.nome,
      apelido: m.apelido,
      posicao: m.posicao as "linha" | "goleiro",
    };
  });

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <h1 className="text-2xl font-bold text-zinc-900">Meu perfil</h1>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-zinc-900">Dados</h2>
        <dl className="mt-3 space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-zinc-500">Nome</dt>
            <dd className="font-medium text-zinc-900">{usuario.nome}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-zinc-500">Telefone</dt>
            <dd className="font-medium text-zinc-900">
              {formatarTelefone(usuario.telefone)}
            </dd>
          </div>
          {usuario.email && (
            <div className="flex justify-between">
              <dt className="text-zinc-500">E-mail</dt>
              <dd className="font-medium text-zinc-900">{usuario.email}</dd>
            </div>
          )}
        </dl>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
        <h2 className="mb-1 text-base font-semibold text-zinc-900">
          Apelido e posição
        </h2>
        <p className="mb-4 text-xs text-zinc-500">
          Altere seu apelido quando quiser ou alterne entre Linha e Goleiro antes de se inscrever no jogo.
        </p>
        <PosicaoPerfilClient vinculosIniciais={vinculos} />
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-base font-semibold text-zinc-900">
          Trocar senha
        </h2>
        <TrocarSenhaForm />
      </section>

      <TermoPerfilCard aceitouEmInicial={aceitouTermoEm} />
    </div>
  );
}

export default function PerfilPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-zinc-500">Carregando...</p>}
    >
      <PerfilConteudo />
    </Suspense>
  );
}
