"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, ChevronDown, ChevronRight, Shield, UserPlus } from "lucide-react";
import { useGrupoSalvo } from "@/src/components/GrupoSeletorTopo";
import { resolverGrupoId, useGrupos } from "@/src/components/GruposProvider";
import { MapaLinksIcones } from "@/src/components/MapaLinksIcones";
import { PlanoBadge } from "@/src/components/PlanoBadge";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";

export interface GrupoInicioResumo {
  id: string;
  nome: string;
  papel: string;
  horarioTexto: string;
  localNome: string;
  localUrl: string;
  localLat: number | null;
  localLng: number | null;
  chavePix: string;
  saldoCaixaTexto: string | null;
  saldoCaixaPositivo: boolean;
  saldoCaixaMesLabel: string | null;
  podeConfigurar: boolean;
  podeVerPendentes: boolean;
  codigoConvite?: string;
}

interface Props {
  grupos: GrupoInicioResumo[];
  isSuperadmin: boolean;
}

function resumirNomeLocal(localNome: string): string {
  const limpo = localNome.trim();
  if (!limpo) return "";
  const primeiro = limpo.split(/\s+-\s+|,/)[0]?.trim();
  return primeiro || limpo;
}

function SeusGruposConteudo({ grupos, isSuperadmin }: Props) {
  const { grupos: gruposCtx } = useGrupos();
  const searchParams = useSearchParams();
  const grupoSalvo = useGrupoSalvo();
  const grupoIdQuery = searchParams.get("grupoId") ?? "";
  const grupoAtivoId = resolverGrupoId(grupos, grupoIdQuery, grupoSalvo);

  const [expandidoId, setExpandidoId] = useState<string | null>(null);
  const [conviteCopiadoId, setConviteCopiadoId] = useState<string | null>(null);

  async function copiarConviteGrupo(grupoId: string, codigo: string) {
    const url = `${window.location.origin}/convite/${codigo}`;
    try {
      await navigator.clipboard.writeText(url);
      setConviteCopiadoId(grupoId);
      setTimeout(() => {
        setConviteCopiadoId((prev) => (prev === grupoId ? null : prev));
      }, 2500);
    } catch {
      window.prompt("Copie o link de convite do grupo:", url);
    }
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-base font-bold tracking-tight text-[#1a1a2e]">
          Seus grupos ({grupos.length})
        </h2>
        {isSuperadmin && (
          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/superadmin/feedbacks"
              className="tap-target text-xs font-semibold text-[#0066e6] hover:underline"
            >
              Feedbacks →
            </Link>
            <Link
              href="/superadmin/grupos"
              className="tap-target text-xs font-semibold text-[#0066e6] hover:underline"
            >
              Gerenciar grupos →
            </Link>
          </div>
        )}
      </div>

      {grupos.length === 0 ? (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-center text-sm text-[#5a6270]">
          Nenhum grupo encontrado ainda.
          {isSuperadmin && (
            <>
              {" "}
              <Link
                href="/superadmin/grupos"
                className="font-semibold text-[#0066e6] hover:underline"
              >
                Criar primeiro grupo
              </Link>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {grupos.map((g) => {
            const aberto = expandidoId === g.id;
            const ehAtivo = grupos.length > 1 && g.id === grupoAtivoId;
            const localCurto = resumirNomeLocal(g.localNome);
            const resumoLinha = [g.horarioTexto, localCurto]
              .filter(Boolean)
              .join(" · ");
            const grupoCtx = gruposCtx.find((item) => item.id === g.id);
            const mostrarPlano =
              Boolean(
                isSuperadmin ||
                  grupoCtx?.is_superadmin ||
                  grupoCtx?.papel_adm ||
                  grupoCtx?.papel_fiscal,
              ) && Boolean(grupoCtx?.situacaoPlano);

            return (
              <article
                key={g.id}
                className={`overflow-hidden rounded-2xl border transition ${
                  ehAtivo
                    ? "border-[#0066e6] bg-[#f4f9ff] ring-1 ring-[#0066e6]/20 dark:border-[#38c6ff]/75 dark:bg-[#0a214d] dark:ring-1 dark:ring-[#38c6ff]/25"
                    : aberto
                      ? "border-[#93c5fd] bg-white shadow-xs dark:border-[#38c6ff]/50 dark:bg-[#081636]"
                      : "border-[#e2e8f0] bg-white hover:border-[#cbd5e1] dark:border-[#1e3a6e]/70 dark:bg-[#081636] dark:hover:border-[#274884]"
                }`}
              >
                <button
                  type="button"
                  aria-expanded={aberto}
                  onClick={() =>
                    setExpandidoId((atual) => (atual === g.id ? null : g.id))
                  }
                  className="flex min-h-16 w-full items-center justify-between gap-3 p-3.5 text-left transition hover:bg-[#f8fafc] sm:p-4 dark:hover:bg-[#0b1e47]/60"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${
                        ehAtivo || aberto
                          ? "bg-[#0066e6] text-white shadow-xs"
                          : "bg-[#f1f5f9] text-[#5a6270] dark:bg-[#0b1e47] dark:text-[#6482b0]"
                      }`}
                    >
                      <Shield
                        size={ICON_SIZE.sm}
                        strokeWidth={ICON_STROKE}
                        aria-hidden="true"
                      />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="truncate text-sm font-extrabold tracking-tight text-[#1a1a2e] dark:text-white">
                          {g.nome}
                        </h3>
                        {ehAtivo && (
                          <span className="rounded-full bg-[#0066e6] px-2 py-0.5 text-[10px] font-extrabold text-white">
                            Ativo
                          </span>
                        )}
                        <span className="rounded-full bg-[#e8f4ff] px-2 py-0.5 text-[11px] font-semibold text-[#0066e6] dark:bg-[#0e2d66] dark:text-[#7cc4ff]">
                          {g.papel}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[#5a6270] dark:text-[#9fb3d1]">
                        {resumoLinha || "Toque para ver detalhes e atalhos"}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 text-[#5a6270] dark:text-[#9fb3d1]">
                    {mostrarPlano && grupoCtx?.situacaoPlano && (
                      <PlanoBadge
                        planoEfetivo={grupoCtx.situacaoPlano.planoEfetivo}
                        emTrial={grupoCtx.situacaoPlano.emTrial}
                      />
                    )}
                    {aberto ? (
                      <ChevronDown
                        size={ICON_SIZE.sm}
                        strokeWidth={ICON_STROKE}
                        aria-hidden="true"
                      />
                    ) : (
                      <ChevronRight
                        size={ICON_SIZE.sm}
                        strokeWidth={ICON_STROKE}
                        aria-hidden="true"
                      />
                    )}
                  </div>
                </button>

                {aberto && (
                  <div className="space-y-3 border-t border-[#e2e8f0] bg-[#f8fafc] p-4 dark:border-[#1e3a6e] dark:bg-[#06112b]">
                    {(g.horarioTexto ||
                      g.chavePix ||
                      g.localNome ||
                      g.localUrl) && (
                      <div className="grid gap-3 rounded-xl bg-white p-3.5 text-xs text-[#5a6270] ring-1 ring-[#e2e8f0] sm:grid-cols-2 dark:bg-[#081636] dark:text-[#9fb3d1] dark:ring-[#1e3a6e]">
                        {g.horarioTexto && (
                          <div>
                            <p className="text-[0.6875rem] font-semibold uppercase tracking-wider text-[#5a6270] dark:text-[#9fb3d1]">
                              Horário do jogo
                            </p>
                            <p className="mt-0.5 text-sm font-semibold text-[#1a1a2e] dark:text-white">
                              {g.horarioTexto}
                            </p>
                          </div>
                        )}
                        {(g.localNome || g.localUrl) && (
                          <div>
                            <p className="text-[0.6875rem] font-semibold uppercase tracking-wider text-[#5a6270] dark:text-[#9fb3d1]">
                              Local
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-sm font-semibold text-[#1a1a2e] dark:text-white">
                              <span>
                                {localCurto || "Localização cadastrada"}
                              </span>
                              <MapaLinksIcones
                                localUrl={g.localUrl}
                                localLat={g.localLat}
                                localLng={g.localLng}
                                localNome={g.localNome}
                              />
                            </div>
                          </div>
                        )}
                        {g.chavePix && (
                          <div className="sm:col-span-2">
                            <p className="text-[0.6875rem] font-semibold uppercase tracking-wider text-[#5a6270] dark:text-[#9fb3d1]">
                              Chave Pix
                            </p>
                            <code className="mt-1 block w-fit break-all rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-2.5 py-1 text-xs font-semibold text-[#1a1a2e] dark:border-[#1e3a6e] dark:bg-[#0b1e47] dark:text-white">
                              {g.chavePix}
                            </code>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-2">
                      <Link
                        href={`/lista?grupoId=${g.id}`}
                        className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-xl bg-[#0066e6] px-2 py-2 text-center text-[11px] font-bold text-white transition hover:bg-[#0052bd] sm:px-3 sm:text-xs"
                      >
                        Lista
                      </Link>
                      <Link
                        href={`/minha-inscricao?grupoId=${g.id}`}
                        className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-2 py-2 text-center text-[11px] font-bold text-[#0066e6] transition hover:bg-[#d6ebff] sm:px-3 sm:text-xs"
                      >
                        Inscrição
                      </Link>
                      <Link
                        href={`/times?grupoId=${g.id}`}
                        className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-xl border border-[#e2e8f0] bg-white px-2 py-2 text-center text-[11px] font-semibold text-[#1a1a2e] transition hover:bg-[#f4f7fc] sm:px-3 sm:text-xs"
                      >
                        Times
                      </Link>
                      {g.podeConfigurar && (
                        <Link
                          href={`/gestao/configuracoes?grupoId=${g.id}`}
                          className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-xl border border-[#e2e8f0] bg-white px-2 py-2 text-center text-[11px] font-semibold text-[#5a6270] transition hover:bg-[#f4f7fc] hover:text-[#1a1a2e] sm:px-3 sm:text-xs"
                        >
                          Configurações
                        </Link>
                      )}
                      {g.podeVerPendentes && (
                        <Link
                          href={`/gestao/pendentes?grupoId=${g.id}`}
                          className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-xl border border-[#e2e8f0] bg-white px-2 py-2 text-center text-[11px] font-semibold text-[#5a6270] transition hover:bg-[#f4f7fc] hover:text-[#1a1a2e] sm:px-3 sm:text-xs"
                        >
                          Pendentes
                        </Link>
                      )}
                      {g.codigoConvite && (
                        <button
                          type="button"
                          onClick={() =>
                            copiarConviteGrupo(g.id, g.codigoConvite!)
                          }
                          title={`Copiar link de convite (${g.codigoConvite})`}
                          className={`inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border px-2 py-2 text-center text-[11px] font-semibold transition sm:px-3 sm:text-xs ${
                            conviteCopiadoId === g.id
                              ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300"
                              : "border-[#e2e8f0] bg-white text-[#5a6270] hover:bg-[#f4f7fc] hover:text-[#1a1a2e] dark:border-[#1e3a6e] dark:bg-[#0b1e47] dark:text-[#c5d5e9] dark:hover:bg-[#132957] dark:hover:text-white"
                          }`}
                        >
                          {conviteCopiadoId === g.id ? (
                            <>
                              <Check
                                size={ICON_SIZE.sm}
                                strokeWidth={ICON_STROKE}
                                aria-hidden="true"
                              />
                              Copiado!
                            </>
                          ) : (
                            <>
                              <UserPlus
                                size={ICON_SIZE.sm}
                                strokeWidth={ICON_STROKE}
                                aria-hidden="true"
                              />
                              Convidar
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function SeusGruposInicioClient(props: Props) {
  return (
    <Suspense fallback={null}>
      <SeusGruposConteudo {...props} />
    </Suspense>
  );
}
