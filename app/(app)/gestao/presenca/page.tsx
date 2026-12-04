import { Suspense } from "react";
import { AppLoader } from "@/src/components/AppLoader";
import { PresencaGestaoClient } from "@/src/components/PresencaGestaoClient";

export default function PresencaGestaoPage() {
  return (
    <Suspense fallback={<AppLoader mensagem="Carregando presença..." />}>
      <PresencaGestaoClient />
    </Suspense>
  );
}
