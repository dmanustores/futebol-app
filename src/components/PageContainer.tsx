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
  padrao:
    "mx-auto w-full max-w-5xl xl:max-w-6xl 2xl:max-w-[1440px] min-[1800px]:max-w-[1640px]",
  estreito: "mx-auto w-full max-w-3xl xl:max-w-4xl",
  largo:
    "mx-auto w-full max-w-6xl xl:max-w-7xl 2xl:max-w-[1560px] min-[1800px]:max-w-[1760px]",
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
