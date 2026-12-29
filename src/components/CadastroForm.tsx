"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CANAL_PRIVACIDADE_TELEFONE,
  CANAL_PRIVACIDADE_WHATSAPP_URL,
} from "@/src/domain/lgpd";
import { PasswordInput } from "@/src/components/PasswordInput";
import {
  mascararTelefoneDigitacao,
  normalizarTelefone,
} from "@/src/lib/telefone";

export function CadastroForm({ codigoConvite }: { codigoConvite: string }) {
  const searchParams = useSearchParams();
  const autoEntrar = searchParams.get("auto") === "1";
  const autoTentadoRef = useRef(false);
  const [grupoId, setGrupoId] = useState<string | null>(null);
  const [nomeGrupo, setNomeGrupo] = useState<string | null>(null);
  const [usuarioLogado, setUsuarioLogado] = useState<{
    id: string;
    nome: string;
    isSuperadmin: boolean;
  } | null>(null);
  const [statusMembro, setStatusMembro] = useState<
    "ativo" | "pendente" | "recusado" | "inativo" | null
  >(null);
  const [erroConvite, setErroConvite] = useState<string | null>(null);
  const [carregandoConvite, setCarregandoConvite] = useState(true);

  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [apelido, setApelido] = useState("");
  const [posicao, setPosicao] = useState<"linha" | "goleiro">("linha");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");

  const [enviando, setEnviando] = useState(false);
  const [errosCampo, setErrosCampo] = useState<{
    nome?: string;
    apelido?: string;
    telefone?: string;
    senha?: string;
  }>({});
  const [erro, setErro] = useState<string | null>(null);
  const [jaMembroErro, setJaMembroErro] = useState(false);
  const [sucesso, setSucesso] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    fetch(`/api/convites/${encodeURIComponent(codigoConvite)}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const data = await res.json();
        if (!ativo) return;
        if (!res.ok) {
          setErroConvite("Link de convite inválido ou expirado.");
          return;
        }
        const gId: string | null = data.grupo?.id ?? null;
        const logado = data.usuarioLogado ?? null;
        const stMembro = data.statusMembro ?? null;

        if (
          autoEntrar &&
          !autoTentadoRef.current &&
          logado &&
          (logado.isSuperadmin || stMembro === "ativo")
        ) {
          autoTentadoRef.current = true;
          if (stMembro === "ativo" && gId) {
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination
            window.location.assign(`/lista?grupoId=${encodeURIComponent(gId)}`);
            return;
          }
          const resEntrar = await fetch(
            `/api/convites/${encodeURIComponent(codigoConvite)}/entrar`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({}),
            },
          );
          const dataEntrar = await resEntrar.json();
          if (resEntrar.ok && dataEntrar.status === "ativo" && (dataEntrar.grupoId || gId)) {
            const alvoId = dataEntrar.grupoId || gId;
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination
            window.location.assign(`/lista?grupoId=${encodeURIComponent(alvoId)}`);
            return;
          }
        }

        setGrupoId(gId);
        setNomeGrupo(data.grupo?.nome ?? "Grupo");
        setUsuarioLogado(logado);
        setStatusMembro(stMembro);
        if (logado?.nome) {
          const primeiro = String(logado.nome).trim().split(/\s+/)[0] ?? "";
          if (primeiro.length >= 2) {
            setApelido((atual) => atual || primeiro);
          }
        }
      })
      .catch(() => {
        if (ativo) setErroConvite("Não foi possível validar o convite.");
      })
      .finally(() => {
        if (ativo) setCarregandoConvite(false);
      });
    return () => {
      ativo = false;
    };
  }, [autoEntrar, codigoConvite]);

  async function entrarLogadoNoGrupo(abrirListaDireto: boolean) {
    if (enviando) return;
    setErro(null);
    setEnviando(true);
    try {
      const res = await fetch(
        `/api/convites/${encodeURIComponent(codigoConvite)}/entrar`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            abrirListaDireto
              ? {}
              : {
                  apelido: apelido.trim() || undefined,
                  posicao,
                },
          ),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível entrar no grupo.");
        return;
      }

      if (data.status === "ativo" && (data.grupoId || grupoId)) {
        const alvoId = data.grupoId || grupoId;
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign(`/lista?grupoId=${encodeURIComponent(alvoId)}`);
        return;
      }

      setStatusMembro("pendente");
      setSucesso(
        data.mensagem ||
          "Solicitação enviada! Aguarde a aprovação do ADM do grupo.",
      );
    } catch {
      setErro("Erro de conexão. Tente novamente.");
    } finally {
      setEnviando(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    const novosErros: typeof errosCampo = {};
    const nomeLimpo = nome.trim();
    if (nomeLimpo.length < 2) {
      novosErros.nome = "Informe seu nome completo (mínimo 2 letras).";
    } else if (/[0-9]/.test(nomeLimpo)) {
      novosErros.nome =
        "Informe seu nome real (não coloque números ou telefone neste campo).";
    } else if ((nomeLimpo.match(/[A-Za-zÀ-ÖØ-öø-ÿ]/g) ?? []).length < 2) {
      novosErros.nome = "Informe seu nome completo usando letras.";
    }
    if (apelido.trim().length < 2) {
      novosErros.apelido = "Informe seu apelido (mínimo 2 caracteres).";
    }
    const digitos = normalizarTelefone(telefone);
    if (digitos.length < 10) {
      novosErros.telefone = "Informe um WhatsApp válido com DDD.";
    }
    if (senha.length < 6) {
      novosErros.senha = "A senha deve ter pelo menos 6 caracteres.";
    }
    if (Object.keys(novosErros).length > 0) {
      setErrosCampo(novosErros);
      return;
    }
    setErrosCampo({});
    setJaMembroErro(false);
    setEnviando(true);

    try {
      const res = await fetch("/api/auth/cadastro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          codigoConvite,
          nome,
          telefone: digitos,
          apelido,
          posicao,
          email: email || undefined,
          senha,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.codigo === "ja_membro") {
          setJaMembroErro(true);
        }
        setErro(data.erro || "Não foi possível enviar o cadastro.");
        return;
      }

      if (data.status === "ativo" && data.grupoId) {
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign(
          `/lista?grupoId=${encodeURIComponent(data.grupoId)}`,
        );
        return;
      }

      setSucesso(
        data.mensagem ||
          "Cadastro enviado! Aguarde a aprovação do ADM do grupo.",
      );
    } catch {
      setErro("Erro de conexão. Tente novamente.");
    } finally {
      setEnviando(false);
    }
  }

  const urlLoginComRetorno = `/login?next=${encodeURIComponent(
    `/cadastro/${codigoConvite}?auto=1`,
  )}`;
  const urlLoginParaLista = grupoId
    ? `/login?next=${encodeURIComponent(`/lista?grupoId=${grupoId}`)}`
    : urlLoginComRetorno;

  if (carregandoConvite) {
    return (
      <p className="text-center text-sm text-[#5a6270]">Validando convite...</p>
    );
  }

  if (erroConvite) {
    return (
      <div className="space-y-4 text-center">
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700">
          {erroConvite}
        </div>
        <Link
          href="/login"
          className="inline-block text-sm font-bold text-[#0066e6] hover:underline"
        >
          Ir para o login
        </Link>
      </div>
    );
  }

  if (sucesso) {
    return (
      <div className="space-y-4 text-center">
        <div className="rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] p-4 text-sm text-[#021849]">
          <p className="font-bold text-[#0066e6]">Cadastro recebido!</p>
          <p className="mt-1">{sucesso}</p>
        </div>
        <Link
          href={usuarioLogado ? "/inicio" : urlLoginParaLista}
          className="inline-block rounded-xl bg-[#0066e6] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd]"
        >
          {usuarioLogado ? "Voltar ao início" : "Ir para o login"}
        </Link>
      </div>
    );
  }

  if (usuarioLogado) {
    const podeEntrarDireto =
      usuarioLogado.isSuperadmin || statusMembro === "ativo";

    return (
      <div className="space-y-5">
        <div className="text-center">
          <span className="inline-block rounded-full bg-[#e8f4ff] px-3 py-1 text-xs font-bold text-[#0066e6]">
            Convite para {nomeGrupo}
          </span>
          <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
            {podeEntrarDireto ? "Grupo liberado!" : "Entrar no grupo"}
          </h1>
          <p className="mt-1 text-xs text-[#5a6270]">
            Conectado como{" "}
            <strong className="text-[#1a1a2e]">{usuarioLogado.nome}</strong>
          </p>
        </div>

        {statusMembro === "pendente" && !usuarioLogado.isSuperadmin ? (
          <div className="space-y-4 text-center">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-900">
              Sua solicitação para <strong>{nomeGrupo}</strong> já está
              aguardando aprovação do ADM.
            </div>
            <Link
              href="/inicio"
              className="inline-flex h-11 items-center justify-center rounded-xl bg-[#0066e6] px-5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd]"
            >
              Ir para o início
            </Link>
          </div>
        ) : podeEntrarDireto ? (
          <div className="space-y-3 text-center">
            <p className="text-sm text-[#5a6270]">
              {statusMembro === "ativo"
                ? `Você já participa do grupo ${nomeGrupo}.`
                : `Você tem acesso liberado ao grupo ${nomeGrupo}.`}
            </p>
            {erro && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
                {erro}
              </div>
            )}
            <button
              type="button"
              disabled={enviando}
              onClick={() => {
                if (statusMembro === "ativo" && grupoId) {
                  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                  window.location.assign(
                    `/lista?grupoId=${encodeURIComponent(grupoId)}`,
                  );
                } else {
                  void entrarLogadoNoGrupo(true);
                }
              }}
              className="h-12 w-full rounded-xl bg-[#0066e6] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
            >
              {enviando
                ? "Abrindo lista..."
                : `Abrir lista de ${nomeGrupo} →`}
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (apelido.trim().length < 2) {
                setErrosCampo({
                  apelido: "Informe seu apelido (mínimo 2 caracteres).",
                });
                return;
              }
              setErrosCampo({});
              void entrarLogadoNoGrupo(false);
            }}
            className="space-y-4"
          >
            <div>
              <label
                htmlFor="convite-apelido"
                className="block text-sm font-semibold text-[#1a1a2e]"
              >
                Apelido (como aparece na lista)
              </label>
              <input
                id="convite-apelido"
                type="text"
                required
                value={apelido}
                onChange={(e) => {
                  setApelido(e.target.value);
                  if (errosCampo.apelido)
                    setErrosCampo((p) => ({ ...p, apelido: undefined }));
                }}
                className="mt-1 block min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20"
              />
              {errosCampo.apelido && (
                <p className="mt-1 text-xs font-medium text-red-700">
                  {errosCampo.apelido}
                </p>
              )}
            </div>

            <div>
              <p className="block text-sm font-semibold text-[#1a1a2e]">
                Posição
              </p>
              <div className="mt-1 grid grid-cols-2 gap-2">
                {(["linha", "goleiro"] as const).map((op) => (
                  <button
                    key={op}
                    type="button"
                    onClick={() => setPosicao(op)}
                    className={`min-h-11 rounded-xl border px-3 py-2.5 text-sm font-bold capitalize transition ${
                      posicao === op
                        ? "border-[#0066e6] bg-[#e8f4ff] text-[#0066e6]"
                        : "border-[#cbd5e1] bg-white text-[#5a6270] hover:bg-[#f4f7fc]"
                    }`}
                  >
                    {op}
                  </button>
                ))}
              </div>
            </div>

            {erro && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
                {erro}
              </div>
            )}

            <button
              type="submit"
              disabled={enviando}
              className="h-12 w-full rounded-xl bg-[#0066e6] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
            >
              {enviando
                ? "Enviando..."
                : `Solicitar entrada em ${nomeGrupo}`}
            </button>
          </form>
        )}
      </div>
    );
  }

  return (
    <div>
      <div className="mb-5 text-center">
        <span className="inline-block rounded-full bg-[#e8f4ff] px-3 py-1 text-xs font-bold text-[#0066e6]">
          Convite para {nomeGrupo}
        </span>
        <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
          Solicitar cadastro
        </h1>
        <p className="mt-1 text-xs text-[#5a6270]">
          Seu cadastro será liberado após aprovação do ADM do grupo.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label
            htmlFor="cadastro-nome"
            className="block text-sm font-semibold text-[#1a1a2e]"
          >
            Nome completo
          </label>
          <input
            id="cadastro-nome"
            name="name"
            type="text"
            autoComplete="name"
            placeholder="Ex.: João Silva"
            required
            aria-invalid={Boolean(errosCampo.nome)}
            value={nome}
            onChange={(e) => {
              setNome(e.target.value);
              if (errosCampo.nome) setErrosCampo((p) => ({ ...p, nome: undefined }));
            }}
            className="mt-1 block min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20"
          />
          {errosCampo.nome && (
            <p className="mt-1 text-xs font-medium text-red-700">{errosCampo.nome}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="cadastro-apelido"
            className="block text-sm font-semibold text-[#1a1a2e]"
          >
            Apelido (como aparece na lista)
          </label>
          <input
            id="cadastro-apelido"
            name="nickname"
            type="text"
            autoComplete="nickname"
            placeholder="Ex.: Joãozinho"
            required
            aria-invalid={Boolean(errosCampo.apelido)}
            value={apelido}
            onChange={(e) => {
              setApelido(e.target.value);
              if (errosCampo.apelido) setErrosCampo((p) => ({ ...p, apelido: undefined }));
            }}
            className="mt-1 block min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20"
          />
          {errosCampo.apelido && (
            <p className="mt-1 text-xs font-medium text-red-700">{errosCampo.apelido}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="cadastro-telefone"
            className="block text-sm font-semibold text-[#1a1a2e]"
          >
            Telefone (WhatsApp com DDD)
          </label>
          <input
            id="cadastro-telefone"
            name="tel"
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            required
            aria-invalid={Boolean(errosCampo.telefone)}
            placeholder="(11) 99999-8888"
            value={telefone}
            onChange={(e) => {
              setTelefone(mascararTelefoneDigitacao(e.target.value));
              if (errosCampo.telefone) setErrosCampo((p) => ({ ...p, telefone: undefined }));
            }}
            className="mt-1 block min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20"
          />
          {errosCampo.telefone && (
            <p className="mt-1 text-xs font-medium text-red-700">{errosCampo.telefone}</p>
          )}
        </div>

        <div>
          <p className="block text-sm font-semibold text-[#1a1a2e]">
            Posição
          </p>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {(["linha", "goleiro"] as const).map((op) => (
              <button
                key={op}
                type="button"
                onClick={() => setPosicao(op)}
                className={`min-h-11 rounded-xl border px-3 py-2.5 text-sm font-bold capitalize transition ${
                  posicao === op
                    ? "border-[#0066e6] bg-[#e8f4ff] text-[#0066e6]"
                    : "border-[#cbd5e1] bg-white text-[#5a6270] hover:bg-[#f4f7fc]"
                }`}
              >
                {op}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label
            htmlFor="cadastro-email"
            className="block text-sm font-semibold text-[#1a1a2e]"
          >
            E-mail <span className="font-normal text-[#5a6270]">(opcional)</span>
          </label>
          <input
            id="cadastro-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 block min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20"
          />
        </div>

        <div>
          <label
            htmlFor="cadastro-senha"
            className="block text-sm font-semibold text-[#1a1a2e]"
          >
            Senha (mínimo 6 caracteres)
          </label>
          <PasswordInput
            id="cadastro-senha"
            required
            minLength={6}
            aria-invalid={Boolean(errosCampo.senha)}
            autoComplete="new-password"
            value={senha}
            onChange={(e) => {
              setSenha(e.target.value);
              if (errosCampo.senha) setErrosCampo((p) => ({ ...p, senha: undefined }));
            }}
          />
          {errosCampo.senha && (
            <p className="mt-1 text-xs font-medium text-red-700">{errosCampo.senha}</p>
          )}
        </div>

        {erro && (
          <div className="space-y-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
            <p>{erro}</p>
            {jaMembroErro && (
              <Link
                href={urlLoginParaLista}
                className="inline-block text-xs font-bold text-[#0066e6] underline"
              >
                Fazer login e abrir lista →
              </Link>
            )}
          </div>
        )}

        <div className="space-y-1 text-center text-[11px] leading-relaxed text-[#5a6270]">
          <p>
            Uso destinado a maiores de 18 anos (adolescentes de 14 a 17 anos
            somente com ciência e supervisão de responsável legal no grupo).
          </p>
          <p>
            Ao enviar seu cadastro, você concorda com os{" "}
            <Link
              href="/termos"
              className="font-semibold text-[#0066e6] underline"
            >
              Termos de Uso e Política de Privacidade
            </Link>
            .
          </p>
          <p>
            Canal de Privacidade (LGPD):{" "}
            <a
              href={CANAL_PRIVACIDADE_WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="whitespace-nowrap font-semibold text-[#0066e6] underline"
            >
              WhatsApp {CANAL_PRIVACIDADE_TELEFONE}
            </a>
          </p>
        </div>

        <button
          type="submit"
          disabled={enviando}
          className="h-12 w-full rounded-xl bg-[#0066e6] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
        >
          {enviando ? "Enviando..." : "Enviar cadastro"}
        </button>
      </form>

      <p className="mt-4 text-center text-xs text-[#5a6270]">
        Já tem conta aprovada?{" "}
        <Link
          href={urlLoginComRetorno}
          className="font-bold text-[#0066e6] hover:underline"
        >
          Entrar
        </Link>
      </p>
      <p className="mt-2 text-center text-[11px] leading-relaxed text-[#5a6270]">
        Se abriu pelo WhatsApp no navegador, faça login acima para acessar direto por aqui ou abra pelo atalho Peneira FC na tela inicial.
      </p>
    </div>
  );
}
