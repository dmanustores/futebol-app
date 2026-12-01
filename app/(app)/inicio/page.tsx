import { Suspense } from "react";
import Link from "next/link";
import { getDb } from "@/src/server/db";
import { obterSessao } from "@/src/server/auth/sessao";

async function InicioConteudo() {
  const sessao = await obterSessao();
  if (!sessao) return null;

  const db = getDb();
  const usuario = sessao.usuario;

  const grupos = usuario.is_superadmin
    ? ((
        await db
          .from("grupos")
          .select("id, nome, fuso")
          .order("criado_em", { ascending: false })
      ).data ?? []).map((g) => ({
        id: g.id,
        nome: g.nome,
        papel: "Superadmin",
      }))
    : ((
        await db
          .from("membros")
          .select("apelido, posicao, papel_adm, papel_fiscal, grupos!inner(id, nome)")
          .eq("usuario_id", usuario.id)
          .eq("status", "ativo")
      ).data ?? []).map((m) => {
        const g = Array.isArray(m.grupos) ? m.grupos[0] : m.grupos;
        const papeis = [
          m.papel_adm ? "ADM" : null,
          m.papel_fiscal ? "Fiscal" : null,
          "Jogador",
        ].filter(Boolean);
        return {
          id: g.id,
          nome: g.nome,
          papel: papeis.join(" · "),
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
            {grupos.map((g) => (
              <li
                key={g.id}
                className="flex items-center justify-between py-3 first:pt-0 last:pb-0"
              >
                <div>
                  <p className="font-medium text-zinc-900">{g.nome}</p>
                  <p className="text-xs text-zinc-500">{g.papel}</p>
                </div>
                {(usuario.is_superadmin || g.papel.includes("ADM")) && (
                  <Link
                    href={`/gestao/pendentes?grupoId=${g.id}`}
                    className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    Cadastros pendentes
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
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
