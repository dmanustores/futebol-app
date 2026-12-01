import { Suspense } from "react";
import { FinanceiroGestaoClient } from "@/src/components/FinanceiroGestaoClient";

export default function FinanceiroGestaoPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-zinc-500">Carregando...</p>}
    >
      <FinanceiroGestaoClient />
    </Suspense>
  );
}
