import { Suspense } from "react";
import { AppLoader } from "@/src/components/AppLoader";
import { LogsGestaoClient } from "@/src/components/LogsGestaoClient";

export default function LogsGestaoPage() {
  return (
    <Suspense fallback={<AppLoader mensagem="Carregando logs..." />}>
      <LogsGestaoClient />
    </Suspense>
  );
}
