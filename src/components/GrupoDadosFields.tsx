"use client";

import { useState } from "react";
import { MapPin } from "lucide-react";
import { MapaLinksIcones } from "@/src/components/MapaLinksIcones";
import { DIAS_SEMANA, type GrupoConfigDados } from "@/src/schemas/grupos";
import {
  MapaLocalizadorModal,
  type LocalizacaoSelecionada,
} from "@/src/components/MapaLocalizadorModal";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";

export interface GrupoFormValores extends GrupoConfigDados {
  nome: string;
}

export const GRUPO_FORM_INICIAL: GrupoFormValores = {
  nome: "",
  chave_pix: "",
  dia_jogo: null,
  hora_jogo: "",
  local_nome: "",
  local_url: "",
  local_lat: null,
  local_lng: null,
  jogadores_linha_por_time: 4,
  vagas_suplentes: 5,
};

interface GrupoDadosFieldsProps {
  valores: GrupoFormValores;
  onChange: (proximos: GrupoFormValores) => void;
  disabled?: boolean;
  idPrefixo: string;
}

export function GrupoDadosFields({
  valores,
  onChange,
  disabled = false,
  idPrefixo,
}: GrupoDadosFieldsProps) {
  const [mapaAberto, setMapaAberto] = useState(false);

  function atualizar<K extends keyof GrupoFormValores>(
    campo: K,
    valor: GrupoFormValores[K],
  ) {
    onChange({ ...valores, [campo]: valor });
  }

  function aoConfirmarMapa(dados: LocalizacaoSelecionada) {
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

  function limparLocalizacao() {
    onChange({
      ...valores,
      local_url: "",
      local_lat: null,
      local_lng: null,
    });
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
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

        <div className="sm:col-span-2">
          <label
            htmlFor={`${idPrefixo}-chave-pix`}
            className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
          >
            Chave Pix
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

        <div>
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

        <div>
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
            className="w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20 disabled:bg-[#f1f5f9] disabled:text-[#5a6270]"
          />
        </div>

        <div className="sm:col-span-2">
          <label
            htmlFor={`${idPrefixo}-local-nome`}
            className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
          >
            Local do jogo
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
              onClick={() => setMapaAberto(true)}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-4 py-2.5 text-xs font-bold text-[#0066e6] transition hover:bg-[#d6ebff] disabled:opacity-50"
            >
              <MapPin size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} aria-hidden="true" />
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

        <div className="flex flex-col justify-end">
          <label
            htmlFor={`${idPrefixo}-jogadores-linha`}
            className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
          >
            Formação por time (3 times: A, B e C)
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
            {[3, 4, 5, 6, 7, 8, 9, 10].map((linha) => {
              const porTime = linha + 1;
              const titulares = porTime * 3;
              return (
                <option key={linha} value={linha}>
                  1 gol + {linha} linha ({porTime}/time · {titulares} tit.)
                </option>
              );
            })}
          </select>
        </div>

        <div className="flex flex-col justify-end">
          <label
            htmlFor={`${idPrefixo}-vagas-suplentes`}
            className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
          >
            Vagas na fila de suplentes
          </label>
          <input
            id={`${idPrefixo}-vagas-suplentes`}
            type="number"
            min={0}
            max={15}
            disabled={disabled}
            value={valores.vagas_suplentes ?? 5}
            onChange={(e) =>
              atualizar(
                "vagas_suplentes",
                Math.max(0, Math.min(15, Number(e.target.value) || 0)),
              )
            }
            className="h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20 disabled:bg-[#f1f5f9] disabled:text-[#5a6270]"
          />
          <p className="mt-1 text-xs text-[#5a6270]">
            Total da lista:{" "}
            <strong>
              {((valores.jogadores_linha_por_time ?? 4) + 1) * 3} titulares +{" "}
              {valores.vagas_suplentes ?? 5} suplentes ={" "}
              {((valores.jogadores_linha_por_time ?? 4) + 1) * 3 +
                (valores.vagas_suplentes ?? 5)}{" "}
              vagas
            </strong>
          </p>
        </div>

        <div className="flex flex-col justify-end">
          <label
            htmlFor={`${idPrefixo}-tempo-partida`}
            className="mb-1 block text-xs font-semibold text-[#1a1a2e]"
          >
            Tempo de partida (min)
          </label>
          <input
            id={`${idPrefixo}-tempo-partida`}
            type="number"
            min={1}
            max={60}
            disabled={disabled}
            value={valores.tempo_partida_minutos ?? 10}
            onChange={(e) =>
              atualizar(
                "tempo_partida_minutos",
                Math.max(1, Math.min(60, Number(e.target.value) || 10)),
              )
            }
            className="h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white focus:ring-2 focus:ring-[#0066e6]/20 disabled:bg-[#f1f5f9] disabled:text-[#5a6270]"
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
            value={valores.regra_empate ?? "sai_quem_estava_ganhando"}
            onChange={(e) =>
              atualizar(
                "regra_empate",
                e.target.value as
                  | "sai_quem_estava_ganhando"
                  | "sai_quem_entrou_por_ultimo"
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
            <option value="manual">
              FISCAL / ADM escolhe manualmente quem sai
            </option>
          </select>
        </div>
      </div>

      {mapaAberto && (
        <MapaLocalizadorModal
          aberto={mapaAberto}
          latInicial={valores.local_lat}
          lngInicial={valores.local_lng}
          localNomeAtual={valores.local_nome}
          localUrlAtual={valores.local_url}
          onFechar={() => setMapaAberto(false)}
          onConfirmar={aoConfirmarMapa}
        />
      )}
    </>
  );
}
