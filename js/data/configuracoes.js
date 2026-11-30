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

const temChave = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const PAR_EXPEDIENTE = ["agenda_inicio", "agenda_fim"];
/** Par de expediente EFETIVO de um conjunto: valor válido presente, senão o padrão (a store não guarda os padrões). */
function parEfetivo(e) { const v = (k) => (temChave(e, k) && valorValido(k, e[k]) ? e[k] : PADROES[k]); return [v("agenda_inicio"), v("agenda_fim")]; }
/** 11.5.1 — regra cruzada única: o expediente termina depois de começar (agenda_inicio < agenda_fim), considerando os
 *  padrões das chaves ausentes. Usada pela leitura, pela exportação e pela restauração (não há outra cópia desta regra). */
export function expedienteCoerente(e) { const [i, f] = parEfetivo(e && typeof e === "object" ? e : {}); return i < f; }

/** 11.5.1 — FONTE ÚNICA da validação de um CONJUNTO de configurações (função pura; não altera a entrada).
 *  entrada: { chave: valor } com os valores gravados ou propostos (só os presentes; ausentes valem o padrão).
 *  1) cada chave do catálogo: válida → usada; inválida → padrão (técnica sem padrão: ausente) e entra em "invalidas";
 *  2) regra cruzada do expediente sobre o conjunto EFETIVO (com os padrões): incoerente → os dois voltam ao padrão e as
 *     chaves do par PRESENTES na entrada entram em "invalidas". Chaves fora do catálogo são ignoradas (nunca consumidas).
 *  Devolve { config, invalidas } — só nomes, nunca valores. */
export function validarConjuntoConfiguracoes(entrada) {
  const e = entrada && typeof entrada === "object" ? entrada : {}, config = { ...PADROES }, invalidas = new Set();
  for (const k of Object.keys(CATALOGO)) {
    if (!temChave(e, k)) continue;
    if (valorValido(k, e[k])) config[k] = e[k]; else invalidas.add(k);
  }
  if (!expedienteCoerente(e)) {
    for (const k of PAR_EXPEDIENTE) if (temChave(e, k)) invalidas.add(k);
    config.agenda_inicio = PADROES.agenda_inicio; config.agenda_fim = PADROES.agenda_fim;
  }
  return { config, invalidas: [...invalidas].sort() };
}
/** Linhas ({chave, valor}) → { chave: valor } só das chaves do catálogo (desconhecidas e linhas malformadas ficam de fora). */
function doCatalogo(linhas) {
  const e = {};
  for (const l of Array.isArray(linhas) ? linhas : []) if (l && typeof l === "object" && temChave(CATALOGO, l.chave)) e[l.chave] = l.valor;
  return e;
}

/** Linhas da store ({chave, valor}) → configuração segura (leitura). Uma passada, sem leitura extra. Só chaves do
 *  catálogo. Devolve também as chaves cujo valor gravado foi recusado (para o Diagnóstico), nunca os valores. */
export function resolver(linhas) { return validarConjuntoConfiguracoes(doCatalogo(linhas)); }

/** Gravação: chave do catálogo e valor válido, senão erro (nada é gravado). */
export function conferirGravacao(chave, valor) {
  if (!Object.prototype.hasOwnProperty.call(CATALOGO, chave)) throw new Error("Configuração desconhecida: nada foi salvo.");
  if (!valorValido(chave, valor)) throw new Error("Valor de configuração inválido: nada foi salvo.");
}

/** Exportação (backup, cópias, checksum do estado): linhas da store → as que podem sair do aparelho. Configuração
 *  conhecida recusada pela validação do CONJUNTO (valor inválido, ou par de expediente incoerente — considerando os
 *  padrões das ausentes) NÃO é exportada: o destino usa os seus valores ou os padrões. Válidas e desconhecidas saem como
 *  antes. As técnicas são retiradas antes, por backup.js › LOCAIS. */
export function paraExportar(linhas) {
  const { invalidas } = resolver(linhas), fora = new Set(invalidas);
  return (Array.isArray(linhas) ? linhas : []).filter((l) => l && typeof l === "object" && (!temChave(CATALOGO, l.chave) || !fora.has(l.chave)));
}
/** Restauração: separa o que pode ser gravado do que é ignorado.
 *  - chave do catálogo com valor inválido → ignorada; chave técnica ("local") → nunca vem do backup; chave desconhecida →
 *    preservada como antes (compatibilidade), mas nunca consumida pelo app;
 *  - regra cruzada do expediente sobre o resultado EFETIVO da operação:
 *      modo "mesclar" (restauração): configurações atuais do aparelho + as do backup por cima;
 *      modo "substituir" (desfazer): só as do backup (as do aparelho são apagadas; ausentes = padrão);
 *    se o resultado for incoerente, os horários de expediente DO BACKUP são ignorados (na mesclagem fica o par do
 *    aparelho; na substituição, os padrões). Nunca um par incoerente é gravado pela restauração.
 *  atuais = linhas atuais da store (null = análise sem o aparelho: a regra cruzada só vale quando o backup traz o par
 *  inteiro, que é incoerente em qualquer aparelho). Na restauração efetiva, chamada DENTRO da transação. */
export function filtrarRestauracao(pares, { atuais = null, modo = "mesclar" } = {}) {
  const aceitas = new Map(), ignoradas = new Set(), doBackup = {};
  for (const [chave, valor] of pares) {
    if (!temChave(CATALOGO, chave)) { aceitas.set(chave, valor); continue; }
    if (CATALOGO[chave].escopo !== "salao") continue;
    if (valorValido(chave, valor)) { doBackup[chave] = valor; aceitas.set(chave, valor); } else ignoradas.add(chave);
  }
  const parDoBackup = PAR_EXPEDIENTE.filter((k) => temChave(doBackup, k));
  const efetivo = atuais === null ? (parDoBackup.length === 2 ? doBackup : null) : { ...(modo === "mesclar" ? doCatalogo(atuais) : {}), ...doBackup };
  if (efetivo && parDoBackup.length && !expedienteCoerente(efetivo)) for (const k of parDoBackup) { aceitas.delete(k); ignoradas.add(k); }
  return { aceitas, ignoradas: [...ignoradas].sort() };
}
