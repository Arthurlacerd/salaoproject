// 11.5.1 — CATÁLOGO CENTRAL das configurações que JÁ EXISTEM (store "config", chave/valor em texto). Toda configuração
// gravada é tratada como dado NÃO confiável (IndexedDB, .salaobackup, versões antigas, alterações fora da interface):
// é validada aqui na leitura (config()), na gravação (definirConfig) e na restauração. Valor inválido nunca chega a quem
// consome: vira o padrão seguro (ou, nas chaves técnicas sem padrão, fica ausente). Só chaves do catálogo são consumidas.
// Este NÃO é o catálogo da Configurações 2.0: nenhuma configuração nova é criada aqui.
//
// escopo: "salao" = configuração do salão (vai no backup e é restaurada)
//         "local" = técnica, deste aparelho (não vai no backup; ver backup.js › LOCAIS)

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const COR = /^#[0-9a-f]{6}$/i; // o mesmo formato que o <input type="color"> grava e que a tela já exigia
const texto = (v) => typeof v === "string";
const jsonLista = (v) => { if (!texto(v) || v.length > 200000) return false; try { return Array.isArray(JSON.parse(v)); } catch (_) { return false; } };

export const CATALOGO = {
  nome_sistema: { tipo: "texto", padrao: "Salão.gestão", escopo: "salao", valido: (v) => texto(v) && v.trim().length > 0 && v.length <= 40 },
  cor_principal: { tipo: "cor", padrao: "#a85e70", escopo: "salao", valido: (v) => texto(v) && COR.test(v) },
  cor_fundo: { tipo: "cor", padrao: "#f7efe4", escopo: "salao", valido: (v) => texto(v) && COR.test(v) },
  tema: { tipo: "enum", padrao: "claro", escopo: "salao", valido: (v) => v === "claro" || v === "escuro" },
  agenda_inicio: { tipo: "hora", padrao: "08:00", escopo: "salao", valido: (v) => texto(v) && HORA.test(v) },
  agenda_fim: { tipo: "hora", padrao: "19:00", escopo: "salao", valido: (v) => texto(v) && HORA.test(v) },
  // vazio = desativado (a tela da 11.5 permitia gravar o campo vazio; quem lê faz +v || 0)
  bloqueio_minutos: { tipo: "inteiro", padrao: "30", escopo: "salao", valido: (v) => texto(v) && /^\d{0,3}$/.test(v) && +v <= 720 },
  backup_automatico: { tipo: "booleano", padrao: "1", escopo: "salao", valido: (v) => v === "0" || v === "1" },
  backup_antes_atualizar: { tipo: "booleano", padrao: "1", escopo: "salao", valido: (v) => v === "0" || v === "1" },
  // técnicas (deste aparelho): sem padrão — inválida = ausente, e quem lê já trata a ausência
  schema_versao: { tipo: "inteiro", padrao: undefined, escopo: "local", valido: (v) => texto(v) && /^\d{1,4}$/.test(v) },
  historico_migracoes: { tipo: "json", padrao: undefined, escopo: "local", valido: jsonLista },
  historico_versoes: { tipo: "json", padrao: undefined, escopo: "local", valido: jsonLista },
  ultima_verificacao_atualizacao: { tipo: "texto", padrao: undefined, escopo: "local", valido: (v) => texto(v) && v.length <= 40 && !/[<>"'&]/.test(v) },
};
export const PADROES = Object.fromEntries(Object.entries(CATALOGO).filter(([, d]) => d.padrao !== undefined).map(([k, d]) => [k, d.padrao]));

/** O valor gravado é aceitável para esta chave? Chave fora do catálogo: nunca. */
export function valorValido(chave, valor) {
  const d = Object.prototype.hasOwnProperty.call(CATALOGO, chave) ? CATALOGO[chave] : null;
  if (!d) return false;
  try { return d.valido(valor) === true; } catch (_) { return false; }
}

/** Linhas da store ({chave, valor}) → configuração segura. Uma passada, sem leitura extra. Só chaves do catálogo.
 *  Devolve também as chaves cujo valor gravado foi recusado (para o Diagnóstico), nunca os valores. */
export function resolver(linhas) {
  const c = { ...PADROES }, invalidas = [];
  for (const l of Array.isArray(linhas) ? linhas : []) {
    if (!l || typeof l !== "object" || !Object.prototype.hasOwnProperty.call(CATALOGO, l.chave)) continue; // desconhecida: preservada no banco, nunca consumida
    if (valorValido(l.chave, l.valor)) c[l.chave] = l.valor; else invalidas.push(l.chave);
  }
  if (c.agenda_inicio >= c.agenda_fim) { // par incoerente: o mesmo critério da tela (fim depois do início)
    for (const k of ["agenda_inicio", "agenda_fim"]) if (c[k] !== PADROES[k]) invalidas.push(k);
    c.agenda_inicio = PADROES.agenda_inicio; c.agenda_fim = PADROES.agenda_fim;
  }
  return { config: c, invalidas: [...new Set(invalidas)].sort() };
}

/** Gravação: chave do catálogo e valor válido, senão erro (nada é gravado). */
export function conferirGravacao(chave, valor) {
  if (!Object.prototype.hasOwnProperty.call(CATALOGO, chave)) throw new Error("Configuração desconhecida: nada foi salvo.");
  if (!valorValido(chave, valor)) throw new Error("Valor de configuração inválido: nada foi salvo.");
}

/** Exportação (backup, cópias, checksum do estado): linhas da store → as que podem sair do aparelho. Configuração
 *  conhecida com valor inválido NÃO é exportada (nem chega a outro aparelho ou a uma versão antiga); válidas e
 *  desconhecidas saem como antes. As técnicas são retiradas antes, por backup.js › LOCAIS. */
export function paraExportar(linhas) {
  return (Array.isArray(linhas) ? linhas : []).filter((l) => l && typeof l === "object" && (!Object.prototype.hasOwnProperty.call(CATALOGO, l.chave) || valorValido(l.chave, l.valor)));
}
/** Restauração: separa o que pode ser gravado do que é ignorado. Chave do catálogo com valor inválido → ignorada
 *  (fica o valor atual do aparelho ou o padrão); chave técnica ("local") → nunca vem do backup; chave desconhecida →
 *  preservada como antes (compatibilidade), mas nunca consumida pelo app. */
export function filtrarRestauracao(pares) {
  const aceitas = new Map(), ignoradas = [];
  for (const [chave, valor] of pares) {
    const d = Object.prototype.hasOwnProperty.call(CATALOGO, chave) ? CATALOGO[chave] : null;
    if (!d) { aceitas.set(chave, valor); continue; }
    if (d.escopo !== "salao") continue;
    if (valorValido(chave, valor)) aceitas.set(chave, valor); else ignoradas.push(chave);
  }
  return { aceitas, ignoradas: [...new Set(ignoradas)].sort() };
}
