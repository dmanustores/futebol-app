import { Suspense } from "react";
import { AppLoader } from "@/src/components/AppLoader";
import { FinanceiroGestaoClient } from "@/src/components/FinanceiroGestaoClient";

export default function FinanceiroGestaoPage() {
  return (
    <Suspense fallback={<AppLoader mensagem="Carregando financeiro..." />}>
      <FinanceiroGestaoClient />
    </Suspense>
  );
}
