import type { PlanoGrupo } from "@/src/domain/mensagens-catalogo";
import type { GrupoConfigDados } from "@/src/schemas/grupos";

export interface PendenciaSetupGrupo {
  chave: "horario" | "local" | "pix";
  label: string;
  secao: "dados" | "financeiro";
}

export interface ResultadoSetupGrupo {
  completo: boolean;
  pendencias: PendenciaSetupGrupo[];
  sugestoesPlano: Array<{
    chave: "bot" | "mercadopago";
    label: string;
    secao: "bot" | "financeiro";
  }>;
}

/**
 * Verifica se o grupo já possui o mínimo obrigatório configurado pelo ADM
 * (dia e hora do jogo, local e pagamento/Pix válido) antes de liberar a 1ª lista.
 */
export function avaliarPendenciasSetupGrupo(
  config: GrupoConfigDados,
  plano?: PlanoGrupo,
): ResultadoSetupGrupo {
  const pendencias: PendenciaSetupGrupo[] = [];

  if (
    typeof config.dia_jogo !== "number" ||
    !config.hora_jogo ||
    !config.hora_jogo.trim()
  ) {
    pendencias.push({
      chave: "horario",
      label: "Definir dia e horário do jogo",
      secao: "dados",
    });
  }

  if (!config.local_nome || !config.local_nome.trim()) {
    pendencias.push({
      chave: "local",
      label: "Informar o local do jogo",
      secao: "dados",
    });
  }

  const formas = config.formas_pagamento_aceitas ?? ["pix"];
  const usaPixManual =
    formas.includes("pix") && !Boolean(config.mp_pix_ativo);
  if (usaPixManual && (!config.chave_pix || !config.chave_pix.trim())) {
    pendencias.push({
      chave: "pix",
      label: "Informar chave Pix (ou escolher outra forma de pagamento)",
      secao: "financeiro",
    });
  }

  const planoEfetivo = plano ?? config.plano ?? "pro";
  const sugestoesPlano: ResultadoSetupGrupo["sugestoesPlano"] = [];
  if (planoEfetivo === "pro") {
    if (!config.whatsapp_bot_ativo) {
      sugestoesPlano.push({
        chave: "bot",
        label: "Conectar Bot de WhatsApp (incluso no Plano Pro)",
        secao: "bot",
      });
    }
    if (!config.mp_pix_ativo && !config.mp_cartao_ativo) {
      sugestoesPlano.push({
        chave: "mercadopago",
        label: "Conectar Mercado Pago para baixa automática (opcional)",
        secao: "financeiro",
      });
    }
  }

  return {
    completo: pendencias.length === 0,
    pendencias,
    sugestoesPlano,
  };
}
