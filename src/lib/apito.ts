"use client";

let audioCtxSingleton: AudioContext | null = null;

function obterAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtxSingleton || audioCtxSingleton.state === "closed") {
    audioCtxSingleton = new Ctx();
  }
  return audioCtxSingleton;
}

/**
 * Desbloqueia o áudio no iOS Safari / Android Chrome durante um clique do usuário
 * (ex.: ao clicar em "Iniciar partida", "Retomar" ou no botão de som).
 */
export function desbloquearAudio(): void {
  try {
    const ctx = obterAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // Ignora caso o navegador bloqueie áudio
  }
}

/**
 * Sintetiza um sinal agudo e extenso de fim de partida (estilo apito longo de encerramento),
 * com boa projeção em alto-falantes de celular (iOS e Android).
 */
function agendarSinalAgudo(
  ctx: AudioContext,
  inicioSec: number,
  duracaoSec: number,
  volume = 0.5,
): void {
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const osc3 = ctx.createOscillator();
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  const gain = ctx.createGain();

  // Timbre agudo limpo e penetrante com leve trinado de apito longo
  osc1.type = "sine";
  osc2.type = "triangle";
  osc3.type = "sine";
  osc1.frequency.setValueAtTime(2480, inicioSec);
  osc2.frequency.setValueAtTime(2620, inicioSec);
  osc3.frequency.setValueAtTime(1240, inicioSec);

  // Vibrato suave para soar natural e contínuo sem parecer falta curta
  lfo.type = "sine";
  lfo.frequency.setValueAtTime(26, inicioSec);
  lfoGain.gain.setValueAtTime(55, inicioSec);

  lfo.connect(lfoGain);
  lfoGain.connect(osc1.frequency);
  lfoGain.connect(osc2.frequency);

  gain.gain.setValueAtTime(0.0001, inicioSec);
  gain.gain.linearRampToValueAtTime(volume, inicioSec + 0.04);
  gain.gain.setValueAtTime(volume, inicioSec + Math.max(0.05, duracaoSec - 0.12));
  gain.gain.exponentialRampToValueAtTime(0.0001, inicioSec + duracaoSec);

  osc1.connect(gain);
  osc2.connect(gain);
  osc3.connect(gain);
  gain.connect(ctx.destination);

  osc1.start(inicioSec);
  osc2.start(inicioSec);
  osc3.start(inicioSec);
  lfo.start(inicioSec);

  const fim = inicioSec + duracaoSec + 0.03;
  osc1.stop(fim);
  osc2.stop(fim);
  osc3.stop(fim);
  lfo.stop(fim);
}

/**
 * Toca o sinal agudo e extenso de fim de partida (~1.9s contínuo) + vibração no Android.
 */
export function tocarApitoFinal(): void {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate?.([1400]);
    }

    const ctx = obterAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }

    const agora = ctx.currentTime + 0.02;
    agendarSinalAgudo(ctx, agora, 1.9, 0.52);
  } catch {
    // Ignora caso o dispositivo não permita reprodução
  }
}

/** Toca um pulso agudo curto para testar o volume no celular. */
export function tocarApitoCurto(): void {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate?.(150);
    }

    const ctx = obterAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }

    const agora = ctx.currentTime + 0.02;
    agendarSinalAgudo(ctx, agora, 0.45, 0.42);
  } catch {
    // Ignora
  }
}
