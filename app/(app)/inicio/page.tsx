import { Suspense } from "react";
import Link from "next/link";
import {
  extrairConfigGrupo,
  formatarDiaSemana,
  type GrupoConfigDados,
} from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import { obterSessao } from "@/src/server/auth/sessao";
import { MuralAvisosClient } from "@/src/components/MuralAvisosClient";
import { NotificacoesPushCard } from "@/src/components/NotificacoesPushCard";

async function InicioConteudo() {
  const sessao = await obterSessao();
  if (!sessao) return null;

  const db = getDb();
  const usuario = sessao.usuario;

  const grupos: {
    id: string;
    nome: string;
    papel: string;
    config: GrupoConfigDados;
  }[] = usuario.is_superadmin
    ? ((
        await db
          .from("grupos")
          .select("id, nome, fuso, config")
          .order("criado_em", { ascending: false })
      ).data ?? []).map((g) => ({
        id: g.id,
        nome: g.nome,
        papel: "Superadmin",
        config: extrairConfigGrupo(g.config),
      }))
    : ((
        await db
          .from("membros")
          .select(
            "apelido, posicao, papel_adm, papel_fiscal, grupos!inner(id, nome, config)",
          )
          .eq("usuario_id", usuario.id)
          .eq("status", "ativo")
      ).data ?? []).map((m) => {
        const g = Array.isArray(m.grupos) ? m.grupos[0] : m.grupos;
        const papeis = [
          m.papel_adm ? "ADM" : null,
          !m.papel_adm && m.papel_fiscal ? "Fiscal" : null,
          "Jogador",
        ].filter(Boolean);
        return {
          id: g.id,
          nome: g.nome,
          papel: papeis.join(" · "),
          config: extrairConfigGrupo(g.config),
        };
      });

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-zinc-900">
          Olá, {usuario.nome}
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Bem-vindo ao sistema de lista e sorteio de futebol.
        </p>
      </div>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-zinc-900">Seus grupos</h2>
        {grupos.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-500">
            Nenhum grupo encontrado ainda.
            {usuario.is_superadmin && (
              <>
                {" "}
                <Link
                  href="/superadmin/grupos"
                  className="font-medium text-emerald-700 hover:underline"
                >
                  Criar primeiro grupo
                </Link>
              </>
            )}
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-zinc-100">
            {grupos.map((g) => {
              const diaTexto = formatarDiaSemana(g.config.dia_jogo);
              const horarioTexto = [
                diaTexto,
                g.config.hora_jogo ? `às ${g.config.hora_jogo}` : null,
              ]
                .filter(Boolean)
                .join(" ");

              return (
                <li
                  key={g.id}
                  className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="space-y-1">
                    <p className="font-medium text-zinc-900">{g.nome}</p>
                    <p className="text-xs text-zinc-500">{g.papel}</p>
                    {(horarioTexto ||
                      g.config.chave_pix ||
                      g.config.local_nome ||
                      g.config.local_url) && (
                      <div className="mt-1.5 space-y-0.5 text-xs text-zinc-600">
                        {horarioTexto && (
                          <p>
                            <span className="font-medium text-zinc-800">
                              Jogo:
                            </span>{" "}
                            {horarioTexto}
                          </p>
                        )}
                        {(g.config.local_nome || g.config.local_url) && (
                          <p>
                            <span className="font-medium text-zinc-800">
                              Local:
                            </span>{" "}
                            {g.config.local_nome || "Localização cadastrada"}
                            {g.config.local_url && (
                              <>
                                {" "}
                                <a
                                  href={g.config.local_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-medium text-emerald-700 hover:underline"
                                >
                                  Ver no mapa ↗
                                </a>
                              </>
                            )}
                          </p>
                        )}
                        {g.config.chave_pix && (
                          <p>
                            <span className="font-medium text-zinc-800">
                              Chave Pix:
                            </span>{" "}
                            <code className="rounded bg-zinc-100 px-1.5 py-0.5 text-zinc-800">
                              {g.config.chave_pix}
                            </code>
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href={`/lista?grupoId=${g.id}`}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Lista
                    </Link>
                    <Link
                      href={`/minha-inscricao?grupoId=${g.id}`}
                      className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      Inscrição
                    </Link>
                    {(usuario.is_superadmin || g.papel.includes("ADM")) && (
                      <>
                        <Link
                          href={`/gestao/configuracoes?grupoId=${g.id}`}
                          className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                        >
                          Configurações
                        </Link>
                        <Link
                          href={`/gestao/pendentes?grupoId=${g.id}`}
                          className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                        >
                          Pendentes
                        </Link>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <NotificacoesPushCard />

      <MuralAvisosClient
        grupos={grupos.map((g) => ({ id: g.id, nome: g.nome }))}
      />
    </div>
  );
}

export default function InicioPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-zinc-500">Carregando...</p>}
    >
      <InicioConteudo />
    </Suspense>
  );
}
