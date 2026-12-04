import { Suspense } from "react";
import { AppLoader } from "@/src/components/AppLoader";
import { MembrosGestaoClient } from "@/src/components/MembrosGestaoClient";

export default function MembrosGestaoPage() {
  return (
    <Suspense fallback={<AppLoader mensagem="Carregando membros..." />}>
      <MembrosGestaoClient />
    </Suspense>
  );
}
