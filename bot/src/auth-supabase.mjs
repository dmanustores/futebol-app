import { BufferJSON, initAuthCreds, proto } from "@whiskeysockets/baileys";

const TABELA = "whatsapp_bot_sessoes";

function serializar(valor) {
  return JSON.parse(JSON.stringify(valor, BufferJSON.replacer));
}

function desserializar(dados) {
  return JSON.parse(JSON.stringify(dados), BufferJSON.reviver);
}

/**
 * Adaptador de estado de autenticação do Baileys salvo no Supabase.
 * Mantém cache em memória para leituras rápidas e persiste alterações no banco.
 */
export async function useSupabaseAuthState(supabase, instancia = "principal") {
  const { data: linhas, error } = await supabase
    .from(TABELA)
    .select("chave, dados")
    .eq("instancia", instancia);

  if (error) {
    throw new Error(
      `Falha ao carregar sessão do WhatsApp no Supabase (${TABELA}): ${error.message}`,
    );
  }

  const cache = new Map();
  for (const linha of linhas ?? []) {
    cache.set(linha.chave, desserializar(linha.dados));
  }

  const creds = cache.get("creds") || initAuthCreds();

  async function salvarChave(chave, valor) {
    cache.set(chave, valor);
    const { error: erroUpsert } = await supabase.from(TABELA).upsert(
      {
        instancia,
        chave,
        dados: serializar(valor),
        atualizado_em: new Date().toISOString(),
      },
      { onConflict: "instancia,chave" },
    );
    if (erroUpsert) {
      console.error(`Erro ao salvar chave ${chave} no Supabase:`, erroUpsert.message);
    }
  }

  async function removerChaves(chaves) {
    if (chaves.length === 0) return;
    for (const c of chaves) cache.delete(c);
    const { error: erroDel } = await supabase
      .from(TABELA)
      .delete()
      .eq("instancia", instancia)
      .in("chave", chaves);
    if (erroDel) {
      console.error("Erro ao remover chaves no Supabase:", erroDel.message);
    }
  }

  return {
    state: {
      creds,
      keys: {
        get: async (type, ids) => {
          const resultado = {};
          for (const id of ids) {
            const chave = `${type}-${id}`;
            let valor = cache.get(chave) ?? null;
            if (type === "app-state-sync-key" && valor) {
              valor = proto.Message.AppStateSyncKeyData.fromObject(valor);
            }
            resultado[id] = valor;
          }
          return resultado;
        },
        set: async (data) => {
          const paraSalvar = [];
          const paraRemover = [];
          const agoraIso = new Date().toISOString();

          for (const categoria of Object.keys(data)) {
            const mapa = data[categoria];
            for (const id of Object.keys(mapa)) {
              const valor = mapa[id];
              const chave = `${categoria}-${id}`;
              if (valor) {
                cache.set(chave, valor);
                paraSalvar.push({
                  instancia,
                  chave,
                  dados: serializar(valor),
                  atualizado_em: agoraIso,
                });
              } else {
                paraRemover.push(chave);
              }
            }
          }

          if (paraSalvar.length > 0) {
            const { error: erroUpsert } = await supabase
              .from(TABELA)
              .upsert(paraSalvar, { onConflict: "instancia,chave" });
            if (erroUpsert) {
              console.error("Erro ao salvar lote de chaves no Supabase:", erroUpsert.message);
            }
          }

          if (paraRemover.length > 0) {
            await removerChaves(paraRemover);
          }
        },
      },
    },
    saveCreds: async () => {
      await salvarChave("creds", creds);
    },
    limparSessao: async () => {
      cache.clear();
      await supabase.from(TABELA).delete().eq("instancia", instancia);
    },
  };
}
