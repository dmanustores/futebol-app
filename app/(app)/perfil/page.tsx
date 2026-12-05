import { Suspense } from "react";
import { getDb } from "@/src/server/db";
import { obterSessao } from "@/src/server/auth/sessao";
import { obterEstatisticasTemporadaUsuario } from "@/src/server/temporada";
import { formatarTelefone } from "@/src/lib/telefone";
import { AppLoader } from "@/src/components/AppLoader";
import { CartaJogadorCard } from "@/src/components/CartaJogadorCard";
import { PageContainer } from "@/src/components/PageContainer";
import { TrocarSenhaForm } from "@/src/components/TrocarSenhaForm";
import { PosicaoPerfilClient } from "@/src/components/PosicaoPerfilClient";
import { TermoPerfilCard } from "@/src/components/TermoPerfilCard";
import { VoltarMaisRodape, VoltarMaisTopo } from "@/src/components/VoltarMais";

async function PerfilConteudo() {
  const sessao = await obterSessao();
  if (!sessao) return null;

  const { usuario } = sessao;

  const [{ data: usuarioDados }, { data: membros }, statsTemporada] =
    await Promise.all([
      getDb()
        .from("usuarios")
        .select("aceitou_termo_em")
        .eq("id", usuario.id)
        .maybeSingle(),
      getDb()
        .from("membros")
        .select("grupo_id, apelido, posicao, grupos!inner(nome)")
        .eq("usuario_id", usuario.id)
        .eq("status", "ativo"),
      obterEstatisticasTemporadaUsuario(usuario.id, usuario.nome),
    ]);

  const aceitouTermoEm =
    (usuarioDados?.aceitou_termo_em as string | null) ?? null;

  const vinculos = (membros ?? []).map((m) => {
    const g = Array.isArray(m.grupos) ? m.grupos[0] : m.grupos;
    return {
      grupoId: m.grupo_id,
      grupoNome: g.nome,
      apelido: m.apelido,
      posicao: m.posicao as "linha" | "goleiro",
    };
  });

  const inicial = (usuario.nome.trim()[0] || "J").toUpperCase();

  return (
    <PageContainer variante="padrao" className="space-y-5">
      <VoltarMaisTopo />
      <div className="grid grid-cols-1 gap-5 min-[1440px]:grid-cols-12 min-[1440px]:items-start">
        <div className="space-y-5 min-[1440px]:col-span-5">
          {/* Hero do Perfil */}
          <section className="rounded-2xl bg-gradient-to-br from-[#021849] via-[#06204f] to-[#0a2a6b] p-5 text-white shadow-sm">
            <div className="flex items-center gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#0066e6] text-xl font-extrabold text-white ring-2 ring-[#38c6ff]/40">
                {inicial}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#38c6ff]">
                  Meu perfil
                </p>
                <h1 className="truncate text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                  {usuario.nome}
                </h1>
                <p className="text-xs text-[#c5d5e9]">
                  {formatarTelefone(usuario.telefone)}
                  {usuario.email ? ` · ${usuario.email}` : ""}
                </p>
              </div>
            </div>
          </section>

          {/* Carta do Jogador com estatísticas reais da temporada */}
          <CartaJogadorCard nomeUsuario={usuario.nome} stats={statsTemporada} />
        </div>

        <div className="space-y-5 min-[1440px]:col-span-7">
          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
            <h2 className="mb-1 text-base font-bold tracking-tight text-[#1a1a2e]">
              Apelido e posição
            </h2>
            <p className="mb-4 text-xs text-[#5a6270]">
              Altere seu apelido quando quiser ou alterne entre Linha e Goleiro antes de se inscrever no jogo.
            </p>
            <PosicaoPerfilClient vinculosIniciais={vinculos} />
          </section>

          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
            <h2 className="mb-4 text-base font-bold tracking-tight text-[#1a1a2e]">
              Trocar senha
            </h2>
            <TrocarSenhaForm />
          </section>

          <TermoPerfilCard aceitouEmInicial={aceitouTermoEm} />
        </div>
      </div>
      <VoltarMaisRodape />
    </PageContainer>
  );
}

export default function PerfilPage() {
  return (
    <Suspense fallback={<AppLoader mensagem="Carregando perfil..." />}>
      <PerfilConteudo />
    </Suspense>
  );
}
