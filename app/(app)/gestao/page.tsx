"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PlanoBadge } from "@/src/components/PlanoBadge";
import { useGrupoSalvo } from "@/src/components/GrupoSeletorTopo";
import { resolverGrupoId, useGrupos } from "@/src/components/GruposProvider";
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
  | "plano"
> = {
  "/gestao/pendentes": "pend.gerenciar",
  "/gestao/sorteio": "sorteio",
  "/gestao/configuracoes": "configuracoes",
  "/gestao/membros": "membros",
  "/gestao/presenca": "presenca",
  "/gestao/financeiro": "financeiro",
  "/gestao/logs": "tela.logs",
  "/gestao/plano": "plano",
};

export default function GestaoHubPage() {
  const { total: totalPendentes } = usePendentesNotificacao();
  const { grupos } = useGrupos();
  const searchParams = useSearchParams();
  const grupoSalvo = useGrupoSalvo();
  const grupoAtivoId = resolverGrupoId(
    grupos,
    searchParams.get("grupoId"),
    grupoSalvo,
  );
  const grupoAtivo = grupos.find((g) => g.id === grupoAtivoId) ?? grupos[0];

  const abasVisiveis = ABAS_GESTAO.filter((aba) => {
    const chave = MAPA_CHAVE_ABA[aba.href];
    if (!chave || !grupoAtivo) return true;
    const perms = resolverPermissoesGrupo(grupoAtivo.config?.permissoes);
    const ctx = {
      isSuperadmin: Boolean(grupoAtivo.is_superadmin),
      papelAdm: Boolean(grupoAtivo.papel_adm),
      papelFiscal: Boolean(grupoAtivo.papel_fiscal),
      permissoes: perms,
    };
    if (chave === "configuracoes") return temAcessoTelaConfiguracoes(ctx);
    if (chave === "membros") return temAcessoTelaMembros(ctx);
    if (chave === "financeiro") return temAcessoTelaFinanceiro(ctx);
    if (chave === "presenca") return temAcessoTelaPresenca(ctx);
    if (chave === "sorteio") return temAcessoTelaSorteio(ctx);
    if (chave === "plano") return ctx.isSuperadmin || ctx.papelAdm;
    if (
      chave === "tela.logs" &&
      grupoAtivo.permissoesPlano &&
      !grupoAtivo.permissoesPlano.permiteLogs
    ) {
      return false;
    }
    return temPermissaoGestao(ctx, chave);
  });

  return (
    <PageContainer variante="padrao" className="space-y-5">
      <section className="rounded-2xl border border-[#d5dbe6] bg-gradient-to-br from-white via-[#f8fbff] to-[#eaf2ff] p-5 text-[#0f172a] shadow-sm dark:border-[#1e3a6e] dark:from-[#021849] dark:via-[#06204f] dark:to-[#0a2a6b] dark:text-white">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-[0.6875rem] font-bold uppercase tracking-widest text-[#0066e6] dark:text-[#38c6ff]">
              Administração
            </p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#0f172a] dark:text-white">
              Painel de Gestão
            </h1>
          </div>
          {grupoAtivo?.situacaoPlano &&
            (grupoAtivo.is_superadmin || grupoAtivo.papel_adm) && (
              <Link
                href={`/gestao/plano?grupoId=${encodeURIComponent(grupoAtivo.id)}`}
                className="transition hover:opacity-90"
              >
                <PlanoBadge
                  planoEfetivo={grupoAtivo.situacaoPlano.planoEfetivo}
                  emTrial={grupoAtivo.situacaoPlano.emTrial}
                />
              </Link>
            )}
        </div>
        <p className="mt-1 text-xs text-[#475569] dark:text-[#c5d5e9]">
          {grupoAtivo
            ? `Área de gestão para ${grupoAtivo.nome}.`
            : "Escolha a área que deseja gerenciar no seu grupo."}
        </p>
      </section>

      {abasVisiveis.length === 0 ? (
        <section className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-center shadow-xs dark:border-[#1e3a6e] dark:bg-[#0d1e3d]">
          <p className="text-sm font-bold text-[#1a1a2e] dark:text-white">
            Neste grupo seu acesso é de Jogador
          </p>
          <p className="mt-1 text-xs text-[#5a6270] dark:text-[#9fb3d1]">
            Troque de grupo no topo para gerenciar outro grupo ou volte para o início.
          </p>
          <Link
            href="/inicio"
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#0052bd]"
          >
            Voltar ao Início
          </Link>
        </section>
      ) : (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {abasVisiveis.map((aba, idx) => {
            const mostrarBadge =
              aba.href === "/gestao/pendentes" && totalPendentes > 0;
            const expandirUltimaLinhaMobile =
              abasVisiveis.length % 2 === 1 && idx === abasVisiveis.length - 1;
            const hrefComGrupo = grupoAtivo
              ? `${aba.href}?grupoId=${encodeURIComponent(grupoAtivo.id)}`
              : aba.href;
            return (
              <Link
                key={aba.href}
                href={hrefComGrupo}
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
      )}
    </PageContainer>
  );
}
