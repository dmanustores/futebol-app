"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Bell, CheckCircle2, Mic, X } from "lucide-react";
import { NativeSwitch } from "@/src/components/NativeSwitch";
import { Toast } from "@/src/components/Toast";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import { useDialogA11y } from "@/src/components/useDialogA11y";
import { usePendentesNotificacao } from "@/src/components/PendentesNotificacaoProvider";

const MAX_AVISOS_PUSH = 3;
const STORAGE_CONTADOR_PUSH_KEY = "futebol_app_push_avisos_count_v1";
const STORAGE_SESSAO_PUSH_KEY = "futebol_app_push_aviso_sessao_v1";
const STORAGE_MICROFONE_KEY = "futebol_app_microfone_status_v1";
const STORAGE_PUSH_CARD_DISMISS_DAY_KEY = "futebol_app_push_card_dismiss_day_v1";
const EVENTO_PUSH_CARD_HOJE = "futebol_app_push_card_day_change";

function obterDataLocalHoje(): string {
  const agora = new Date();
  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, "0");
  const dia = String(agora.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

function assinarPushCardHoje(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENTO_PUSH_CARD_HOJE, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENTO_PUSH_CARD_HOJE, onChange);
  };
}

function lerPushCardDispensadoHoje(): boolean {
  if (typeof window === "undefined") return true;
  const hoje = obterDataLocalHoje();
  try {
    if (window.localStorage.getItem(STORAGE_PUSH_CARD_DISMISS_DAY_KEY) === hoje) {
      return true;
    }
  } catch {
    // ignora falha de localStorage
  }
  try {
    if (window.sessionStorage.getItem(STORAGE_PUSH_CARD_DISMISS_DAY_KEY) === hoje) {
      return true;
    }
  } catch {
    // ignora falha de sessionStorage
  }
  return false;
}

function dispensarPushCardHoje() {
  if (typeof window === "undefined") return;
  const hoje = obterDataLocalHoje();
  try {
    window.localStorage.setItem(STORAGE_PUSH_CARD_DISMISS_DAY_KEY, hoje);
  } catch {
    // Ignora falha de storage em navegação privada restrita
  }
  try {
    window.sessionStorage.setItem(STORAGE_PUSH_CARD_DISMISS_DAY_KEY, hoje);
  } catch {
    // Ignora falha de sessionStorage
  }
  window.dispatchEvent(new Event(EVENTO_PUSH_CARD_HOJE));
}

type StatusMicrofone = "desconhecido" | "pendente" | "concedido" | "negado" | "indisponivel";

function lerStatusMicrofoneSalvo(): StatusMicrofone | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_MICROFONE_KEY);
    if (raw === "concedido" || raw === "negado" || raw === "pendente") {
      return raw;
    }
    return null;
  } catch {
    return null;
  }
}

function salvarStatusMicrofone(status: StatusMicrofone) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_MICROFONE_KEY, status);
  } catch {
    // Ignora falha de storage em navegação privada restrita
  }
}

async function consultarStatusMicrofone(): Promise<StatusMicrofone> {
  if (typeof window === "undefined") return "indisponivel";
  const temMediaDevices = Boolean(navigator.mediaDevices?.getUserMedia);
  if (!temMediaDevices) return "indisponivel";

  try {
    if (navigator.permissions?.query) {
      const res = await navigator.permissions.query({
        name: "microphone" as PermissionName,
      });
      if (res.state === "granted") {
        salvarStatusMicrofone("concedido");
        return "concedido";
      }
      if (res.state === "denied") {
        salvarStatusMicrofone("negado");
        return "negado";
      }
      if (res.state === "prompt") {
        return lerStatusMicrofoneSalvo() === "concedido" ? "concedido" : "pendente";
      }
    }
  } catch {
    // Safari/iOS pode não suportar permissions.query({ name: "microphone" })
  }

  return lerStatusMicrofoneSalvo() ?? "pendente";
}

function lerContadorAvisosPush(): number {
  if (typeof window === "undefined") return MAX_AVISOS_PUSH;
  try {
    const raw = window.localStorage.getItem(STORAGE_CONTADOR_PUSH_KEY);
    const num = Number(raw);
    return Number.isFinite(num) && num >= 0 ? Math.floor(num) : 0;
  } catch {
    return MAX_AVISOS_PUSH;
  }
}

function salvarContadorAvisosPush(valor: number) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_CONTADOR_PUSH_KEY, String(valor));
  } catch {
    // Ignora falha de storage em navegação privada restrita
  }
}

function jaAvisouPushNestaSessao(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.sessionStorage.getItem(STORAGE_SESSAO_PUSH_KEY) === "1";
  } catch {
    return true;
  }
}

function marcarAvisoPushNestaSessao() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(STORAGE_SESSAO_PUSH_KEY, "1");
  } catch {
    // Ignora
  }
}

type TipoDispositivo = "mobile" | "desktop";
type SistemaOperacional = "ios" | "android" | "windows" | "macos" | "linux" | "outro";
type Navegador =
  | "brave"
  | "edge"
  | "chrome"
  | "safari"
  | "firefox"
  | "samsung"
  | "opera"
  | "outro";

type MotivoAjuda =
  | "ios_nao_instalado"
  | "permissao_negada"
  | "push_indisponivel"
  | "sem_suporte"
  | "manual";

interface AmbienteDetectado {
  dispositivo: TipoDispositivo;
  so: SistemaOperacional;
  navegador: Navegador;
  standalone: boolean;
}

interface GuiaPassos {
  titulo: string;
  resumo: string;
  passos: string[];
  dica?: string;
}

function base64UrlParaUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + pad).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const arr = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i++) {
    arr[i] = raw.charCodeAt(i);
  }
  return arr;
}

async function detectarAmbiente(): Promise<AmbienteDetectado> {
  const ua = window.navigator.userAgent || "";
  const platform = window.navigator.platform || "";

  const isIpad =
    /iPad/.test(ua) || (platform === "MacIntel" && window.navigator.maxTouchPoints > 1);
  const isIos = /iPhone|iPod/.test(ua) || isIpad;
  const isAndroid = /Android/i.test(ua);
  const isWindows = /Windows/i.test(ua);
  const isMac = !isIos && /Macintosh|Mac OS X/i.test(ua);
  const isLinux = !isAndroid && /Linux/i.test(ua);

  const so: SistemaOperacional = isIos
    ? "ios"
    : isAndroid
      ? "android"
      : isWindows
        ? "windows"
        : isMac
          ? "macos"
          : isLinux
            ? "linux"
            : "outro";

  const dispositivo: TipoDispositivo =
    isIos || isAndroid || /Mobile|Tablet/i.test(ua) ? "mobile" : "desktop";

  let isBrave = false;
  try {
    const navBrave = (
      window.navigator as Navigator & { brave?: { isBrave?: () => Promise<boolean> } }
    ).brave;
    if (navBrave?.isBrave) {
      isBrave = await navBrave.isBrave();
    }
  } catch {
    isBrave = false;
  }

  let navegador: Navegador = "outro";
  if (isBrave) {
    navegador = "brave";
  } else if (/SamsungBrowser/i.test(ua)) {
    navegador = "samsung";
  } else if (/Edg|EdgA|EdgiOS/i.test(ua)) {
    navegador = "edge";
  } else if (/OPR|Opera/i.test(ua)) {
    navegador = "opera";
  } else if (/Firefox|FxiOS/i.test(ua)) {
    navegador = "firefox";
  } else if (/Chrome|CriOS/i.test(ua)) {
    navegador = "chrome";
  } else if (/Safari/i.test(ua)) {
    navegador = "safari";
  }

  const standalone =
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    window.matchMedia?.("(display-mode: minimal-ui)")?.matches ||
    window.matchMedia?.("(display-mode: window-controls-overlay)")?.matches ||
    window.matchMedia?.("(display-mode: fullscreen)")?.matches ||
    window.matchMedia?.("(display-mode: tabbed)")?.matches ||
    Boolean((window.navigator as { standalone?: boolean }).standalone) ||
    document.referrer.startsWith("android-app://");

  return { dispositivo, so, navegador, standalone };
}

function nomeSO(so: SistemaOperacional): string {
  switch (so) {
    case "ios":
      return "iPhone / iPad (iOS)";
    case "android":
      return "Android";
    case "windows":
      return "Windows";
    case "macos":
      return "macOS";
    case "linux":
      return "Linux";
    default:
      return "seu sistema";
  }
}

function nomeNavegador(nav: Navegador): string {
  switch (nav) {
    case "brave":
      return "Brave";
    case "edge":
      return "Microsoft Edge";
    case "chrome":
      return "Google Chrome";
    case "safari":
      return "Safari";
    case "firefox":
      return "Firefox";
    case "samsung":
      return "Samsung Internet";
    case "opera":
      return "Opera";
    default:
      return "seu navegador";
  }
}

function montarGuiaPersonalizado(
  ambiente: AmbienteDetectado,
  motivo: MotivoAjuda,
): GuiaPassos {
  const { dispositivo, so, navegador } = ambiente;
  const rotuloDispositivo = dispositivo === "mobile" ? "Celular" : "Computador";
  const contexto = `${rotuloDispositivo} · ${nomeSO(so)} · ${nomeNavegador(navegador)}`;

  // 1. iOS aberto no navegador (não instalado na Tela de Início)
  if (motivo === "ios_nao_instalado" || (so === "ios" && !ambiente.standalone)) {
    if (navegador !== "safari") {
      return {
        titulo: `Como ativar no ${contexto}`,
        resumo:
          "No iPhone/iPad (iOS 16.4+), notificações push só funcionam quando o app está instalado na Tela de Início pelo Safari.",
        passos: [
          "Copie o endereço deste site e abra-o no navegador Safari.",
          "No Safari, toque no botão Compartilhar (quadrado com seta para cima).",
          'Role a lista e toque em "Adicionar à Tela de Início", depois em "Adicionar".',
          "Feche o Safari, abra o app pelo ícone criado na Tela de Início e toque em Ativar avisos.",
        ],
      };
    }
    return {
      titulo: `Como ativar no ${contexto}`,
      resumo:
        "No iPhone/iPad (iOS 16.4+), primeiro adicione o app à Tela de Início para liberar as notificações.",
      passos: [
        "Toque no botão Compartilhar na barra inferior do Safari (ícone de quadrado com seta para cima).",
        'Role as opções e toque em "Adicionar à Tela de Início".',
        'Confirme tocando em "Adicionar" no canto superior direito.',
        'Abra o app pelo novo ícone na Tela de Início e clique em "Ativar avisos".',
      ],
    };
  }

  // 2. Serviço de push indisponível (ex.: Brave sem Google Push, aba anônima, VPN/firewall)
  if (motivo === "push_indisponivel") {
    if (navegador === "brave") {
      if (dispositivo === "mobile") {
        return {
          titulo: `Serviço de push bloqueado no ${contexto}`,
          resumo:
            "O Brave desativa o serviço de notificações push do Google por padrão.",
          passos: [
            "Abra o menu (⋯) do Brave e entre em Configurações.",
            "Verifique se não está em uma aba privada e se as notificações do Brave estão permitidas no Android.",
            "Se o erro continuar, abra o app no Google Chrome ou Samsung Internet para ativar os avisos.",
          ],
        };
      }
      return {
        titulo: `Serviço de push bloqueado no ${contexto}`,
        resumo:
          "O Brave bloqueia o Google Push Messaging por padrão — por isso aparece “push service not available”.",
        passos: [
          "Digite brave://settings/privacy na barra de endereço do Brave e pressione Enter.",
          'Ative a opção "Usar serviços do Google para mensagens push" (Use Google services for push messaging).',
          "Reinicie o navegador Brave.",
          'Volte para esta página e clique novamente em "Ativar avisos".',
        ],
        dica: "Verifique também se você não está em uma Janela Privada (anônima).",
      };
    }

    if (dispositivo === "mobile" && so === "android") {
      return {
        titulo: `Serviço de push indisponível no ${contexto}`,
        resumo:
          "O navegador não conseguiu se conectar ao serviço de notificações do Android.",
        passos: [
          "Certifique-se de estar em uma aba normal (fora do modo anônimo/privado).",
          "Verifique se o Google Play Services está ativo e atualizado no celular.",
          "Se usar VPN, bloqueador de anúncios ou DNS restritivo, desative temporariamente e tente novamente.",
          "Caso esteja dentro de um app (como WhatsApp ou Instagram), toque nos 3 pontinhos e escolha “Abrir no Chrome”.",
        ],
      };
    }

    return {
      titulo: `Serviço de push indisponível no ${contexto}`,
      resumo:
        "O navegador não conseguiu registrar este dispositivo no serviço de notificações push.",
      passos: [
        "Abra o site em uma janela normal (o modo anônimo/privado bloqueia notificações push).",
        "Se estiver usando um navegador interno de aplicativo/editor, abra o endereço no Chrome, Edge ou Firefox.",
        "Verifique se VPN, firewall corporativo ou bloqueador de rede não está bloqueando fcm.googleapis.com.",
        "Recarregue a página e clique em “Ativar avisos” novamente.",
      ],
      dica:
        so === "windows"
          ? "No Windows, confira também se o Assistente de Foco / Não Perturbe não está silenciando os avisos do navegador."
          : so === "macos"
            ? "No macOS, confira em Ajustes do Sistema → Notificações se o navegador tem permissão para exibir alertas."
            : undefined,
    };
  }

  // 3. Permissão negada pelo usuário ou bloqueada no navegador/SO
  if (motivo === "permissao_negada") {
    if (so === "ios") {
      return {
        titulo: `Notificações bloqueadas no ${contexto}`,
        resumo: "A permissão de notificações está negada para o app no iPhone/iPad.",
        passos: [
          "Abra o app Ajustes do iPhone/iPad.",
          "Toque em Notificações e procure por Peneira FC.",
          'Ative "Permitir Notificações" e escolha o estilo de alerta desejado.',
          "Volte ao app e toque em “Ativar avisos”.",
        ],
      };
    }

    if (dispositivo === "mobile" && so === "android") {
      return {
        titulo: `Notificações bloqueadas no ${contexto}`,
        resumo: "A permissão de notificações foi bloqueada neste navegador.",
        passos: [
          "Toque no ícone de cadeado ou ajustes ao lado do endereço do site na barra superior.",
          'Entre em "Permissões" → "Notificações" e mude para "Permitir".',
          `Confira também em Configurações do Android → Apps → ${nomeNavegador(navegador)} → Notificações se está ativado.`,
          'Recarregue a página e toque em "Ativar avisos".',
        ],
      };
    }

    if (navegador === "firefox") {
      return {
        titulo: `Notificações bloqueadas no ${contexto}`,
        resumo: "O Firefox está bloqueando notificações para este site.",
        passos: [
          "Clique no ícone de cadeado ou permissões ao lado do endereço do site.",
          'Ao lado de "Enviar notificações", clique no "X" para remover o bloqueio.',
          'Recarregue a página, clique em "Ativar avisos" e escolha "Permitir".',
        ],
      };
    }

    if (navegador === "safari") {
      return {
        titulo: `Notificações bloqueadas no ${contexto}`,
        resumo: "O Safari está bloqueando notificações para este site.",
        passos: [
          "No menu superior do Mac, clique em Safari → Ajustes (ou Preferências).",
          'Acesse a aba "Sites" e clique em "Notificações" no menu lateral.',
          'Encontre este site na lista e altere para "Permitir".',
          'Recarregue a página e clique em "Ativar avisos".',
        ],
      };
    }

    return {
      titulo: `Notificações bloqueadas no ${contexto}`,
      resumo: `A permissão de notificações está bloqueada no ${nomeNavegador(navegador)}.`,
      passos: [
        "Clique no ícone de cadeado ou controles ao lado do endereço do site na barra superior.",
        'Localize "Notificações" e mude de "Bloquear" para "Permitir".',
        'Recarregue a página e clique em "Ativar avisos".',
      ],
      dica:
        so === "windows"
          ? `Se não aparecer o alerta, confira também em Configurações do Windows → Sistema → Notificações se o ${nomeNavegador(navegador)} está liberado.`
          : so === "macos"
            ? `Confira também em Ajustes do Sistema → Notificações se o ${nomeNavegador(navegador)} está autorizado.`
            : undefined,
    };
  }

  // 4. Navegador sem suporte a Web Push
  if (motivo === "sem_suporte") {
    return {
      titulo: `Navegador sem suporte (${contexto})`,
      resumo:
        "Este navegador ou modo de abertura não oferece suporte a notificações push.",
      passos:
        dispositivo === "mobile"
          ? [
              "Se você abriu o link por dentro do WhatsApp, Instagram ou outro app, toque no menu e escolha “Abrir no navegador”.",
              so === "ios"
                ? "No iPhone/iPad (iOS 16.4+), abra no Safari e adicione o app à Tela de Início."
                : "No Android, abra o site no Google Chrome, Microsoft Edge ou Samsung Internet atualizado.",
            ]
          : [
              "Abra o site em uma janela normal do Google Chrome, Microsoft Edge, Firefox ou Safari atualizado.",
              "Evite janelas anônimas/privadas ou navegadores embutidos.",
            ],
    };
  }

  // 5. Guia manual ("Como ativar neste dispositivo")
  return {
    titulo: `Como ativar no ${contexto}`,
    resumo:
      "Siga os passos abaixo para receber os avisos da partida neste dispositivo:",
    passos:
      dispositivo === "mobile"
        ? [
            'Toque no botão "Ativar avisos" acima.',
            'Quando o navegador perguntar, toque em "Permitir".',
            so === "android"
              ? "Dica: você também pode instalar o app na tela inicial pelo menu do navegador para uma experiência melhor."
              : "Mantenha o app instalado na Tela de Início para receber os alertas.",
          ]
        : [
            'Clique no botão "Ativar avisos" acima.',
            'Na janela que aparecer no topo do navegador, clique em "Permitir".',
            navegador === "brave"
              ? 'No Brave, confirme que "Usar serviços do Google para mensagens push" está ativado em brave://settings/privacy.'
              : so === "windows"
                ? "No Windows, verifique se as notificações do navegador estão ligadas em Configurações → Sistema → Notificações."
                : so === "macos"
                  ? "No macOS, verifique se as notificações do navegador estão ligadas em Ajustes do Sistema → Notificações."
                  : "Mantenha as notificações do navegador permitidas no sistema.",
          ],
  };
}

function classificarErroPush(err: unknown): {
  motivo: MotivoAjuda;
  mensagemCurta: string;
} {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  const lower = msg.toLowerCase();

  if (
    lower.includes("push service not available") ||
    lower.includes("push service error") ||
    lower.includes("registration failed") ||
    (err instanceof Error && err.name === "AbortError")
  ) {
    return {
      motivo: "push_indisponivel",
      mensagemCurta:
        "Serviço de push indisponível neste navegador. Veja o passo a passo abaixo.",
    };
  }

  if (
    lower.includes("permission") ||
    lower.includes("denied") ||
    (err instanceof Error && err.name === "NotAllowedError")
  ) {
    return {
      motivo: "permissao_negada",
      mensagemCurta:
        "Permissão de notificação bloqueada. Veja como liberar abaixo.",
    };
  }

  return {
    motivo: "manual",
    mensagemCurta: msg || "Não foi possível ativar as notificações.",
  };
}

export function NotificacoesPushCard() {
  const { modalAberto: modalPendentesAberto } = usePendentesNotificacao();
  const cardDispensadoHoje = useSyncExternalStore(
    assinarPushCardHoje,
    lerPushCardDispensadoHoje,
    () => true,
  );
  const [fechadoLocal, setFechadoLocal] = useState(false);

  const handleFecharCardHoje = useCallback(() => {
    setFechadoLocal(true);
    dispensarPushCardHoje();
  }, []);
  const [ambiente, setAmbiente] = useState<AmbienteDetectado | null>(null);
  const [suportaPush, setSuportaPush] = useState(false);
  const [configurado, setConfigurado] = useState(false);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [inscrito, setInscrito] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [processando, setProcessando] = useState(false);
  const [motivoAjuda, setMotivoAjuda] = useState<MotivoAjuda | null>(null);
  const [modalLembreteAberto, setModalLembreteAberto] = useState(false);
  const modalLembreteRef = useRef<HTMLDivElement>(null);
  const [numeroAvisoAtual, setNumeroAvisoAtual] = useState(0);
  const [statusMicrofone, setStatusMicrofone] =
    useState<StatusMicrofone>("desconhecido");
  const [processandoMic, setProcessandoMic] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTipo, setToastTipo] = useState<"sucesso" | "erro">("sucesso");
  const fecharToast = useCallback(() => setToastMsg(null), []);

  useDialogA11y({
    aberto: modalLembreteAberto && !inscrito && !modalPendentesAberto,
    onFechar: () => setModalLembreteAberto(false),
    containerRef: modalLembreteRef,
  });

  useEffect(() => {
    let ativo = true;
    const suportado =
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window;

    async function carregarEstadoPush() {
      const [amb, subLocal, micStatus] = await Promise.all([
        detectarAmbiente(),
        suportado
          ? (async () => {
              try {
                const reg =
                  (await navigator.serviceWorker.getRegistration("/sw.js")) ??
                  (await navigator.serviceWorker.getRegistration());
                return (await reg?.pushManager.getSubscription()) ?? null;
              } catch {
                return null;
              }
            })()
          : Promise.resolve(null),
        consultarStatusMicrofone(),
      ]);

      if (ativo) {
        setStatusMicrofone(micStatus);
      }

      const permissaoConcedida =
        typeof Notification !== "undefined" &&
        Notification.permission === "granted";
      const temInscricaoLocal = Boolean(suportado && subLocal && permissaoConcedida);

      const urlConsulta = temInscricaoLocal && subLocal
        ? `/api/push/inscrever?endpoint=${encodeURIComponent(subLocal.endpoint)}`
        : "/api/push/inscrever";

      const data = await fetch(urlConsulta)
        .then((r) => r.json())
        .catch(() => ({}));

      if (!ativo) return;
      const estaConfigurado = Boolean(data.configurado);
      let estaInscrito = temInscricaoLocal && Boolean(data.inscrito);

      if (temInscricaoLocal && estaConfigurado && !estaInscrito && subLocal) {
        const subJson = subLocal.toJSON();
        if (subJson.endpoint && subJson.keys?.p256dh && subJson.keys?.auth) {
          const resSync = await fetch("/api/push/inscrever", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              endpoint: subJson.endpoint,
              keys: subJson.keys,
            }),
          }).catch(() => null);
          if (resSync?.ok) {
            estaInscrito = true;
          }
        }
      }

      if (!ativo) return;
      const iosNaoInstalado = amb.so === "ios" && !amb.standalone;

      setAmbiente(amb);
      setSuportaPush(suportado);
      setConfigurado(estaConfigurado);
      setPublicKey(data.publicKey ?? null);
      setInscrito(estaInscrito);

      if (iosNaoInstalado) {
        setMotivoAjuda("ios_nao_instalado");
      } else if (!suportado) {
        setMotivoAjuda("sem_suporte");
      } else if (
        typeof Notification !== "undefined" &&
        Notification.permission === "denied"
      ) {
        setMotivoAjuda("permissao_negada");
      }

      // Exibe alerta/lembrete no máximo 3 vezes (1 por sessão) enquanto não ativar o push;
      // após a 3ª vez, para de abrir o alerta e mantém somente o banner fixo.
      if (estaConfigurado && !estaInscrito && (suportado || iosNaoInstalado)) {
        const contagem = lerContadorAvisosPush();
        if (contagem < MAX_AVISOS_PUSH && !jaAvisouPushNestaSessao()) {
          const proximo = contagem + 1;
          salvarContadorAvisosPush(proximo);
          marcarAvisoPushNestaSessao();
          setNumeroAvisoAtual(proximo);
          setModalLembreteAberto(true);
        }
      }
    }

    carregarEstadoPush().finally(() => {
      if (ativo) setCarregando(false);
    });

    return () => {
      ativo = false;
    };
  }, []);

  const solicitarPermissaoMicrofone = useCallback(
    async (silencioso = false): Promise<boolean> => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatusMicrofone("indisponivel");
        if (!silencioso) {
          setToastTipo("erro");
          setToastMsg("Este navegador não permite liberar o microfone por aqui.");
        }
        return false;
      }

      setProcessandoMic(true);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
        setStatusMicrofone("concedido");
        salvarStatusMicrofone("concedido");
        if (!silencioso) {
          setToastTipo("sucesso");
          setToastMsg("Microfone liberado para narrar gols!");
        }
        return true;
      } catch (err) {
        const nomeErro = err instanceof Error ? err.name : "";
        const negado =
          nomeErro === "NotAllowedError" ||
          nomeErro === "PermissionDeniedError";
        const novoStatus: StatusMicrofone = negado ? "negado" : "pendente";
        setStatusMicrofone(novoStatus);
        salvarStatusMicrofone(novoStatus);
        if (!silencioso) {
          setToastTipo("erro");
          setToastMsg(
            negado
              ? "Permissão do microfone negada. Libere nos ajustes do navegador."
              : "Não foi possível liberar o microfone agora.",
          );
        }
        return false;
      } finally {
        setProcessandoMic(false);
      }
    },
    [],
  );

  async function ativarPush() {
    if (!publicKey) return;
    setProcessando(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setMotivoAjuda("permissao_negada");
        setToastTipo("erro");
        setToastMsg(
          "Permissão de notificação negada. Siga o passo a passo abaixo para liberar.",
        );
        return;
      }

      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: base64UrlParaUint8Array(publicKey),
      });

      const subJson = sub.toJSON();
      const res = await fetch("/api/push/inscrever", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: subJson.endpoint,
          keys: subJson.keys,
        }),
      });
      if (!res.ok) {
        throw new Error("Não foi possível salvar a inscrição push.");
      }

      setInscrito(true);
      setMotivoAjuda(null);

      // Tenta aproveitar o mesmo fluxo para liberar o microfone (narração de gol)
      if (
        statusMicrofone !== "concedido" &&
        statusMicrofone !== "indisponivel"
      ) {
        await solicitarPermissaoMicrofone(true);
      }

      setModalLembreteAberto(false);
      setToastTipo("sucesso");
      setToastMsg("Notificações ativadas!");
    } catch (err) {
      const { motivo, mensagemCurta } = classificarErroPush(err);
      setMotivoAjuda(motivo);
      setToastTipo("erro");
      setToastMsg(mensagemCurta);
    } finally {
      setProcessando(false);
    }
  }

  async function desativarPush() {
    setProcessando(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push/inscrever", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setInscrito(false);
      setToastTipo("sucesso");
      setToastMsg("Notificações desativadas.");
    } finally {
      setProcessando(false);
    }
  }

  if (carregando || !ambiente) return null;

  const isIosNaoInstalado = ambiente.so === "ios" && !ambiente.standalone;
  const exibirCardAtivado =
    inscrito && !isIosNaoInstalado && suportaPush && configurado;
  const guia = motivoAjuda ? montarGuiaPersonalizado(ambiente, motivoAjuda) : null;
  const guiaModal = montarGuiaPersonalizado(
    ambiente,
    motivoAjuda ?? (isIosNaoInstalado ? "ios_nao_instalado" : "manual"),
  );

  return (
    <>
      {modalLembreteAberto && !inscrito && !modalPendentesAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-lembrete-push"
        >
          <button
            type="button"
            aria-label="Fechar lembrete de notificações"
            onClick={() => setModalLembreteAberto(false)}
            className="absolute inset-0 bg-[#021849]/60 backdrop-blur-[2px]"
          />

          <div
            ref={modalLembreteRef}
            tabIndex={-1}
            className="relative z-10 flex max-h-[86vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-[#e2e8f0] bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#e2e8f0] bg-gradient-to-r from-[#f8fbff] to-[#eef5ff] px-5 py-4 text-[#0f172a] dark:border-[#1e3a6e] dark:from-[#021849] dark:via-[#06204f] dark:to-[#0a2a6b] dark:text-white">
              <div>
                <span className="inline-flex items-center rounded-full border border-[#bfdbfe] bg-[#e8f4ff] px-2.5 py-0.5 text-xs font-bold text-[#0052bd] dark:border-[#38c6ff]/40 dark:bg-[#0066e6]/30 dark:text-[#38c6ff]">
                  Aviso {numeroAvisoAtual} de {MAX_AVISOS_PUSH}
                </span>
                <h2
                  id="titulo-lembrete-push"
                  className="mt-1.5 text-lg font-extrabold tracking-tight text-[#0f172a] dark:text-white"
                >
                  Ative as notificações da partida
                </h2>
                <p className="mt-0.5 text-xs text-[#475569] dark:text-[#c5d5e9]">
                  Receba alertas instantâneos de lista aberta, vaga liberada,
                  aprovações e times sorteados.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalLembreteAberto(false)}
                aria-label="Fechar"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#d5dbe6] bg-white text-[#475569] transition hover:bg-[#f1f5f9] hover:text-[#0f172a] dark:border-white/15 dark:bg-white/10 dark:text-white/80 dark:hover:bg-white/20 dark:hover:text-white"
              >
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
              <div
                className={`rounded-xl border p-3.5 text-xs ${
                  motivoAjuda === "push_indisponivel" ||
                  motivoAjuda === "permissao_negada"
                    ? "border-amber-300 bg-amber-50 text-amber-950"
                    : "border-[#e2e8f0] bg-[#f8fafc] text-[#334155]"
                }`}
              >
                <p className="font-bold">{guiaModal.titulo}</p>
                <p className="mt-1 opacity-90">{guiaModal.resumo}</p>
                <ol className="mt-2 list-decimal space-y-1.5 pl-4">
                  {guiaModal.passos.map((passo, idx) => (
                    <li key={idx}>{passo}</li>
                  ))}
                </ol>
                {guiaModal.dica && (
                  <p className="mt-2 text-xs opacity-80">{guiaModal.dica}</p>
                )}
              </div>

              {statusMicrofone !== "indisponivel" && (
                <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3.5 text-xs text-[#334155]">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-[#0f172a]">
                      <Mic
                        size={ICON_SIZE.sm}
                        strokeWidth={ICON_STROKE}
                        className="shrink-0 text-[#0066e6]"
                        aria-hidden="true"
                      />
                      <span>Microfone (narrar gol por voz)</span>
                    </div>
                    {statusMicrofone === "concedido" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Liberado
                      </span>
                    )}
                  </div>
                  <p className="mt-1 opacity-90">
                    {statusMicrofone === "concedido"
                      ? "Microfone autorizado neste dispositivo para registrar gols por voz nas partidas."
                      : statusMicrofone === "negado"
                        ? "O microfone está bloqueado neste navegador. Libere nos ajustes do site para usar o gol por voz."
                        : "Libere o microfone agora para evitar que o navegador peça permissão na hora de narrar o gol."}
                  </p>
                  {statusMicrofone !== "concedido" && (
                    <button
                      type="button"
                      disabled={processandoMic}
                      onClick={() => solicitarPermissaoMicrofone(false)}
                      className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[#bfdbfe] bg-white px-3 py-1.5 text-xs font-bold text-[#0052bd] transition hover:bg-[#eff6ff] disabled:opacity-60"
                    >
                      <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                      {processandoMic ? "Solicitando..." : "Permitir microfone"}
                    </button>
                  )}
                </div>
              )}

              {numeroAvisoAtual >= MAX_AVISOS_PUSH && (
                <p className="text-xs text-[#5a6270]">
                  Este é o último lembrete automático. Se preferir ativar depois,
                  o banner continuará disponível na tela inicial.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#e2e8f0] bg-[#f8fafc] px-5 py-3">
              <button
                type="button"
                onClick={() => setModalLembreteAberto(false)}
                className="rounded-xl border border-[#cbd5e1] bg-white px-3.5 py-2 text-xs font-semibold text-[#5a6270] transition hover:bg-[#f1f5f9] hover:text-[#1a1a2e]"
              >
                {isIosNaoInstalado ? "Entendi" : "Agora não"}
              </button>
              {!isIosNaoInstalado && suportaPush && (
                <button
                  type="button"
                  disabled={processando}
                  onClick={ativarPush}
                  className="rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
                >
                  {processando ? "Ativando..." : "Ativar avisos agora"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {((!cardDispensadoHoje && !fechadoLocal) || exibirCardAtivado) && (
        <section
          className={`rounded-2xl border p-4 ${
            !inscrito && suportaPush && configurado && !isIosNaoInstalado
              ? "border-[#bfdbfe] bg-[#e8f4ff]"
              : "border-[#e2e8f0] bg-white"
          }`}
        >
        <Toast mensagem={toastMsg} tipo={toastTipo} onFechar={fecharToast} />

        {!configurado && !isIosNaoInstalado ? (
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs text-[#5a6270]">
              Notificações push ainda não configuradas (chaves VAPID pendentes no
              servidor).
            </p>
            <button
              type="button"
              onClick={handleFecharCardHoje}
              aria-label="Fechar aviso por hoje"
              title="Fechar por hoje"
              className="tap-target -mr-1 -mt-1 inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#5a6270] transition hover:bg-[#f1f5f9] hover:text-[#1a1a2e] dark:text-[#9fb3d1] dark:hover:bg-white/10 dark:hover:text-white"
            >
              <X size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
            </button>
          </div>
        ) : isIosNaoInstalado || !suportaPush ? (
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <p className="flex items-center gap-1.5 text-sm font-bold text-[#1a1a2e]">
                  <Bell size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} className="shrink-0 text-[#0066e6]" aria-hidden="true" />
                  <span>
                    {isIosNaoInstalado
                      ? "Ative os avisos no iPhone/iPad"
                      : "Notificações neste navegador"}
                  </span>
                </p>
                <span className="rounded-full bg-[#f1f5f9] px-2.5 py-0.5 text-xs font-semibold text-[#5a6270]">
                  {ambiente.dispositivo === "mobile" ? "Celular" : "Computador"} ·{" "}
                  {nomeSO(ambiente.so)} · {nomeNavegador(ambiente.navegador)}
                </span>
              </div>
              <button
                type="button"
                onClick={handleFecharCardHoje}
                aria-label="Fechar aviso por hoje"
                title="Fechar por hoje"
                className="tap-target -mr-1 -mt-1 inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#5a6270] transition hover:bg-[#f1f5f9] hover:text-[#1a1a2e] dark:text-[#9fb3d1] dark:hover:bg-white/10 dark:hover:text-white"
              >
                <X size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
              </button>
            </div>
          {guia && (
            <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3 text-xs text-[#334155]">
              <p className="font-semibold text-[#1a1a2e]">{guia.resumo}</p>
              <ol className="mt-2 list-decimal space-y-1.5 pl-4">
                {guia.passos.map((passo, idx) => (
                  <li key={idx}>{passo}</li>
                ))}
              </ol>
              {guia.dica && (
                <p className="mt-2 text-xs text-[#5a6270]">{guia.dica}</p>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="flex items-center gap-1.5 text-sm font-bold text-[#1a1a2e]">
                <Bell size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} className="shrink-0 text-[#0066e6]" aria-hidden="true" />
                <span>
                  {inscrito
                    ? "Notificações ativadas"
                    : "Ative os avisos no dispositivo"}
                </span>
              </p>
              <p className="text-xs text-[#5a6270]">
                {inscrito
                  ? "Você receberá alertas neste dispositivo."
                  : "Receba avisos de lista aberta, promoção e times sorteados."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {!inscrito && (
                <button
                  type="button"
                  onClick={() =>
                    setMotivoAjuda((atual) => (atual ? null : "manual"))
                  }
                  className="inline-flex min-h-11 items-center rounded-xl border border-[#cbd5e1] bg-white px-3.5 py-2 text-xs font-semibold text-[#475569] transition hover:bg-[#f4f7fc]"
                >
                  {motivoAjuda ? "Ocultar ajuda" : "Como ativar?"}
                </button>
              )}
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[#5a6270]">
                  {processando
                    ? "Aguarde..."
                    : inscrito
                      ? "Ativado"
                      : "Desativado"}
                </span>
                <NativeSwitch
                  checked={inscrito}
                  disabled={processando}
                  onChange={inscrito ? desativarPush : ativarPush}
                  ariaLabel={
                    inscrito
                      ? "Desativar notificações push"
                      : "Ativar notificações push"
                  }
                />
              </div>
              {!inscrito && (
                <button
                  type="button"
                  onClick={handleFecharCardHoje}
                  aria-label="Fechar aviso por hoje"
                  title="Fechar por hoje"
                  className="tap-target inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#5a6270] transition hover:bg-black/5 hover:text-[#1a1a2e] dark:text-[#9fb3d1] dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <X size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {guia && !inscrito && (
            <div
              className={`rounded-xl border p-3.5 text-xs ${
                motivoAjuda === "push_indisponivel" ||
                motivoAjuda === "permissao_negada"
                  ? "border-amber-300 bg-amber-50/90 text-amber-950"
                  : "border-[#cbd5e1] bg-white/90 text-[#334155]"
              }`}
            >
              <p className="font-bold">{guia.titulo}</p>
              <p className="mt-1 opacity-90">{guia.resumo}</p>
              <ol className="mt-2 list-decimal space-y-1.5 pl-4">
                {guia.passos.map((passo, idx) => (
                  <li key={idx}>{passo}</li>
                ))}
              </ol>
              {guia.dica && (
                <p className="mt-2 text-xs opacity-80">{guia.dica}</p>
              )}
            </div>
          )}
        </div>
      )}
        </section>
      )}
    </>
  );
}
