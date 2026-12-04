import { Suspense } from "react";
import { AppLoader } from "@/src/components/AppLoader";
import { ConfiguracoesGrupoClient } from "@/src/components/ConfiguracoesGrupoClient";

export default function ConfiguracoesGrupoPage() {
  return (
    <Suspense fallback={<AppLoader mensagem="Carregando configurações..." />}>
      <ConfiguracoesGrupoClient />
    </Suspense>
  );
}
