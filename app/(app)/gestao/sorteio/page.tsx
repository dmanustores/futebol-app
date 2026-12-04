import { Suspense } from "react";
import { AppLoader } from "@/src/components/AppLoader";
import { SorteioGestaoClient } from "@/src/components/SorteioGestaoClient";

export default function SorteioGestaoPage() {
  return (
    <Suspense fallback={<AppLoader mensagem="Carregando sorteio..." />}>
      <SorteioGestaoClient />
    </Suspense>
  );
}
