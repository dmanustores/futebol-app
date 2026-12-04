import { Suspense } from "react";
import { AppLoader } from "@/src/components/AppLoader";
import { MinhaInscricaoClient } from "@/src/components/MinhaInscricaoClient";

export default function MinhaInscricaoPage() {
  return (
    <Suspense fallback={<AppLoader mensagem="Carregando inscrição..." />}>
      <MinhaInscricaoClient />
    </Suspense>
  );
}
