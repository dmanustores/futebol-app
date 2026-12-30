"use client";

import Link from "next/link";
import { AlertTriangle, Lock } from "lucide-react";
import { useGrupos } from "@/src/components/GruposProvider";

export function PlanoAvisoBanner({ grupoId }: { grupoId: string }) {
  const { grupos } = useGrupos();
  const grupo = grupos.find((g) => g.id === grupoId);
  const sit = grupo?.situacaoPlano;

  if (!sit || (!sit.emCarencia && !sit.listaBloqueada)) {
    return null;
  }

  const ehAdm = Boolean(grupo?.papel_adm || grupo?.is_superadmin);

  if (sit.listaBloqueada) {
    return (
      <div className="flex flex-col gap-2 rounded-2xl border border-red-300 bg-red-50 p-4 text-xs text-red-900 sm:flex-row sm:items-center sm:justify-between dark:border-red-800/60 dark:bg-red-950/50 dark:text-red-200">
        <div className="flex items-start gap-2.5">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-extrabold">Lista bloqueada por assinatura vencida</p>
            <p className="mt-0.5 opacity-90">
              {ehAdm
                ? "O período de tolerância de 3 dias encerrou. Regularize a assinatura para liberar novas listas e inscrições."
                : "A assinatura do grupo venceu. Avise o administrador para liberar a lista semanal."}
            </p>
          </div>
        </div>
        {ehAdm && (
          <Link
            href={`/gestao/plano?grupoId=${encodeURIComponent(grupoId)}`}
            className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-700"
          >
            Regularizar plano
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-200">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-extrabold">
            Assinatura vencida · Carência ({sit.diasCarenciaRestantes ?? 1} dia(s) restante(s))
          </p>
          <p className="mt-0.5 opacity-90">
            {ehAdm
              ? "Renove dentro do prazo de tolerância para evitar o bloqueio da abertura e das inscrições."
              : "A assinatura do grupo está em prazo de tolerância. Avise o administrador."}
          </p>
        </div>
      </div>
      {ehAdm && (
        <Link
          href={`/gestao/plano?grupoId=${encodeURIComponent(grupoId)}`}
          className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-700"
        >
          Ver assinatura
        </Link>
      )}
    </div>
  );
}
