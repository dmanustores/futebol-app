import { Suspense } from "react";
import { AppLoader } from "@/src/components/AppLoader";
import { RankingClient } from "@/src/components/RankingClient";

export default function RankingPage() {
  return (
    <Suspense fallback={<AppLoader mensagem="Carregando ranking..." />}>
      <RankingClient />
    </Suspense>
  );
}
