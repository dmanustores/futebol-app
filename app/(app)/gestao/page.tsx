"use client";

import Link from "next/link";
import { useGrupos } from "@/src/components/GruposProvider";
import { usePendentesNotificacao } from "@/src/components/PendentesNotificacaoProvider";
import { ABAS_GESTAO, GestaoIcon } from "@/src/components/GestaoTabs";
import { PageContainer } from "@/src/components/PageContainer";
import {
  resolverPermissoesGrupo,
  temAcessoTelaConfiguracoes,
  temAcessoTelaFinanceiro,
  temAcessoTelaMembros,
  temAcessoTelaPresenca,
  temAcessoTelaSorteio,
  temPermissaoGestao,
  type ChavePermissaoGestao,
} from "@/src/domain/permissoes";

const MAPA_CHAVE_ABA: Record<
  string,
  | ChavePermissaoGestao
  | "configuracoes"
  | "membros"
  | "financeiro"
  | "presenca"
  | "sorteio"
> = {
  "/gestao/pendentes": "pend.gerenciar",
  "/gestao/sorteio": "sorteio",
  "/gestao/configuracoes": "configuracoes",
  "/gestao/membros": "membros",
  "/gestao/presenca": "presenca",
  "/gestao/financeiro": "financeiro",
  "/gestao/logs": "tela.logs",
};

export default function GestaoHubPage() {
  const { total: totalPendentes } = usePendentesNotificacao();
  const { grupos } = useGrupos();

  const abasVisiveis = ABAS_GESTAO.filter((aba) => {
    const chave = MAPA_CHAVE_ABA[aba.href];
    if (!chave || grupos.length === 0) return true;
    return grupos.some((g) => {
      const perms = resolverPermissoesGrupo(g.config?.permissoes);
      const ctx = {
        papelAdm: Boolean(g.papel_adm),
        papelFiscal: Boolean(g.papel_fiscal),
        permissoes: perms,
      };
      if (chave === "configuracoes") return temAcessoTelaConfiguracoes(ctx);
      if (chave === "membros") return temAcessoTelaMembros(ctx);
      if (chave === "financeiro") return temAcessoTelaFinanceiro(ctx);
      if (chave === "presenca") return temAcessoTelaPresenca(ctx);
      if (chave === "sorteio") return temAcessoTelaSorteio(ctx);
      return temPermissaoGestao(ctx, chave);
    });
  });

  return (
    <PageContainer variante="padrao" className="space-y-5">
      <section className="rounded-2xl border border-[#d5dbe6] bg-gradient-to-br from-white via-[#f8fbff] to-[#eaf2ff] p-5 text-[#0f172a] shadow-sm dark:border-[#1e3a6e] dark:from-[#021849] dark:via-[#06204f] dark:to-[#0a2a6b] dark:text-white">
        <p className="text-[0.6875rem] font-bold uppercase tracking-widest text-[#0066e6] dark:text-[#38c6ff]">
          Administração
        </p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#0f172a] dark:text-white">
          Painel de Gestão
        </h1>
        <p className="mt-1 text-xs text-[#475569] dark:text-[#c5d5e9]">
          Escolha a área que deseja gerenciar no seu grupo.
        </p>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        {abasVisiveis.map((aba, idx) => {
          const mostrarBadge =
            aba.href === "/gestao/pendentes" && totalPendentes > 0;
          const expandirUltimaLinhaMobile =
            abasVisiveis.length % 2 === 1 && idx === abasVisiveis.length - 1;
          return (
            <Link
              key={aba.href}
              href={aba.href}
              className={`group relative flex flex-col justify-between gap-3 rounded-2xl border p-4 transition active:scale-[0.98] ${
                expandirUltimaLinhaMobile ? "col-span-2 sm:col-span-1" : ""
              } ${
                mostrarBadge
                  ? "border-amber-300 bg-amber-50/70 shadow-xs"
                  : "border-[#e2e8f0] bg-white hover:border-[#cbd5e1]"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    mostrarBadge
                      ? "icon-futuristic-amber text-amber-700 dark:text-amber-400"
                      : "icon-futuristic-blue text-[#0066e6] dark:text-[#38bdf8]"
                  }`}
                >
                  <GestaoIcon
                    name={aba.icon}
                    className="icon-futuristic-svg h-5 w-5"
                  />
                </span>
                {mostrarBadge ? (
                  <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-red-500 px-1.5 text-xs font-extrabold text-white">
                    {totalPendentes}
                  </span>
                ) : (
                  <span className="text-xs font-bold text-[#475569] transition group-hover:translate-x-0.5 group-hover:text-[#0066e6]">
                    →
                  </span>
                )}
              </div>

              <div className="min-w-0">
                <p className="text-sm leading-snug font-extrabold text-[#1a1a2e]">
                  {aba.label}
                </p>
                <p className="mt-0.5 text-xs leading-snug text-[#5a6270]">
                  {mostrarBadge
                    ? `${totalPendentes} aguardando`
                    : aba.descricao}
                </p>
              </div>
            </Link>
          );
        })}
      </section>
    </PageContainer>
  );
}
