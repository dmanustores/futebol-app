import type { TipoFeedback } from "@/src/schemas/feedback";

export interface PrintFeedbackArquivo {
  nome: string;
  blob: Blob;
  contentType: "image/jpeg" | "image/png";
  tamanhoBytes: number;
}

export interface FeedbackInicialPayload {
  tipo?: TipoFeedback;
  mensagem?: string;
  printArquivo?: PrintFeedbackArquivo | null;
}

export const NOME_EVENTO_ABRIR_FEEDBACK = "peneira:abrir-feedback";

export function dispararAberturaFeedback(
  payload: FeedbackInicialPayload,
): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<FeedbackInicialPayload>(NOME_EVENTO_ABRIR_FEEDBACK, {
      detail: payload,
    }),
  );
}
