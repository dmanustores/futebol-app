"use client";

import { useState } from "react";
import { DIAS_SEMANA, type GrupoConfigDados } from "@/src/schemas/grupos";
import {
  MapaLocalizadorModal,
  type LocalizacaoSelecionada,
} from "@/src/components/MapaLocalizadorModal";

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
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label
            htmlFor={`${idPrefixo}-nome`}
            className="mb-1 block text-xs font-medium text-zinc-700"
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
            className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-emerald-600 disabled:bg-zinc-50 disabled:text-zinc-500"
          />
        </div>

        <div className="sm:col-span-2">
          <label
            htmlFor={`${idPrefixo}-chave-pix`}
            className="mb-1 block text-xs font-medium text-zinc-700"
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
            className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-emerald-600 disabled:bg-zinc-50 disabled:text-zinc-500"
          />
        </div>

        <div>
          <label
            htmlFor={`${idPrefixo}-dia-jogo`}
            className="mb-1 block text-xs font-medium text-zinc-700"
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
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-600 disabled:bg-zinc-50 disabled:text-zinc-500"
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
            className="mb-1 block text-xs font-medium text-zinc-700"
          >
            Hora do jogo
          </label>
          <input
            id={`${idPrefixo}-hora-jogo`}
            type="time"
            disabled={disabled}
            value={valores.hora_jogo}
            onChange={(e) => atualizar("hora_jogo", e.target.value)}
            className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-emerald-600 disabled:bg-zinc-50 disabled:text-zinc-500"
          />
        </div>

        <div className="sm:col-span-2">
          <label
            htmlFor={`${idPrefixo}-local-nome`}
            className="mb-1 block text-xs font-medium text-zinc-700"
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
            className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-emerald-600 disabled:bg-zinc-50 disabled:text-zinc-500"
          />
        </div>

        <div className="sm:col-span-2">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor={`${idPrefixo}-local-url`}
              className="block text-xs font-medium text-zinc-700"
            >
              Localização (Google Maps)
            </label>
            {valores.local_url && (
              <div className="flex items-center gap-3 text-xs">
                <a
                  href={valores.local_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-emerald-700 hover:underline"
                >
                  Abrir no Google Maps ↗
                </a>
                {!disabled && (
                  <button
                    type="button"
                    onClick={limparLocalizacao}
                    className="text-zinc-500 hover:text-red-600 hover:underline"
                  >
                    Remover
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={disabled}
              onClick={() => setMapaAberto(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
            >
              <span aria-hidden="true">📍</span>
              {valores.local_url ? "Alterar no mapa" : "Apontar no mapa"}
            </button>

            <input
              id={`${idPrefixo}-local-url`}
              type="url"
              maxLength={500}
              disabled={disabled}
              placeholder="Ou cole um link do Google Maps / Waze (opcional)"
              value={valores.local_url}
              onChange={(e) =>
                onChange({
                  ...valores,
                  local_url: e.target.value,
                  local_lat: null,
                  local_lng: null,
                })
              }
              className="min-w-[220px] flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-emerald-600 disabled:bg-zinc-50 disabled:text-zinc-500"
            />
          </div>

          {valores.local_lat !== null && valores.local_lng !== null && (
            <p className="mt-1 text-[11px] text-emerald-700">
              Ponto salvo no mapa ({valores.local_lat.toFixed(5)},{" "}
              {valores.local_lng.toFixed(5)}) — abre direto no Google Maps.
            </p>
          )}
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
