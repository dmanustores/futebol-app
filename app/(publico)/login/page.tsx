"use client";

import Link from "next/link";
import {
  Suspense,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useSearchParams } from "next/navigation";
import {
  Bot,
  ChevronDown,
  ClipboardList,
  Scale,
  Smartphone,
  Wallet,
  X,
} from "lucide-react";
import { PasswordInput } from "@/src/components/PasswordInput";
import { InstalarAppBanner } from "@/src/components/InstalarAppBanner";
import { WhatsappIcon } from "@/src/components/WhatsappIcon";
import {
  CANAL_PRIVACIDADE_TELEFONE,
  CANAL_PRIVACIDADE_WHATSAPP_URL,
} from "@/src/domain/lgpd";
import { sanitizarDestinoPosLogin } from "@/src/lib/redirect-seguro";
import {
  mascararTelefoneDigitacao,
  normalizarTelefone,
} from "@/src/lib/telefone";

type MetodoLogin = "celular" | "google";

interface GooglePendenteInfo {
  email: string;
  nome: string;
  next: string;
  codigoConvite: string | null;
}

const STORAGE_ULTIMO_LOGIN = "peneira_ultimo_login";

const FRASES_BOLEIRAS = [
  "Chuteira amarrada e Pix em dia. Só falta você.",
  "Bora pro jogo, a resenha não se joga sozinha.",
  "Quem não confirma na lista vê o gol pelo grupo.",
  "Hoje é dia de caneta, golaço e resenha.",
  "Sem migué: entra aí e garante sua vaga.",
  "A lista já tá rodando — bora pro campo!",
];

const MENSAGENS_ERRO_GOOGLE: Record<string, string> = {
  google_nao_configurado:
    "Login com Google ainda não foi configurado neste ambiente (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET). Use Continuar com Celular.",
  google_cancelado: "Login com Google cancelado.",
  google_state_invalido:
    "Sessão de verificação do Google expirou. Tente novamente.",
  google_falha: "Não foi possível validar sua conta Google. Tente novamente.",
  conta_bloqueada: "Esta conta está bloqueada.",
  falha_banco: "Erro ao consultar sua conta. Tente novamente.",
};

let fraseClienteCache: string | null = null;

function subscribeNoop() {
  return () => {};
}

function getFraseCliente(): string {
  if (!fraseClienteCache) {
    fraseClienteCache =
      FRASES_BOLEIRAS[Math.floor(Math.random() * FRASES_BOLEIRAS.length)];
  }
  return fraseClienteCache;
}

function getFraseServidor(): string {
  return FRASES_BOLEIRAS[0];
}

function subscribeStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getUltimoLoginCliente(): MetodoLogin | null {
  try {
    const salvo = window.localStorage.getItem(STORAGE_ULTIMO_LOGIN);
    if (salvo === "celular" || salvo === "google") {
      return salvo;
    }
  } catch {
    // ignora indisponibilidade de storage
  }
  return null;
}

function getUltimoLoginServidor(): MetodoLogin | null {
  return null;
}

function LoginForm() {
  const searchParams = useSearchParams();
  const nextDestino = sanitizarDestinoPosLogin(searchParams.get("next"));
  const erroQuery = searchParams.get("erro");
  const googlePendenteQuery = searchParams.get("google_pendente") === "1";

  const secaoApresentacaoRef = useRef<HTMLElement>(null);
  const telefoneInputRef = useRef<HTMLInputElement>(null);
  const googleTelefoneInputRef = useRef<HTMLInputElement>(null);

  const [modalCelularAberto, setModalCelularAberto] = useState(false);
  const [googlePendente, setGooglePendente] =
    useState<GooglePendenteInfo | null>(null);
  const [avisoErroTopo, setAvisoErroTopo] = useState<string | null>(null);

  const ultimoLogin = useSyncExternalStore(
    subscribeStorage,
    getUltimoLoginCliente,
    getUltimoLoginServidor,
  );
  const fraseBoleira = useSyncExternalStore(
    subscribeNoop,
    getFraseCliente,
    getFraseServidor,
  );

  // Estado do login por Celular
  const [telefone, setTelefone] = useState("");
  const [senha, setSenha] = useState("");
  const [erroTelefone, setErroTelefone] = useState<string | null>(null);
  const [erroSenha, setErroSenha] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [erroLogo, setErroLogo] = useState(false);
  const [carregando, setCarregando] = useState(false);

  // Estado do complemento obrigatório de WhatsApp pós-Google
  const [gTelefone, setGTelefone] = useState("");
  const [gSenha, setGSenha] = useState("");
  const [gCodigoConvite, setGCodigoConvite] = useState("");
  const [gApelido, setGApelido] = useState("");
  const [gPosicao, setGPosicao] = useState<"linha" | "goleiro">("linha");
  const [gPrecisaSenha, setGPrecisaSenha] = useState(false);
  const [gPrecisaConvite, setGPrecisaConvite] = useState(false);
  const [gErro, setGErro] = useState<string | null>(null);
  const [gCarregando, setGCarregando] = useState(false);

  useEffect(() => {
    let ativo = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => {
        if (!ativo || !res.ok) return;
        const data = await res.json();
        if (!ativo || !data?.usuario) return;
        if (data.usuario.senha_temporaria) {
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.assign("/trocar-senha");
        } else {
          window.location.assign(nextDestino);
        }
      })
      .catch(() => {
        // segue normalmente na tela de login
      });
    return () => {
      ativo = false;
    };
  }, [nextDestino]);

  useEffect(() => {
    if (!googlePendenteQuery) return;
    let ativo = true;
    fetch("/api/auth/google/pendente", { cache: "no-store" })
      .then(async (res) => {
        if (!ativo || !res.ok) return;
        const data = (await res.json()) as {
          pendente: GooglePendenteInfo | null;
        };
        if (!ativo || !data.pendente) return;
        setGooglePendente(data.pendente);
        if (data.pendente.codigoConvite) {
          setGCodigoConvite(data.pendente.codigoConvite);
        }
      })
      .catch(() => {
        // ignora erro transitório
      });
    return () => {
      ativo = false;
    };
  }, [googlePendenteQuery]);

  useEffect(() => {
    if (!modalCelularAberto) return;
    const timer = window.setTimeout(() => {
      telefoneInputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [modalCelularAberto]);

  useEffect(() => {
    if (!googlePendente) return;
    const timer = window.setTimeout(() => {
      googleTelefoneInputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [googlePendente]);

  const erroExibido =
    avisoErroTopo ??
    (erroQuery ? (MENSAGENS_ERRO_GOOGLE[erroQuery] ?? "Não foi possível entrar.") : null);

  function abrirModalCelular() {
    setAvisoErroTopo(null);
    setErro(null);
    setModalCelularAberto(true);
  }

  function handleContinuarComGoogle() {
    setAvisoErroTopo(null);
    try {
      window.localStorage.setItem(STORAGE_ULTIMO_LOGIN, "google");
    } catch {
      // ignora indisponibilidade de storage
    }
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(
      `/api/auth/google?next=${encodeURIComponent(nextDestino)}`,
    );
  }

  async function handleSubmitCelular(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setErroTelefone(null);
    setErroSenha(null);

    const digitos = normalizarTelefone(telefone);
    if (digitos.length < 10) {
      setErroTelefone(
        "Informe o WhatsApp completo com DDD (ex.: (11) 99999-8888).",
      );
      return;
    }
    if (!senha) {
      setErroSenha("Informe sua senha.");
      return;
    }

    setCarregando(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ telefone: digitos, senha }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível entrar.");
        return;
      }

      try {
        window.localStorage.setItem(STORAGE_ULTIMO_LOGIN, "celular");
      } catch {
        // ignora indisponibilidade de storage
      }

      if (data.usuario?.senha_temporaria) {
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/trocar-senha");
      } else {
        window.location.assign(nextDestino);
      }
    } catch {
      setErro("Erro de conexão. Tente novamente.");
    } finally {
      setCarregando(false);
    }
  }

  async function handleSubmitGoogleWhatsapp(e: React.FormEvent) {
    e.preventDefault();
    setGErro(null);

    const digitos = normalizarTelefone(gTelefone);
    if (digitos.length < 10) {
      setGErro("Informe um WhatsApp válido com DDD (ex.: (11) 99999-8888).");
      return;
    }

    setGCarregando(true);
    try {
      const res = await fetch("/api/auth/google/pendente", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          telefone: digitos,
          ...(gPrecisaSenha ? { senha: gSenha } : {}),
          ...(gPrecisaConvite
            ? {
                codigoConvite: gCodigoConvite,
                apelido: gApelido,
                posicao: gPosicao,
              }
            : {}),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.precisa_senha) {
          setGPrecisaSenha(true);
          setGPrecisaConvite(false);
        } else if (data.precisa_convite) {
          setGPrecisaConvite(true);
          setGPrecisaSenha(false);
        }
        setGErro(data.erro || "Não foi possível concluir o vínculo.");
        return;
      }

      try {
        window.localStorage.setItem(STORAGE_ULTIMO_LOGIN, "google");
      } catch {
        // ignora indisponibilidade de storage
      }

      window.location.assign(data.destino || nextDestino);
    } catch {
      setGErro("Erro de conexão. Tente novamente.");
    } finally {
      setGCarregando(false);
    }
  }

  const whatsappContatoUrl = `https://wa.me/5514996158430?text=${encodeURIComponent(
    "Olá! Quero conhecer e contratar o Peneira FC para o meu grupo de futebol.",
  )}`;

  return (
    <main className="min-h-[100dvh] bg-gradient-to-b from-[#021849] via-[#06204f] to-[#0a2a6b] px-5 pt-8 pb-8 text-white lg:flex lg:items-center lg:justify-center lg:px-8 lg:py-10">
      <div className="mx-auto flex w-full max-w-md flex-col gap-8 lg:grid lg:max-w-5xl lg:grid-cols-12 lg:items-stretch lg:gap-8">
        {/* Card de Login (1ª dobra no Mobile; coluna direita alinhada no Desktop) */}
        <section className="order-1 flex min-h-[calc(100dvh-4rem)] flex-col items-center justify-between lg:order-2 lg:col-span-5 lg:h-full lg:min-h-0 lg:rounded-3xl lg:border lg:border-white/12 lg:bg-white/[0.04] lg:p-8 lg:shadow-[0_24px_64px_rgba(0,0,0,0.45)]">
          {/* Metade superior: Logo oficial + Nome + Frase boleiragem aleatória */}
          <div className="flex w-full flex-1 flex-col items-center justify-center text-center lg:flex-none">
            {!erroLogo && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src="/logo-peneira.png"
                alt="Peneira FC"
                onError={() => setErroLogo(true)}
                className="mx-auto h-28 w-28 object-contain drop-shadow-[0_10px_24px_rgba(0,102,230,0.45)] lg:h-24 lg:w-24"
              />
            )}
            <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-[#38c6ff]">
              Seu grupo. Seu futebol.
            </p>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-white">
              Peneira FC
            </h1>
            <p className="mt-2.5 max-w-xs text-sm leading-relaxed text-[#c5d5e9]">
              {fraseBoleira}
            </p>
          </div>

          {/* Metade inferior: Celular + Google + Instalar PWA + Termos */}
          <div className="w-full space-y-4">
            <InstalarAppBanner modo="login" />

            {erroExibido && (
              <div
                role="status"
                className="rounded-xl border border-[#38c6ff]/30 bg-[#062b6e]/85 px-4 py-3 text-center text-xs font-medium text-[#e0f2fe]"
              >
                {erroExibido}
              </div>
            )}

            <div className="space-y-3">
              {/* Continuar com Celular */}
              <div className="relative">
                <button
                  type="button"
                  onClick={abrirModalCelular}
                  className="flex h-[54px] w-full items-center justify-center gap-3 rounded-2xl bg-[#0066e6] px-4 text-[15px] font-semibold text-white shadow-[0_8px_24px_rgba(0,102,230,0.35)] transition hover:bg-[#0052bd] active:scale-[0.99]"
                >
                  <Smartphone className="h-5 w-5" aria-hidden="true" />
                  <span>Continuar com Celular</span>
                </button>
                {ultimoLogin === "celular" && (
                  <span className="absolute -top-2.5 right-3 rounded-full bg-emerald-500 px-2.5 py-0.5 text-xs font-bold text-[#032217] shadow-sm">
                    Último usado
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3 py-0.5">
                <div className="h-px flex-1 bg-white/15" />
                <span className="text-xs text-[#c5d5e9]">ou</span>
                <div className="h-px flex-1 bg-white/15" />
              </div>

              {/* Continuar com Google */}
              <div className="relative">
                <button
              type="button"
              onClick={handleContinuarComGoogle}
              className="flex h-[52px] w-full items-center justify-center gap-3 rounded-2xl border border-white/20 bg-[#0d2861] px-4 text-[15px] font-semibold text-white transition hover:bg-[#123378] active:scale-[0.99]"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
              </svg>
              <span>Continuar com Google</span>
            </button>
            {ultimoLogin === "google" && (
              <span className="absolute -top-2.5 right-3 rounded-full bg-emerald-500 px-2.5 py-0.5 text-xs font-bold text-[#032217] shadow-sm">
                Último usado
              </span>
            )}
          </div>
        </div>

            {/* Atalho mobile para seção de apresentação/contratação */}
            <div className="pt-1 lg:hidden">
              <button
                type="button"
                onClick={() =>
                  secaoApresentacaoRef.current?.scrollIntoView({
                    behavior: "smooth",
                  })
                }
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2.5 text-xs font-semibold text-[#c5d5e9] transition hover:bg-white/10 hover:text-white"
              >
                <span>Quer criar um grupo? Conheça o app</span>
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <p className="text-center text-xs leading-relaxed text-[#9fb3d1]">
              Recebeu um convite? Entre pelo link enviado pelo ADM do seu grupo.
            </p>

            {/* Rodapé legal */}
            <div className="space-y-1.5 pt-1 text-center text-xs leading-relaxed text-[#9fb3d1]">
              <p>
                Ao continuar, você concorda com os
                <br />
                <Link
                  href="/termos"
                  className="text-[#c5d5e9] underline hover:text-white"
                >
                  Termos de Uso e Política de Privacidade
                </Link>
                .
              </p>
              <p>
                Canal de Privacidade (LGPD):
                <br />
                <a
                  href={CANAL_PRIVACIDADE_WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="whitespace-nowrap text-[#c5d5e9] underline hover:text-white"
                >
                  WhatsApp {CANAL_PRIVACIDADE_TELEFONE}
                </a>
              </p>
            </div>
          </div>
        </section>

        {/* Apresentação e Contratação (abaixo no Mobile; coluna esquerda com mesma altura no Desktop) */}
        <section
          ref={secaoApresentacaoRef}
          className="order-2 flex flex-col justify-between gap-6 rounded-3xl border border-white/12 bg-white/[0.04] p-6 shadow-[0_20px_50px_rgba(0,0,0,0.3)] lg:order-1 lg:col-span-7 lg:h-full lg:p-8"
        >
          <div className="space-y-4">
            <span className="inline-flex items-center rounded-full border border-[#38c6ff]/30 bg-[#0066e6]/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#38c6ff]">
              Para organizadores e jogadores
            </span>
            <div className="space-y-2">
              <h2 className="text-2xl font-extrabold leading-tight tracking-tight text-white lg:text-3xl">
                Organize sua pelada sem dor de cabeça
              </h2>
              <p className="text-sm leading-relaxed text-[#c5d5e9]">
                Lista semanal automática, times equilibrados, controle de Pix e
                avisos direto no WhatsApp do grupo — tudo em um só lugar.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
              <ClipboardList
                className="h-5 w-5 text-[#38c6ff]"
                aria-hidden="true"
              />
              <h3 className="mt-2.5 text-sm font-bold text-white">
                Lista e suplentes
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#c5d5e9]">
                Vagas, fila de espera e promoção automática sem confusão no grupo.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
              <Scale className="h-5 w-5 text-[#38c6ff]" aria-hidden="true" />
              <h3 className="mt-2.5 text-sm font-bold text-white">
                Sorteio equilibrado
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#c5d5e9]">
                Times montados por posição e estrelas, evitando repetição.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
              <Wallet className="h-5 w-5 text-[#38c6ff]" aria-hidden="true" />
              <h3 className="mt-2.5 text-sm font-bold text-white">
                Pix e caixa do grupo
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#c5d5e9]">
                Controle de pagamentos, mensalistas, créditos e saldo mensal.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
              <Bot className="h-5 w-5 text-[#38c6ff]" aria-hidden="true" />
              <h3 className="mt-2.5 text-sm font-bold text-white">
                Bot no WhatsApp
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#c5d5e9]">
                Abertura de lista, cobrança de prazo e placar enviados no grupo.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">
                Quer usar no seu grupo?
              </h3>
              <p className="mt-0.5 text-xs text-[#c5d5e9]">
                Tire dúvidas e libere o Peneira FC para sua pelada com nosso time.
              </p>
            </div>
            <a
              href={whatsappContatoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#16a34a] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#15803d]"
            >
              <WhatsappIcon className="h-4 w-4" />
              <span>Falar com a equipe · (14) 99615-8430</span>
            </a>
          </div>
        </section>
      </div>

      {/* Modal / Bottom Sheet: Entrar com Celular + Senha */}
      {modalCelularAberto && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-login-celular"
        >
          <div className="w-full max-w-md rounded-t-3xl bg-white p-6 text-[#1a1a2e] shadow-2xl sm:rounded-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#0066e6]">
                  Acesso via WhatsApp
                </p>
                <h2 id="titulo-login-celular" className="text-lg font-bold text-[#1a1a2e]">
                  Entrar com seu celular
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalCelularAberto(false)}
                aria-label="Fechar"
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#5a6270] transition hover:bg-[#f1f5f9] hover:text-[#1a1a2e]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitCelular} className="space-y-4">
              <div>
                <label
                  htmlFor="telefone"
                  className="block text-sm font-semibold text-[#1a1a2e]"
                >
                  Telefone (WhatsApp com DDD)
                </label>
                <input
                  ref={telefoneInputRef}
                  id="telefone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  required
                  placeholder="(11) 99999-8888"
                  aria-invalid={Boolean(erroTelefone)}
                  aria-describedby={erroTelefone ? "login-erro-telefone" : undefined}
                  value={telefone}
                  onChange={(e) => {
                    setTelefone(mascararTelefoneDigitacao(e.target.value));
                    if (erroTelefone) setErroTelefone(null);
                  }}
                  className={`mt-1.5 block w-full rounded-xl border bg-[#f8fafc] px-3.5 py-3 text-sm text-[#1a1a2e] placeholder:text-[#5a6270] outline-none transition focus:bg-white focus:ring-2 ${
                    erroTelefone
                      ? "border-red-400 focus:border-red-500 focus:ring-red-200"
                      : "border-[#cbd5e1] focus:border-[#0066e6] focus:ring-[#0066e6]/20"
                  }`}
                />
                {erroTelefone && (
                  <p id="login-erro-telefone" className="mt-1.5 text-xs font-medium text-red-700">
                    {erroTelefone}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="senha"
                  className="block text-sm font-semibold text-[#1a1a2e]"
                >
                  Senha
                </label>
                <PasswordInput
                  id="senha"
                  autoComplete="current-password"
                  required
                  aria-invalid={Boolean(erroSenha)}
                  aria-describedby={erroSenha ? "login-erro-senha" : undefined}
                  value={senha}
                  onChange={(e) => {
                    setSenha(e.target.value);
                    if (erroSenha) setErroSenha(null);
                  }}
                  className="py-3"
                />
                {erroSenha && (
                  <p id="login-erro-senha" className="mt-1.5 text-xs font-medium text-red-700">
                    {erroSenha}
                  </p>
                )}
              </div>

              {erro && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
                  {erro}
                </div>
              )}

              <button
                type="submit"
                disabled={carregando}
                className="flex h-12 w-full items-center justify-center rounded-xl bg-[#0066e6] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
              >
                {carregando ? "Entrando..." : "Entrar"}
              </button>
            </form>

            <div className="mt-5 rounded-xl bg-[#f4f7fc] p-3.5 text-center text-xs leading-relaxed text-[#5a6270]">
              <p>
                Ainda não tem conta? Peça o{" "}
                <strong className="text-[#1a1a2e]">link de convite</strong> ao ADM
                do seu grupo.
              </p>
              <p className="mt-1">
                Esqueceu a senha? Solicite uma{" "}
                <strong className="text-[#1a1a2e]">senha temporária</strong> ao
                ADM.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Modal / Bottom Sheet: Etapa obrigatória de WhatsApp pós-Google */}
      {googlePendente && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-google-whatsapp"
        >
          <div className="w-full max-w-md rounded-t-3xl bg-white p-6 text-[#1a1a2e] shadow-2xl sm:rounded-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#0066e6]">
                  Google conectado ({googlePendente.email})
                </p>
                <h2 id="titulo-google-whatsapp" className="text-lg font-bold text-[#1a1a2e]">
                  Falta só seu WhatsApp
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setGooglePendente(null)}
                aria-label="Fechar"
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#5a6270] transition hover:bg-[#f1f5f9] hover:text-[#1a1a2e]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mb-4 text-xs leading-relaxed text-[#5a6270]">
              Seu celular é a base do cadastro para confirmar presença na lista,
              receber avisos do grupo e validar pagamentos Pix.
            </p>

            <form onSubmit={handleSubmitGoogleWhatsapp} className="space-y-4">
              <div>
                <label
                  htmlFor="google-telefone"
                  className="block text-sm font-semibold text-[#1a1a2e]"
                >
                  Celular (WhatsApp com DDD)
                </label>
                <input
                  ref={googleTelefoneInputRef}
                  id="google-telefone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  required
                  placeholder="(11) 99999-8888"
                  value={gTelefone}
                  onChange={(e) => {
                    setGTelefone(mascararTelefoneDigitacao(e.target.value));
                    setGPrecisaSenha(false);
                    setGPrecisaConvite(false);
                    if (gErro) setGErro(null);
                  }}
                  className="mt-1.5 block w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-3 text-sm text-[#1a1a2e] placeholder:text-[#5a6270] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20"
                />
              </div>

              {gPrecisaSenha && (
                <div>
                  <label
                    htmlFor="google-senha"
                    className="block text-sm font-semibold text-[#1a1a2e]"
                  >
                    Senha atual da sua conta
                  </label>
                  <PasswordInput
                    id="google-senha"
                    autoComplete="current-password"
                    required
                    value={gSenha}
                    onChange={(e) => {
                      setGSenha(e.target.value);
                      if (gErro) setGErro(null);
                    }}
                    className="py-3"
                  />
                </div>
              )}

              {gPrecisaConvite && (
                <div className="space-y-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3.5">
                  <div>
                    <label
                      htmlFor="google-convite"
                      className="block text-xs font-semibold text-[#1a1a2e]"
                    >
                      Código de convite do grupo
                    </label>
                    <input
                      id="google-convite"
                      type="text"
                      required
                      placeholder="Ex.: pelada-quarta"
                      value={gCodigoConvite}
                      onChange={(e) => setGCodigoConvite(e.target.value)}
                      className="mt-1 block w-full rounded-xl border border-[#cbd5e1] bg-white px-3 py-2.5 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="google-apelido"
                        className="block text-xs font-semibold text-[#1a1a2e]"
                      >
                        Apelido
                      </label>
                      <input
                        id="google-apelido"
                        type="text"
                        required
                        placeholder="Como te chamam"
                        value={gApelido}
                        onChange={(e) => setGApelido(e.target.value)}
                        className="mt-1 block w-full rounded-xl border border-[#cbd5e1] bg-white px-3 py-2.5 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="google-posicao"
                        className="block text-xs font-semibold text-[#1a1a2e]"
                      >
                        Posição
                      </label>
                      <select
                        id="google-posicao"
                        value={gPosicao}
                        onChange={(e) =>
                          setGPosicao(e.target.value === "goleiro" ? "goleiro" : "linha")
                        }
                        className="mt-1 block w-full rounded-xl border border-[#cbd5e1] bg-white px-3 py-2.5 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                      >
                        <option value="linha">Linha</option>
                        <option value="goleiro">Goleiro</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {gErro && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
                  {gErro}
                </div>
              )}

              <button
                type="submit"
                disabled={gCarregando}
                className="flex h-12 w-full items-center justify-center rounded-xl bg-[#0066e6] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
              >
                {gCarregando ? "Validando..." : "Vincular e entrar"}
              </button>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
