import type { ReactNode } from "react";

interface PageContainerProps {
  children: ReactNode;
  /**
   * - padrao: conteúdo principal (1024px -> 1152px em >=1440px)
   * - estreito: formulários isolados ou leitura focada (672px)
   * - largo: painéis de gestão/tabelas (1152px -> 1280px em >=1440px)
   */
  variante?: "padrao" | "estreito" | "largo";
  className?: string;
}

const VARIANTES: Record<NonNullable<PageContainerProps["variante"]>, string> = {
  padrao: "mx-auto w-full max-w-5xl min-[1440px]:max-w-6xl",
  estreito: "mx-auto w-full max-w-2xl",
  largo: "mx-auto w-full max-w-6xl min-[1440px]:max-w-7xl",
};

/**
 * Wrapper único de largura máxima para evitar saltos entre rotas
 * e aproveitar melhor telas Desktop e Ultrawide (>=1440px).
 */
export function PageContainer({
  children,
  variante = "padrao",
  className = "",
}: PageContainerProps) {
  return (
    <div className={`${VARIANTES[variante]} ${className}`.trim()}>
      {children}
    </div>
  );
}
