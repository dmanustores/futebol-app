"use client";

import { useState, type ReactNode } from "react";
import { MapPin, Plus, Star, Trash2 } from "lucide-react";
import { AcordeaoConfig } from "@/src/components/AcordeaoConfig";
import { MapaLinksIcones } from "@/src/components/MapaLinksIcones";
import {
  sugerirAjusteHorariosGrupo,
  validarRegrasHorariosGrupo,
} from "@/src/domain/cronograma";
import {
  DIAS_SEMANA,
  FORMAS_PAGAMENTO_ORDEM,
  FORMAS_PAGAMENTO_PADRAO,
  formatarDiaSemana,
  type FormaPagamentoGrupo,
  type GrupoConfigDados,
  type LocalSalvoGrupo,
} from "@/src/schemas/grupos";
import {
  MapaLocalizadorModal,
  type LocalizacaoSelecionada,
} from "@/src/components/MapaLocalizadorModal";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";

function gerarIdLocalSalvo(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `loc_${Date.now()}`;
}

export interface GrupoFormValores extends GrupoConfigDados {
  nome: string;
}

export const GRUPO_FORM_INICIAL: GrupoFormValores = {
  nome: "",
  chave_pix: "",
  formas_pagamento_aceitas: [...FORMAS_PAGAMENTO_PADRAO],
  dia_jogo: null,
  hora_jogo: "",
  hora_fim_jogo: "",
  dias_abertura_lista: 3,
  hora_prazo_pagamento: "16:00",
  hora_fechamento_lista: "16:30",
  hora_sorteio: "16:30",
  local_nome: "",
  local_url: "",
  local_lat: null,
  local_lng: null,
  locais_salvos: [],
  quantidade_times: 3,
  jogadores_linha_por_time: 4,
  vagas_suplentes: 5,
  retencao_logs_dias: 30,
  mensalidade_ativa: false,
  valor_mensalidade: null,
  dia_vencimento_mensalidade: 10,
};

export type SecaoCamposGrupo =
  | "todos"
  | "dados"
  | "financeiro"
  | "lista"
  | "partida";

function CampoNumeroEditavel({
  id,
  valor,
  padrao,
  min,
  max,
  disabled,
  onChangeNumero,
}: {
  id: string;
  valor: number;
  padrao: number;
  min: number;
  max: number;
  disabled?: boolean;
  onChangeNumero: (num: number) => void;
}) {
  const [texto, setTexto] = useState<string>(String(valor));
  const [emFoco, setEmFoco] = useState(false);

  const valorExibido = emFoco ? texto : String(valor);

  return (
    <input
      id={id}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      disabled={disabled}
      value={valorExibido}
      onFocus={() => {
        setTexto(String(valor));
        setEmFoco(true);
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setTexto(raw);
        if (raw.trim() === "") return;
        const parsed = Number(raw);
        if (Number.isFinite(parsed)) {
          onChangeNumero(Math.max(min, Math.min(max, Math.trunc(parsed))));
        }
      }}
      onBlur={() => {
        setEmFoco(false);
        const raw = texto.trim();
        if (raw === "") {
          onChangeNumero(padrao);
          setTexto(String(padrao));
          return;
        }
        const parsed = Number(raw);
        const final = Number.isFinite(parsed)
          ? Math.max(min, Math.min(max, Math.trunc(parsed)))
          : padrao;
        onChangeNumero(final);
        setTexto(String(final));
      }}
      className="h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20 disabled:bg-[#f1f5f9] disabled:text-[#5a6270]"
    />
  );
}

interface GrupoDadosFieldsProps {
  valores: GrupoFormValores;
  onChange: (proximos: GrupoFormValores) => void;
  disabled?: boolean;
  idPrefixo: string;
  secao?: SecaoCamposGrupo;
  mpPixAtivo?: boolean;
  mercadoPagoSlot?: ReactNode;
  suplentesSlot?: ReactNode;
  podeEditarLista?: boolean;
  podeEditarPartida?: boolean;
  partidaEmAndamento?: boolean;
  suportaAjusteSimultaneo?: boolean;
}

export function GrupoDadosFields({
  valores,
  onChange,
  disabled = false,
  idPrefixo,
  secao = "todos",
  mpPixAtivo = false,
  mercadoPagoSlot,
  suplentesSlot,
  podeEditarLista = true,
  podeEditarPartida = true,
  partidaEmAndamento = false,
  suportaAjusteSimultaneo = false,
}: GrupoDadosFieldsProps) {
  const [mapaAberto, setMapaAberto] = useState(false);
  const [mapaDestino, setMapaDestino] = useState<"padrao" | "novo_salvo">(
    "padrao",
  );
  const [adicionandoLocal, setAdicionandoLocal] = useState(false);
  const [novoLocalNome, setNovoLocalNome] = useState("");
  const [novoLocalUrl, setNovoLocalUrl] = useState("");
  const [novoLocalLat, setNovoLocalLat] = useState<number | null>(null);
  const [novoLocalLng, setNovoLocalLng] = useState<number | null>(null);
  const [acordeoes, setAcordeoes] = useState<Record<string, boolean>>({});
  const estaAberto = (chave: string) => Boolean(acordeoes[chave]);
  const alternarAcordeao = (chave: string) =>
    setAcordeoes((prev) => ({ ...prev, [chave]: !prev[chave] }));

  const mostrarTodos = secao === "todos";
  const mostrarDados = mostrarTodos || secao === "dados";
  const mostrarFinanceiro = mostrarTodos || secao === "financeiro";
  const mostrarLista = mostrarTodos || secao === "lista";
  const mostrarPartida = mostrarTodos || secao === "partida";

  function atualizar<K extends keyof GrupoFormValores>(
    campo: K,
    valor: GrupoFormValores[K],
  ) {
    onChange({ ...valores, [campo]: valor });
  }

  function aoConfirmarMapa(dados: LocalizacaoSelecionada) {
    if (mapaDestino === "novo_salvo") {
      setNovoLocalUrl(dados.url);
      setNovoLocalLat(dados.lat);
      setNovoLocalLng(dados.lng);
      if (dados.aplicarEnderecoNoNome) {
        setNovoLocalNome(dados.endereco);
      }
      setMapaAberto(false);
      return;
    }
    onChange({
      ...valores,
      local_url: dados.url,
      local_lat: dados.lat,
      local_lng: dados.lng,
      local_nome: dados.aplicarEnderecoNoNome
        ? dados.endereco
        : valores.local_nome,
    });
    setMapaAberto(false);
  }

  const locaisSalvos = valores.locais_salvos ?? [];

  function adicionarLocalSalvo() {
    const nomeLimpo = novoLocalNome.trim();
    if (!nomeLimpo) return;
    const novo: LocalSalvoGrupo = {
      id: gerarIdLocalSalvo(),
      nome: nomeLimpo.slice(0, 160),
      url: novoLocalUrl.trim(),
      lat: novoLocalLat,
      lng: novoLocalLng,
    };
    atualizar("locais_salvos", [...locaisSalvos, novo].slice(0, 15));
    setNovoLocalNome("");
    setNovoLocalUrl("");
    setNovoLocalLat(null);
    setNovoLocalLng(null);
    setAdicionandoLocal(false);
  }

  function definirLocalComoPadrao(id: string) {
    const alvo = locaisSalvos.find((l) => l.id === id);
    if (!alvo) return;
    const restantes = locaisSalvos.filter((l) => l.id !== id);
    const padraoAtualNome = valores.local_nome.trim();
    const listaAtualizada: LocalSalvoGrupo[] = padraoAtualNome
      ? [
          ...restantes,
          {
            id: gerarIdLocalSalvo(),
            nome: padraoAtualNome.slice(0, 160),
            url: valores.local_url.trim(),
            lat: valores.local_lat,
            lng: valores.local_lng,
          },
        ]
      : restantes;

    onChange({
      ...valores,
      local_nome: alvo.nome,
      local_url: alvo.url,
      local_lat: alvo.lat,
      local_lng: alvo.lng,
      locais_salvos: listaAtualizada.slice(0, 15),
    });
  }

  function removerLocalSalvo(id: string) {
    atualizar(
      "locais_salvos",
      locaisSalvos.filter((l) => l.id !== id),
    );
  }

  function limparLocalizacao() {
    onChange({
      ...valores,
      local_url: "",
      local_lat: null,
      local_lng: null,
    });
  }

  const aceitaPix =
    mpPixAtivo ||
    (valores.formas_pagamento_aceitas ?? FORMAS_PAGAMENTO_PADRAO).includes("pix");
  const validacaoHorarios = validarRegrasHorariosGrupo({
    aceitaPix,
    horaPrazoPagamento: valores.hora_prazo_pagamento,
    horaFechamentoLista: valores.hora_fechamento_lista,
    horaSorteio: valores.hora_sorteio,
    horaJogo: valores.hora_jogo,
    horaFimJogo: valores.hora_fim_jogo,
  });
  const erroCampo = (
    campo:
      | "hora_prazo_pagamento"
      | "hora_fechamento_lista"
      | "hora_sorteio"
      | "hora_jogo"
      | "hora_fim_jogo",
  ) => validacaoHorarios.erros.find((e) => e.campo === campo)?.mensagem ?? null;

  const sugestaoHorarios =
    suportaAjusteSimultaneo && !validacaoHorarios.valido
      ? sugerirAjusteHorariosGrupo({
          aceitaPix,
          horaPrazoPagamento: valores.hora_prazo_pagamento,
          horaFechamentoLista: valores.hora_fechamento_lista,
          horaSorteio: valores.hora_sorteio,
          horaJogo: valores.hora_jogo,
          horaFimJogo: valores.hora_fim_jogo,
          referencia:
            secao === "dados" || secao === "financeiro" || secao === "lista"
              ? secao
              : "auto",
        })
      : null;
  const ajusteSimultaneoDisponivel = Boolean(
    sugestaoHorarios &&
      sugestaoHorarios.precisaAjuste &&
      !sugestaoHorarios.impossivelMesmoDia &&
      sugestaoHorarios.camposAlterados.length > 0,
  );
  const textoAvisoAjusteSimultaneo = ajusteSimultaneoDisponivel
    ? `Conflito com ${sugestaoHorarios!.camposAlterados.map((c) => c.label.toLowerCase()).join(", ")}. Ao salvar, você poderá ajustar os horários juntos.`
    : null;

  const formasSelecionadas =
    valores.formas_pagamento_aceitas &&
    valores.formas_pagamento_aceitas.length > 0
      ? valores.formas_pagamento_aceitas
      : FORMAS_PAGAMENTO_PADRAO;
  const qtdTimes = valores.quantidade_times ?? 3;
  const letrasLabel =
    qtdTimes === 2 ? "A e B" : qtdTimes === 4 ? "A, B, C e D" : "A, B e C";
  const porTimeAtual = (valores.jogadores_linha_por_time ?? 4) + 1;
  const titularesAtual = porTimeAtual * qtdTimes;
  const suplentesAtual = valores.vagas_suplentes ?? 5;
  const horaFechamentoAtual =
    valores.hora_fechamento_lista || valores.hora_sorteio || "16:30";
  const prazoPixAtual = valores.hora_prazo_pagamento || "16:00";

  const blocoAjustesGrupo = (
    <>
      <div className="sm:col-span-2">
        <label
          htmlFor={`${idPrefixo}-nome`}
          className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
        >
          Nome do grupo *
        </label>
        <input
          id={`${idPrefixo}-nome`}
          type="text"
          required
          minLength={2}
          maxLength={100}
          disabled={disabled}
          placeholder="Ex.: Futebol de Segunda"
          value={valores.nome}
          onChange={(e) => atualizar("nome", e.target.value)}
          className="w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20 disabled:bg-[#f1f5f9] disabled:text-[#5a6270]"
        />
      </div>

      <div className="min-w-0">
        <label
          htmlFor={`${idPrefixo}-dia-jogo`}
          className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
        >
          Dia do jogo
        </label>
        <select
          id={`${idPrefixo}-dia-jogo`}
          disabled={disabled}
          value={valores.dia_jogo === null ? "" : String(valores.dia_jogo)}
          onChange={(e) =>
            atualizar(
              "dia_jogo",
              e.target.value === "" ? null : Number(e.target.value),
            )
          }
          className="w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20 disabled:bg-[#f1f5f9] disabled:text-[#5a6270]"
        >
          <option value="">Não definido</option>
          {DIAS_SEMANA.map((d) => (
            <option key={d.valor} value={d.valor}>
              {d.label}
            </option>
          ))}
        </select>
      </div>

      <div className="min-w-0">
        <label
          htmlFor={`${idPrefixo}-hora-jogo`}
          className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
        >
          Hora do jogo
        </label>
        <input
          id={`${idPrefixo}-hora-jogo`}
          type="time"
          disabled={disabled}
          value={valores.hora_jogo}
          onChange={(e) => atualizar("hora_jogo", e.target.value)}
          className={`w-full min-w-0 max-w-full appearance-none rounded-xl border px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:bg-white focus:ring-2 disabled:bg-[#f1f5f9] disabled:text-[#5a6270] ${
            !validacaoHorarios.valido
              ? "border-amber-400 bg-amber-50/40 focus:border-amber-500 focus:ring-amber-500/20"
              : "border-[#cbd5e1] bg-[#f8fafc] focus:border-[#0066e6] focus:ring-[#0066e6]/20"
          }`}
        />
        {!validacaoHorarios.valido && (
          textoAvisoAjusteSimultaneo ? (
            <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-300">
              {textoAvisoAjusteSimultaneo}
            </p>
          ) : (
            <p className="mt-1 text-xs font-semibold text-red-600">
              {validacaoHorarios.erros[0]?.mensagem}
            </p>
          )
        )}
      </div>

      <div className="min-w-0 sm:col-span-2">
        <label
          htmlFor={`${idPrefixo}-hora-fim-jogo`}
          className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
        >
          Término do jogo (opcional)
        </label>
        <input
          id={`${idPrefixo}-hora-fim-jogo`}
          type="time"
          disabled={disabled}
          value={valores.hora_fim_jogo ?? ""}
          onChange={(e) => atualizar("hora_fim_jogo", e.target.value)}
          className={`w-full min-w-0 max-w-full appearance-none rounded-xl border px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:bg-white focus:ring-2 disabled:bg-[#f1f5f9] disabled:text-[#5a6270] sm:max-w-xs ${
            erroCampo("hora_fim_jogo")
              ? "border-red-400 bg-red-50/60 focus:border-red-500 focus:ring-red-500/20"
              : "border-[#cbd5e1] bg-[#f8fafc] focus:border-[#0066e6] focus:ring-[#0066e6]/20"
          }`}
        />
        {erroCampo("hora_fim_jogo") ? (
          textoAvisoAjusteSimultaneo ? (
            <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-300">
              {textoAvisoAjusteSimultaneo}
            </p>
          ) : (
            <p className="mt-1 text-xs font-semibold text-red-600">
              {erroCampo("hora_fim_jogo")}
            </p>
          )
        ) : (
          <p className="mt-1 text-xs text-[#5a6270]">
            Padrão: 2h após o início. Evita que o dia encerre automaticamente
            antes do fim das partidas.
          </p>
        )}
      </div>

      <div className="min-w-0 sm:col-span-2">
        <label
          htmlFor={`${idPrefixo}-retencao-logs`}
          className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
        >
          Limpeza automática de logs de auditoria
        </label>
        <select
          id={`${idPrefixo}-retencao-logs`}
          disabled={disabled}
          value={valores.retencao_logs_dias ?? 30}
          onChange={(e) =>
            atualizar("retencao_logs_dias", Number(e.target.value) || 30)
          }
          className="h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20 disabled:bg-[#f1f5f9] disabled:text-[#5a6270] sm:max-w-xs"
        >
          <option value={15}>15 dias</option>
          <option value={30}>30 dias (padrão)</option>
          <option value={60}>60 dias</option>
          <option value={90}>90 dias</option>
        </select>
        <p className="mt-1 text-xs text-[#5a6270]">
          Logs mais antigos que esse prazo são removidos automaticamente.
        </p>
      </div>
    </>
  );

  const blocoLocalJogos = (
    <>
      <div className="sm:col-span-2">
        <label
          htmlFor={`${idPrefixo}-local-nome`}
          className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
        >
          Local padrão do jogo
        </label>
        <input
          id={`${idPrefixo}-local-nome`}
          type="text"
          maxLength={160}
          disabled={disabled}
          placeholder="Ex.: Arena Soccer - Rua das Flores, 123"
          value={valores.local_nome}
          onChange={(e) => atualizar("local_nome", e.target.value)}
          className="w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20 disabled:bg-[#f1f5f9] disabled:text-[#5a6270]"
        />
      </div>

      <div className="min-w-0 sm:col-span-2">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor={`${idPrefixo}-local-url`}
            className="block text-xs font-semibold text-[#1a1a2e]"
          >
            Localização no mapa
          </label>
          {valores.local_url && (
            <div className="flex items-center gap-2 text-xs">
              <MapaLinksIcones
                localUrl={valores.local_url}
                localLat={valores.local_lat}
                localLng={valores.local_lng}
                localNome={valores.local_nome}
              />
              {!disabled && (
                <button
                  type="button"
                  onClick={limparLocalizacao}
                  className="tap-target font-medium text-[#5a6270] hover:text-red-600 hover:underline"
                >
                  Remover
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              setMapaDestino("padrao");
              setMapaAberto(true);
            }}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-4 py-2.5 text-xs font-bold text-[#0066e6] transition hover:bg-[#d6ebff] disabled:opacity-50"
          >
            <MapPin
              size={ICON_SIZE.sm}
              strokeWidth={ICON_STROKE}
              aria-hidden="true"
            />
            {valores.local_url ? "Alterar no mapa" : "Apontar no mapa"}
          </button>

          <input
            id={`${idPrefixo}-local-url`}
            type="url"
            maxLength={500}
            disabled={disabled}
            placeholder="Ou cole um link do Maps / Waze (opcional)"
            value={valores.local_url}
            onChange={(e) =>
              onChange({
                ...valores,
                local_url: e.target.value,
                local_lat: null,
                local_lng: null,
              })
            }
            className="min-w-0 w-full flex-1 rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20 disabled:bg-[#f1f5f9] disabled:text-[#5a6270]"
          />
        </div>

        {valores.local_lat !== null && valores.local_lng !== null && (
          <p className="mt-1 text-xs font-medium text-[#0066e6]">
            Coordenadas salvas: {valores.local_lat.toFixed(5)},{" "}
            {valores.local_lng.toFixed(5)}
          </p>
        )}
      </div>

      <div className="space-y-2.5 border-t border-[#e2e8f0] pt-3 sm:col-span-2 dark:border-[#1c3259]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-[#1a1a2e] dark:text-[#f1f5f9]">
              Outros locais salvos (troca rápida na lista)
            </p>
            <p className="text-[11px] text-[#5a6270] dark:text-[#94a3b8]">
              Cadastre quadras alternativas para trocar pontualmente em uma rodada sem alterar o padrão.
            </p>
          </div>
          {!disabled && !adicionandoLocal && locaisSalvos.length < 15 && (
            <button
              type="button"
              onClick={() => setAdicionandoLocal(true)}
              className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-3 py-1.5 text-xs font-bold text-[#0066e6] transition hover:bg-[#d6ebff]"
            >
              <Plus size={14} strokeWidth={ICON_STROKE} aria-hidden="true" />
              Adicionar local
            </button>
          )}
        </div>

        {locaisSalvos.length > 0 && (
          <div className="divide-y divide-[#e2e8f0] overflow-hidden rounded-xl border border-[#e2e8f0] bg-[#f8fafc] dark:divide-[#1c3259] dark:border-[#1c3259] dark:bg-[#07152e]">
            {locaisSalvos.map((loc) => (
              <div
                key={loc.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
                    {loc.nome}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#5a6270] dark:text-[#94a3b8]">
                    {loc.url ? (
                      <MapaLinksIcones
                        localUrl={loc.url}
                        localLat={loc.lat}
                        localLng={loc.lng}
                        localNome={loc.nome}
                      />
                    ) : (
                      <span>Sem link no mapa</span>
                    )}
                  </div>
                </div>
                {!disabled && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => definirLocalComoPadrao(loc.id)}
                      title="Definir como local padrão do grupo"
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[#cbd5e1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1a1a2e] transition hover:border-[#0066e6] hover:text-[#0066e6] dark:border-[#1e3a6e] dark:bg-[#0c1d3a] dark:text-[#f1f5f9]"
                    >
                      <Star size={12} strokeWidth={ICON_STROKE} aria-hidden="true" />
                      Padrão
                    </button>
                    <button
                      type="button"
                      onClick={() => removerLocalSalvo(loc.id)}
                      title="Remover local salvo"
                      aria-label={`Remover ${loc.nome}`}
                      className="inline-flex min-h-8 items-center justify-center rounded-lg border border-[#cbd5e1] bg-white px-2 py-1 text-[#5a6270] transition hover:border-red-300 hover:text-red-600 dark:border-[#1e3a6e] dark:bg-[#0c1d3a] dark:text-[#94a3b8]"
                    >
                      <Trash2 size={13} strokeWidth={ICON_STROKE} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {adicionandoLocal && !disabled && (
          <div className="space-y-2.5 rounded-xl border border-[#bfdbfe] bg-[#f8fafc] p-3 dark:border-[#1e3a6e] dark:bg-[#07152e]">
            <div>
              <label
                htmlFor={`${idPrefixo}-novo-local-nome`}
                className="mb-1 block text-xs font-semibold text-[#1a1a2e] dark:text-[#f1f5f9]"
              >
                Nome do novo local *
              </label>
              <input
                id={`${idPrefixo}-novo-local-nome`}
                type="text"
                maxLength={160}
                placeholder="Ex.: Quadra da Vila - Rua B, 45"
                value={novoLocalNome}
                onChange={(e) => setNovoLocalNome(e.target.value)}
                className="w-full rounded-xl border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6] dark:border-[#1e3a6e] dark:bg-[#0b1f44] dark:text-[#f1f5f9]"
              />
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  setMapaDestino("novo_salvo");
                  setMapaAberto(true);
                }}
                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-3 py-2 text-xs font-bold text-[#0066e6] transition hover:bg-[#d6ebff]"
              >
                <MapPin size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
                {novoLocalUrl ? "Alterar no mapa" : "Apontar no mapa"}
              </button>
              <input
                type="url"
                maxLength={500}
                placeholder="Ou cole o link do Maps / Waze (opcional)"
                value={novoLocalUrl}
                onChange={(e) => {
                  setNovoLocalUrl(e.target.value);
                  setNovoLocalLat(null);
                  setNovoLocalLng(null);
                }}
                className="min-w-0 w-full flex-1 rounded-xl border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6] dark:border-[#1e3a6e] dark:bg-[#0b1f44] dark:text-[#f1f5f9]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setAdicionandoLocal(false);
                  setNovoLocalNome("");
                  setNovoLocalUrl("");
                  setNovoLocalLat(null);
                  setNovoLocalLng(null);
                }}
                className="min-h-9 rounded-xl border border-[#cbd5e1] px-3 py-1.5 text-xs font-semibold text-[#5a6270] hover:bg-white dark:border-[#1e3a6e] dark:text-[#94a3b8]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!novoLocalNome.trim()}
                onClick={adicionarLocalSalvo}
                className="min-h-9 rounded-xl bg-[#0066e6] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#0052bd] disabled:opacity-50"
              >
                Adicionar à lista
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );

  const blocoDadosFinanceiros = (
    <>
      <div className="sm:col-span-2">
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <span className="text-xs font-semibold text-[#1a1a2e]">
            Formas de pagamento (Taxa 0% no app) *
          </span>
          <span className="text-[11px] text-[#5a6270]">
            Manual ou no local
          </span>
        </div>
        <div className="divide-y divide-[#e2e8f0] overflow-hidden rounded-xl border border-[#e2e8f0] bg-[#f8fafc] dark:divide-[#1e3a6e] dark:border-[#1e3a6e] dark:bg-[#0b1e42]">
          {(
            [
              {
                id: "pix",
                label: "Pix manual",
                desc: "Com comprovante",
                taxa: "Taxa 0%",
              },
              {
                id: "dinheiro",
                label: "Dinheiro no local",
                desc: "Pago na hora",
                taxa: "Taxa 0%",
              },
              {
                id: "cartao",
                label: "Cartão no local",
                desc: "Pago na hora",
                taxa: "Taxa 0% no app",
              },
            ] as const
          ).map((op) => {
            const substituidoPorMp = op.id === "pix" && mpPixAtivo;
            const marcado = substituidoPorMp
              ? false
              : formasSelecionadas.includes(op.id);
            const unicaAtiva =
              !mpPixAtivo && marcado && formasSelecionadas.length === 1;
            const bloqueadoPorSistema = disabled || substituidoPorMp;
            const itemDesabilitado = bloqueadoPorSistema || unicaAtiva;

            function alternar() {
              if (itemDesabilitado) return;
              const proximas: FormaPagamentoGrupo[] = marcado
                ? formasSelecionadas.filter((f) => f !== op.id)
                : FORMAS_PAGAMENTO_ORDEM.filter(
                    (f) => f === op.id || formasSelecionadas.includes(f),
                  );
              atualizar("formas_pagamento_aceitas", proximas);
            }

            return (
              <label
                key={op.id}
                title={
                  unicaAtiva
                    ? "Pelo menos 1 forma de pagamento deve permanecer ativa"
                    : undefined
                }
                className={`flex items-center justify-between gap-3 px-3.5 py-2.5 transition ${
                  marcado
                    ? "bg-[#e8f4ff]/70 dark:bg-[#0d224a]"
                    : substituidoPorMp
                      ? "bg-[#f1f5f9]/70 dark:bg-[#081633]/70"
                      : "hover:bg-white/60 dark:hover:bg-[#0f2550]/60"
                } ${
                  bloqueadoPorSistema
                    ? "cursor-not-allowed opacity-65"
                    : unicaAtiva
                      ? "cursor-default"
                      : "cursor-pointer"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={marcado}
                    disabled={bloqueadoPorSistema}
                    aria-disabled={unicaAtiva || undefined}
                    onChange={alternar}
                    className="h-4 w-4 shrink-0 accent-[#0066e6]"
                  />
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
                      {op.label}
                    </span>
                    <span className="block text-[11px] text-[#5a6270] dark:text-[#9fb3d1]">
                      {substituidoPorMp
                        ? "Substituído pelo Pix automático (Mercado Pago)"
                        : unicaAtiva
                          ? `${op.desc} · Mínimo 1 ativa`
                          : op.desc}
                    </span>
                  </span>
                </span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    substituidoPorMp
                      ? "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                      : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                  }`}
                >
                  {substituidoPorMp ? "Desativado pelo MP" : op.taxa}
                </span>
              </label>
            );
          })}
        </div>
        {mpPixAtivo && (
          <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
            Com o <strong>Pix automático (Mercado Pago)</strong> ativo, o Pix
            manual fica desativado e os pagamentos Pix passam a ser confirmados
            direto pelo Mercado Pago (sem envio de comprovante manual).
          </p>
        )}
      </div>

      {!mpPixAtivo && formasSelecionadas.includes("pix") && (
        <div className="sm:col-span-2">
          <label
            htmlFor={`${idPrefixo}-chave-pix`}
            className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
          >
            Chave Pix (para Pix manual)
          </label>
          <input
            id={`${idPrefixo}-chave-pix`}
            type="text"
            maxLength={140}
            disabled={disabled}
            placeholder="CPF, CNPJ, telefone, e-mail ou chave aleatória"
            value={valores.chave_pix}
            onChange={(e) => atualizar("chave_pix", e.target.value)}
            className="w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20 disabled:bg-[#f1f5f9] disabled:text-[#5a6270]"
          />
        </div>
      )}

      {aceitaPix && (() => {
        const erroPix = erroCampo("hora_prazo_pagamento");
        return (
          <div className="min-w-0 sm:col-span-2">
            <label
              htmlFor={`${idPrefixo}-hora-prazo-pix`}
              className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
            >
              Horário de fechamento do Pix (dia do jogo)
            </label>
            <input
              id={`${idPrefixo}-hora-prazo-pix`}
              type="time"
              disabled={disabled}
              value={prazoPixAtual}
              onChange={(e) =>
                atualizar("hora_prazo_pagamento", e.target.value || "16:00")
              }
              className={`h-11 w-full rounded-xl border px-3.5 text-sm text-[#1a1a2e] outline-none transition focus:bg-white focus:ring-2 disabled:bg-[#f1f5f9] disabled:text-[#5a6270] sm:max-w-xs ${
                erroPix
                  ? "border-red-400 bg-red-50/60 focus:border-red-500 focus:ring-red-500/20"
                  : "border-[#cbd5e1] bg-[#f8fafc] focus:border-[#0066e6] focus:ring-[#0066e6]/20"
              }`}
            />
            {erroPix ? (
              textoAvisoAjusteSimultaneo ? (
                <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                  {textoAvisoAjusteSimultaneo}
                </p>
              ) : (
                <p className="mt-1 text-xs font-semibold text-red-600">
                  {erroPix}
                </p>
              )
            ) : (
              <p className="mt-1 text-xs text-[#5a6270]">
                Padrão: <strong>16:00</strong>. Titulares com Pix pendente
                após esse horário perdem a vaga automaticamente (antes do
                fechamento da lista às <strong>{horaFechamentoAtual}</strong>).
              </p>
            )}
          </div>
        );
      })()}

      {mercadoPagoSlot && (
        <div className="sm:col-span-2">{mercadoPagoSlot}</div>
      )}
    </>
  );

  const blocoTimesEVagas = (
    <div className="grid min-w-0 grid-cols-1 gap-3.5 sm:col-span-2 sm:grid-cols-2 lg:grid-cols-3">
      <div className="flex min-w-0 flex-col justify-start">
        <label
          htmlFor={`${idPrefixo}-quantidade-times`}
          className="mb-1 block text-xs font-semibold leading-4 text-[#1a1a2e] sm:flex sm:min-h-8 sm:items-end"
        >
          Quantidade de times
        </label>
        <select
          id={`${idPrefixo}-quantidade-times`}
          disabled={disabled}
          value={qtdTimes}
          onChange={(e) => {
            const novaQtd = Math.max(2, Math.min(4, Number(e.target.value) || 3));
            onChange({
              ...valores,
              quantidade_times: novaQtd,
              ...(novaQtd < 4 && valores.regra_empate === "saem_os_dois"
                ? { regra_empate: "sai_quem_estava_ganhando" }
                : {}),
            });
          }}
          className="h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20 disabled:bg-[#f1f5f9] disabled:text-[#5a6270]"
        >
          <option value={2}>2 times (A e B)</option>
          <option value={3}>3 times (A, B e C — padrão)</option>
          <option value={4}>4 times (A, B, C e D)</option>
        </select>
      </div>

      <div className="flex min-w-0 flex-col justify-start">
        <label
          htmlFor={`${idPrefixo}-jogadores-linha`}
          className="mb-1 block text-xs font-semibold leading-4 text-[#1a1a2e] sm:flex sm:min-h-8 sm:items-end"
        >
          Formação por time ({qtdTimes} times: {letrasLabel})
        </label>
        <select
          id={`${idPrefixo}-jogadores-linha`}
          disabled={disabled}
          value={valores.jogadores_linha_por_time ?? 4}
          onChange={(e) =>
            atualizar(
              "jogadores_linha_por_time",
              Math.max(3, Math.min(10, Number(e.target.value) || 4)),
            )
          }
          className="h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20 disabled:bg-[#f1f5f9] disabled:text-[#5a6270]"
        >
          {(() => {
            const opcoesBase = [
              { linha: 4, label: "1 gol + 4 linha (5 por time): futsal 5×5" },
              { linha: 5, label: "1 gol + 5 linha (6 por time): society 6×6" },
              { linha: 6, label: "1 gol + 6 linha (7 por time): society 7×7" },
              {
                linha: 10,
                label: "1 gol + 10 linha (11 por time): futebol de campo oficial",
              },
            ];
            const valorAtual = valores.jogadores_linha_por_time ?? 4;
            const temAtual = opcoesBase.some((o) => o.linha === valorAtual);
            const opcoes = temAtual
              ? opcoesBase
              : [
                  ...opcoesBase,
                  {
                    linha: valorAtual,
                    label: `1 gol + ${valorAtual} linha (${valorAtual + 1} por time)`,
                  },
                ];
            return opcoes.map((o) => (
              <option key={o.linha} value={o.linha}>
                {o.label}
              </option>
            ));
          })()}
        </select>
      </div>

      <div className="flex min-w-0 flex-col justify-start">
        <label
          htmlFor={`${idPrefixo}-vagas-suplentes`}
          className="mb-1 block text-xs font-semibold leading-4 text-[#1a1a2e] sm:flex sm:min-h-8 sm:items-end"
        >
          Vagas na fila de suplentes (0 = fechada)
        </label>
        <CampoNumeroEditavel
          id={`${idPrefixo}-vagas-suplentes`}
          valor={suplentesAtual}
          padrao={5}
          min={0}
          max={15}
          disabled={disabled}
          onChangeNumero={(n) => atualizar("vagas_suplentes", n)}
        />
        <p className="mt-1 text-xs text-[#5a6270]">
          Total da lista:{" "}
          <strong>
            {qtdTimes} times ({titularesAtual} titulares) +{" "}
            {suplentesAtual === 0
              ? "fila de suplentes fechada"
              : `${suplentesAtual} suplentes`}{" "}
            = {titularesAtual + suplentesAtual} vagas
          </strong>
        </p>
      </div>
    </div>
  );

  const blocoAberturaESorteio = (
    <>
      <div className="grid min-w-0 grid-cols-1 gap-3.5 sm:col-span-2 sm:grid-cols-2 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col justify-start">
          <label
            htmlFor={`${idPrefixo}-dias-abertura`}
            className="mb-1 block text-xs font-semibold leading-4 text-[#1a1a2e] sm:flex sm:min-h-8 sm:items-end"
          >
            Dias para liberar a lista
          </label>
          <select
            id={`${idPrefixo}-dias-abertura`}
            disabled={disabled}
            value={valores.dias_abertura_lista ?? 3}
            onChange={(e) =>
              atualizar(
                "dias_abertura_lista",
                Math.max(3, Math.min(7, Number(e.target.value) || 3)),
              )
            }
            className="h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20 disabled:bg-[#f1f5f9] disabled:text-[#5a6270]"
          >
            {[3, 4, 5, 6, 7].map((dias) => {
              const diaJogoBase = valores.dia_jogo ?? 1;
              const diaAberturaIdx = (((diaJogoBase - dias) % 7) + 7) % 7;
              const diaAberturaNome = formatarDiaSemana(diaAberturaIdx) ?? "";
              return (
                <option key={dias} value={dias}>
                  {dias} dias - {diaAberturaNome}
                  {dias === 3 ? " (padrão)" : ""}
                </option>
              );
            })}
          </select>
          <p className="mt-1 text-xs text-[#5a6270]">
            Define quantos dias antes do jogo a lista abre automaticamente às{" "}
            <strong>11:00</strong>.
          </p>
        </div>

        <div className="flex min-w-0 flex-col justify-start">
          <label
            htmlFor={`${idPrefixo}-hora-fechamento`}
            className="mb-1 block text-xs font-semibold leading-4 text-[#1a1a2e] sm:flex sm:min-h-8 sm:items-end"
          >
            Fechamento da lista (dia do jogo)
          </label>
          <input
            id={`${idPrefixo}-hora-fechamento`}
            type="time"
            disabled={disabled}
            value={horaFechamentoAtual}
            onChange={(e) =>
              atualizar("hora_fechamento_lista", e.target.value || "16:30")
            }
            className={`h-11 w-full rounded-xl border px-3.5 text-sm text-[#1a1a2e] outline-none transition focus:bg-white focus:ring-2 disabled:bg-[#f1f5f9] disabled:text-[#5a6270] ${
              erroCampo("hora_fechamento_lista")
                ? "border-red-400 bg-red-50/60 focus:border-red-500 focus:ring-red-500/20"
                : "border-[#cbd5e1] bg-[#f8fafc] focus:border-[#0066e6] focus:ring-[#0066e6]/20"
            }`}
          />
          <p className="mt-1 text-xs text-[#5a6270]">
            Padrão: <strong>16:30</strong>. Nesse horário a lista fecha
            automaticamente para novas inscrições.
          </p>
          {erroCampo("hora_fechamento_lista") && (
            textoAvisoAjusteSimultaneo ? (
              <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                {textoAvisoAjusteSimultaneo}
              </p>
            ) : (
              <p className="mt-1 text-xs font-semibold text-red-600">
                {erroCampo("hora_fechamento_lista")}
              </p>
            )
          )}
        </div>

        <div className="flex min-w-0 flex-col justify-start">
          <label
            htmlFor={`${idPrefixo}-hora-sorteio`}
            className="mb-1 block text-xs font-semibold leading-4 text-[#1a1a2e] sm:flex sm:min-h-8 sm:items-end"
          >
            Horário do sorteio automático (dia do jogo)
          </label>
          <input
            id={`${idPrefixo}-hora-sorteio`}
            type="time"
            disabled={disabled}
            value={valores.hora_sorteio || "16:30"}
            onChange={(e) =>
              atualizar("hora_sorteio", e.target.value || "16:30")
            }
            className={`h-11 w-full rounded-xl border px-3.5 text-sm text-[#1a1a2e] outline-none transition focus:bg-white focus:ring-2 disabled:bg-[#f1f5f9] disabled:text-[#5a6270] ${
              erroCampo("hora_sorteio")
                ? "border-red-400 bg-red-50/60 focus:border-red-500 focus:ring-red-500/20"
                : "border-[#cbd5e1] bg-[#f8fafc] focus:border-[#0066e6] focus:ring-[#0066e6]/20"
            }`}
          />
          <p className="mt-1 text-xs text-[#5a6270]">
            Padrão: <strong>16:30</strong>. Antes desse horário o sorteio
            automático fica bloqueado; ao iniciar, aguarda aprovação de ADM ou
            FISCAL.
          </p>
          {erroCampo("hora_sorteio") && (
            textoAvisoAjusteSimultaneo ? (
              <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                {textoAvisoAjusteSimultaneo}
              </p>
            ) : (
              <p className="mt-1 text-xs font-semibold text-red-600">
                {erroCampo("hora_sorteio")}
              </p>
            )
          )}
        </div>

        {secao === "lista" && aceitaPix && (() => {
          const erroPixLista = erroCampo("hora_prazo_pagamento");
          return (
            <div className="flex min-w-0 flex-col justify-start">
              <label
                htmlFor={`${idPrefixo}-hora-prazo-pix-lista`}
                className="mb-1 block text-xs font-semibold leading-4 text-[#1a1a2e] sm:flex sm:min-h-8 sm:items-end"
              >
                Fechamento do Pix (dia do jogo)
              </label>
              <input
                id={`${idPrefixo}-hora-prazo-pix-lista`}
                type="time"
                disabled={disabled}
                value={prazoPixAtual}
                onChange={(e) =>
                  atualizar("hora_prazo_pagamento", e.target.value || "16:00")
                }
                className={`h-11 w-full rounded-xl border px-3.5 text-sm text-[#1a1a2e] outline-none transition focus:bg-white focus:ring-2 disabled:bg-[#f1f5f9] disabled:text-[#5a6270] ${
                  erroPixLista
                    ? "border-red-400 bg-red-50/60 focus:border-red-500 focus:ring-red-500/20"
                    : "border-[#cbd5e1] bg-[#f8fafc] focus:border-[#0066e6] focus:ring-[#0066e6]/20"
                }`}
              />
              <p className="mt-1 text-xs text-[#5a6270]">
                Padrão: <strong>16:00</strong>. Titulares com Pix pendente
                após esse horário perdem a vaga automaticamente.
              </p>
              {erroPixLista && (
                textoAvisoAjusteSimultaneo ? (
                  <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                    {textoAvisoAjusteSimultaneo}
                  </p>
                ) : (
                  <p className="mt-1 text-xs font-semibold text-red-600">
                    {erroPixLista}
                  </p>
                )
              )}
            </div>
          );
        })()}
      </div>

      <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3.5 py-2.5 text-xs text-[#5a6270] sm:col-span-2">
        <span className="font-semibold text-[#1a1a2e]">
          Ordem no dia do jogo:
        </span>{" "}
        {aceitaPix && (
          <>
            Pix até <strong>{prazoPixAtual}</strong>
            {" → "}
          </>
        )}
        Fecha lista <strong>{horaFechamentoAtual}</strong>
        {" → "}Sorteio <strong>{valores.hora_sorteio || "16:30"}</strong>
        {valores.hora_jogo ? (
          <>
            {" → "}Jogo <strong>{valores.hora_jogo}</strong>
          </>
        ) : null}
      </div>
    </>
  );

  const badgeAjustes = "5 itens";
  const badgeLocal = "2 itens";
  const badgeFinanceiro = aceitaPix
    ? mpPixAtivo
      ? "2 itens"
      : "3 itens"
    : "1 item";
  const badgeTimes = "3 itens";
  const badgeHorariosLista = secao === "lista" && aceitaPix ? "4 itens" : "3 itens";
  const badgePartida = "4 itens";

  const blocoRegrasPartida = (
    <>
      <div className="flex flex-col justify-end">
        <label
          htmlFor={`${idPrefixo}-tempo-partida`}
          className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
        >
          Tempo de partida (min)
        </label>
        <CampoNumeroEditavel
          id={`${idPrefixo}-tempo-partida`}
          valor={valores.tempo_partida_minutos ?? 10}
          padrao={10}
          min={1}
          max={60}
          disabled={disabled}
          onChangeNumero={(n) => atualizar("tempo_partida_minutos", n)}
        />
      </div>

      <div className="flex flex-col justify-end">
        <label
          htmlFor={`${idPrefixo}-limite-gols`}
          className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
        >
          Limite de gols (vazio = só tempo)
        </label>
        <input
          id={`${idPrefixo}-limite-gols`}
          type="number"
          min={0}
          max={20}
          disabled={disabled}
          placeholder="Ex.: 2"
          value={valores.limite_gols ?? ""}
          onChange={(e) =>
            atualizar(
              "limite_gols",
              e.target.value === "" || Number(e.target.value) <= 0
                ? null
                : Math.min(20, Number(e.target.value)),
            )
          }
          className="h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20 disabled:bg-[#f1f5f9] disabled:text-[#5a6270]"
        />
      </div>

      <div className="sm:col-span-2">
        <label
          htmlFor={`${idPrefixo}-regra-empate`}
          className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
        >
          Em caso de empate na partida
        </label>
        <select
          id={`${idPrefixo}-regra-empate`}
          disabled={disabled}
          value={
            (valores.quantidade_times ?? 3) < 4 &&
            valores.regra_empate === "saem_os_dois"
              ? "sai_quem_estava_ganhando"
              : (valores.regra_empate ?? "sai_quem_estava_ganhando")
          }
          onChange={(e) =>
            atualizar(
              "regra_empate",
              e.target.value as
                | "sai_quem_estava_ganhando"
                | "sai_quem_entrou_por_ultimo"
                | "saem_os_dois"
                | "manual",
            )
          }
          className="w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20 disabled:bg-[#f1f5f9] disabled:text-[#5a6270]"
        >
          <option value="sai_quem_estava_ganhando">
            Quem estava ganhando (defensor) sai — desafiante fica
          </option>
          <option value="sai_quem_entrou_por_ultimo">
            Quem entrou por último sai — defensor fica
          </option>
          {(valores.quantidade_times ?? 3) === 4 && (
            <option value="saem_os_dois">
              Saem os 2 times — entram os 2 de fora (4 times)
            </option>
          )}
          <option value="manual">
            FISCAL / ADM escolhe manualmente quem sai
          </option>
        </select>
      </div>

      <div className="sm:col-span-2">
        <label
          htmlFor={`${idPrefixo}-ordem-inicio`}
          className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
        >
          Ordem da 1ª partida do dia
        </label>
        <select
          id={`${idPrefixo}-ordem-inicio`}
          disabled={disabled}
          value={valores.ordem_inicio_partidas ?? "sequencial"}
          onChange={(e) =>
            atualizar(
              "ordem_inicio_partidas",
              e.target.value as "sequencial" | "aleatorio",
            )
          }
          className="w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20 disabled:bg-[#f1f5f9] disabled:text-[#5a6270]"
        >
          <option value="sequencial">
            Sequencial — sempre iniciar Time A × Time B
          </option>
          <option value="aleatorio">
            Aleatório — sortear o 1º confronto entre A, B e C
          </option>
        </select>
      </div>
    </>
  );

  return (
    <>
      {secao === "dados" ? (
        <div className="space-y-2.5">
          <AcordeaoConfig
            titulo="Ajustes do grupo"
            badge={badgeAjustes}
            aberto={estaAberto("ajustes")}
            onToggle={() => alternarAcordeao("ajustes")}
            alertaErro={Boolean(
              erroCampo("hora_jogo") || erroCampo("hora_fim_jogo"),
            )}
          >
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {blocoAjustesGrupo}
            </div>
          </AcordeaoConfig>

          <AcordeaoConfig
            titulo="Local de jogos"
            badge={badgeLocal}
            aberto={estaAberto("local")}
            onToggle={() => alternarAcordeao("local")}
          >
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {blocoLocalJogos}
            </div>
          </AcordeaoConfig>
        </div>
      ) : secao === "financeiro" ? (
        <div className="space-y-2.5">
          <AcordeaoConfig
            titulo="Pix e formas de pagamento"
            badge={badgeFinanceiro}
            aberto={estaAberto("pagamento")}
            onToggle={() => alternarAcordeao("pagamento")}
            alertaErro={Boolean(erroCampo("hora_prazo_pagamento"))}
          >
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {blocoDadosFinanceiros}
            </div>
          </AcordeaoConfig>

          <AcordeaoConfig
            titulo="Mensalistas (Mensalidade)"
            badge={valores.mensalidade_ativa ? "Ativo" : "Desativado"}
            aberto={estaAberto("mensalistas")}
            onToggle={() => alternarAcordeao("mensalistas")}
          >
            <div className="space-y-3">
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3.5 py-2.5 text-xs dark:border-[#1c3259] dark:bg-[#07152e]">
                <div>
                  <span className="block font-semibold text-[#1a1a2e] dark:text-[#f1f5f9]">
                    Habilitar mensalistas no grupo
                  </span>
                  <span className="text-[11px] text-[#5a6270] dark:text-[#94a3b8]">
                    Separa membros entre Mensalistas e Avulsos e controla o pagamento mensal.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(valores.mensalidade_ativa)}
                  disabled={disabled}
                  onChange={(e) =>
                    atualizar("mensalidade_ativa", e.target.checked)
                  }
                  className="h-4 w-4 rounded border-[#cbd5e1] accent-[#0066e6]"
                />
              </label>

              {valores.mensalidade_ativa && (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor={`${idPrefixo}-valor-mensalidade`}
                      className="mb-1 block text-xs font-semibold text-[#1a1a2e] dark:text-[#f1f5f9]"
                    >
                      Valor da mensalidade (R$)
                    </label>
                    <input
                      id={`${idPrefixo}-valor-mensalidade`}
                      type="number"
                      min={0}
                      max={2000}
                      step="0.01"
                      inputMode="decimal"
                      disabled={disabled}
                      value={
                        valores.valor_mensalidade !== null &&
                        valores.valor_mensalidade !== undefined
                          ? String(valores.valor_mensalidade)
                          : ""
                      }
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        if (!raw) {
                          atualizar("valor_mensalidade", null);
                          return;
                        }
                        const num = Number(raw);
                        if (Number.isFinite(num) && num >= 0 && num <= 2000) {
                          atualizar("valor_mensalidade", num);
                        }
                      }}
                      placeholder="Ex.: 50.00"
                      className="min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 py-2 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#f1f5f9]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`${idPrefixo}-dia-vencimento`}
                      className="mb-1 block text-xs font-semibold text-[#1a1a2e] dark:text-[#f1f5f9]"
                    >
                      Dia de vencimento no mês
                    </label>
                    <CampoNumeroEditavel
                      id={`${idPrefixo}-dia-vencimento`}
                      valor={valores.dia_vencimento_mensalidade ?? 10}
                      padrao={10}
                      min={1}
                      max={28}
                      disabled={disabled}
                      onChangeNumero={(n) =>
                        atualizar("dia_vencimento_mensalidade", n)
                      }
                    />
                    <p className="mt-1 text-[11px] text-[#5a6270] dark:text-[#94a3b8]">
                      Após esse dia, mensalista em aberto precisa quitar o mês ou optar pelo avulso.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </AcordeaoConfig>
        </div>
      ) : secao === "lista" ? (
        <div className="space-y-2.5">
          {podeEditarLista && (
            <>
              <AcordeaoConfig
                titulo="Times, formação e vagas"
                badge={badgeTimes}
                aberto={estaAberto("times")}
                onToggle={() => alternarAcordeao("times")}
              >
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {blocoTimesEVagas}
                </div>
              </AcordeaoConfig>

              <AcordeaoConfig
                titulo="Abertura, fechamento e sorteio"
                badge={badgeHorariosLista}
                aberto={estaAberto("horarios")}
                onToggle={() => alternarAcordeao("horarios")}
                alertaErro={Boolean(
                  erroCampo("hora_fechamento_lista") ||
                    erroCampo("hora_sorteio") ||
                    (aceitaPix && erroCampo("hora_prazo_pagamento")),
                )}
              >
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {blocoAberturaESorteio}
                </div>
              </AcordeaoConfig>
            </>
          )}

          {suplentesSlot}

          {podeEditarPartida && (
            <AcordeaoConfig
              titulo="Regras da partida"
              badge={badgePartida}
              aberto={estaAberto("partida")}
              onToggle={() => alternarAcordeao("partida")}
              alertaErro={partidaEmAndamento}
            >
              <div className="space-y-3.5">
                {partidaEmAndamento && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
                    Há uma partida ocorrendo agora neste grupo. Alterações nas
                    regras abaixo valem somente a partir da{" "}
                    <strong>próxima partida</strong>.
                  </div>
                )}
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {blocoRegrasPartida}
                </div>
              </div>
            </AcordeaoConfig>
          )}
        </div>
      ) : (
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        {mostrarDados && (
          <>
            {blocoAjustesGrupo}
            {blocoLocalJogos}
          </>
        )}
        {mostrarFinanceiro && blocoDadosFinanceiros}
        {mostrarLista && (
          <>
            {blocoTimesEVagas}
            {blocoAberturaESorteio}
          </>
        )}

        {mostrarPartida && blocoRegrasPartida}
      </div>
      )}

      {mostrarDados && mapaAberto && (
        <MapaLocalizadorModal
          aberto={mapaAberto}
          latInicial={
            mapaDestino === "novo_salvo" ? novoLocalLat : valores.local_lat
          }
          lngInicial={
            mapaDestino === "novo_salvo" ? novoLocalLng : valores.local_lng
          }
          localNomeAtual={
            mapaDestino === "novo_salvo" ? novoLocalNome : valores.local_nome
          }
          localUrlAtual={
            mapaDestino === "novo_salvo" ? novoLocalUrl : valores.local_url
          }
          onFechar={() => setMapaAberto(false)}
          onConfirmar={aoConfirmarMapa}
        />
      )}
    </>
  );
}
