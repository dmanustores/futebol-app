"use client";

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";
import type {
  PermissoesPlanoGrupo,
  SituacaoPlanoGrupo,
} from "@/src/domain/planos";
import type { GrupoConfigDados } from "@/src/schemas/grupos";

export interface GrupoContextoItem {
  id: string;
  nome: string;
  fuso?: string;
  criado_em?: string;
  config?: GrupoConfigDados;
  codigo_convite?: string;
  papel_adm?: boolean;
  papel_fiscal?: boolean;
  is_superadmin?: boolean;
  apelido?: string;
  posicao?: "linha" | "goleiro";
  situacaoPlano?: SituacaoPlanoGrupo;
  permissoesPlano?: PermissoesPlanoGrupo;
}

interface GruposContextValue {
  grupos: GrupoContextoItem[];
  inicializado: boolean;
  recarregarGrupos: () => Promise<GrupoContextoItem[]>;
}

const GruposContext = createContext<GruposContextValue>({
  grupos: [],
  inicializado: false,
  recarregarGrupos: async () => [],
});

export function GruposProvider({
  gruposIniciais,
  children,
}: {
  gruposIniciais: GrupoContextoItem[];
  children: ReactNode;
}) {
  const [gruposAtualizados, setGruposAtualizados] = useState<
    GrupoContextoItem[] | null
  >(null);
  const grupos = gruposAtualizados ?? gruposIniciais;

  const recarregarGrupos = useCallback(async () => {
    try {
      const res = await fetch("/api/grupos", { cache: "no-store" });
      if (!res.ok) return grupos;
      const data = await res.json();
      const lista = Array.isArray(data.grupos)
        ? (data.grupos as GrupoContextoItem[])
        : [];
      setGruposAtualizados(lista);
      return lista;
    } catch {
      return grupos;
    }
  }, [grupos]);

  return (
    <GruposContext.Provider
      value={{
        grupos,
        inicializado: true,
        recarregarGrupos,
      }}
    >
      {children}
    </GruposContext.Provider>
  );
}

export function useGrupos() {
  return useContext(GruposContext);
}

export function resolverGrupoId(
  grupos: Array<{ id: string }>,
  ...candidatos: Array<string | null | undefined>
): string {
  for (const id of candidatos) {
    if (id && grupos.some((g) => g.id === id)) return id;
  }
  return grupos[0]?.id ?? "";
}
