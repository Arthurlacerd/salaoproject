// Formato do arquivo de backup (.financeirobackup) — montagem, checksum e validação. Sem DOM e sem banco.
//
// O arquivo é um JSON:
//   { formato: "financeiro.gestao/backup", versaoFormato: 1, aplicativo, versaoApp, schema, banco, criadoEm,
//     unidadeValores: "centavos", contagem: {tabela: n}, integridade: { algoritmo: "SHA-256", checksum },
//     dados: { categorias: [...], receitas: [...], despesas: [...], orcamentos: [...], metas: [...],
//              movimentosMeta: [...], historico: [...], configuracoes: [...] } }
// O checksum é o SHA-256 do JSON CANÔNICO de "dados" (chaves em ordem alfabética, sem espaços): a ordem das chaves
// no arquivo não importa, mas qualquer alteração de conteúdo é detectada.
import { VALIDADORES, validarRelacoes } from "./validacao.js";

export const FORMATO = "financeiro.gestao/backup";
export const VERSAO_FORMATO = 1;
export const EXTENSAO = ".financeirobackup";
export const LIMITE_BYTES = 50 * 1024 * 1024; // 50 MB
export const TABELAS_BACKUP = ["categorias", "receitas", "despesas", "orcamentos", "metas", "movimentosMeta", "historico", "configuracoes"];
const MAX_ERROS = 40;

/** JSON canônico: objetos com chaves ordenadas, arrays na ordem original. */
export function canonico(v) {
  if (v === undefined) return "null";
  if (v === null || typeof v !== "object") {
    if (typeof v === "number" && !Number.isFinite(v)) return "null";
    return JSON.stringify(v);
  }
  if (Array.isArray(v)) return "[" + v.map(canonico).join(",") + "]";
  return "{" + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ":" + canonico(v[k])).join(",") + "}";
}

/** SHA-256 (hex) de um texto, via WebCrypto (navegador em contexto seguro e Node 20+). */
export async function sha256Hex(texto) {
  const h = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Tamanho real em bytes (UTF-8) de um texto. */
export const bytesUtf8 = (texto) => new TextEncoder().encode(texto).length;

/** Monta o objeto de backup a partir dos dados (uma lista por tabela). */
export async function montarBackup(dados, { versaoApp, schema, banco, criadoEm = new Date().toISOString(), aplicativo = "FINANCEIRO.GESTÃO" }) {
  const d = {};
  for (const t of TABELAS_BACKUP) {
    if (!Array.isArray(dados[t])) throw new Error(`Backup: tabela ${t} ausente`);
    d[t] = dados[t];
  }
  return {
    formato: FORMATO,
    versaoFormato: VERSAO_FORMATO,
    aplicativo,
    versaoApp,
    schema,
    banco,
    criadoEm,
    unidadeValores: "centavos",
    contagem: Object.fromEntries(TABELAS_BACKUP.map((t) => [t, d[t].length])),
    integridade: { algoritmo: "SHA-256", checksum: await sha256Hex(canonico(d)) },
    dados: d,
  };
}

/** Texto do arquivo (JSON legível, com indentação). */
export const serializar = (backup) => JSON.stringify(backup, null, 1) + "\n";

/**
 * Lê o texto de um arquivo e valida TUDO antes de qualquer gravação.
 * @param {string} texto
 * @param {{schemaAtual:number, migracoes:Array<{versao:number, backup?:Function}>}} ctx
 * @returns {Promise<{ok:boolean, erros:string[], avisos:string[], resumo:object|null, dados:object|null}>}
 *          `dados` já vem migrado para o schema atual (pronto para gravar) quando ok = true.
 */
export async function validarTextoBackup(texto, ctx) {
  if (typeof texto !== "string" || !texto.trim()) return falha("O arquivo está vazio.");
  if (bytesUtf8(texto) > LIMITE_BYTES) return falha(`O arquivo tem mais de ${LIMITE_BYTES / 1024 / 1024} MB e não pode ser restaurado.`);
  let obj;
  try { obj = JSON.parse(texto); } catch (_) { return falha("O arquivo não é um backup válido (não é um JSON legível)."); }
  return validarBackup(obj, ctx);
}

/** Valida um objeto de backup já lido (cabeçalho, checksum, registros e relações). */
export async function validarBackup(obj, { schemaAtual, migracoes = [] }) {
  const erros = [], avisos = [];
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return falha("O arquivo não é um backup do FINANCEIRO.GESTÃO.");
  if (obj.formato !== FORMATO) return falha("O arquivo não é um backup do FINANCEIRO.GESTÃO.");
  if (!Number.isInteger(obj.versaoFormato) || obj.versaoFormato < 1) return falha("Cabeçalho do backup inválido (versão do formato).");
  if (obj.versaoFormato > VERSAO_FORMATO) return falha(`Este backup usa um formato mais novo (v${obj.versaoFormato}). Atualize o aplicativo para restaurá-lo.`);
  if (!Number.isInteger(obj.schema) || obj.schema < 1) return falha("Cabeçalho do backup inválido (versão dos dados).");
  if (obj.schema > schemaAtual) return falha(`Este backup é de uma versão mais nova do aplicativo (dados v${obj.schema}; esta versão lê até v${schemaAtual}). Atualize o aplicativo para restaurá-lo.`);
  if (obj.unidadeValores !== "centavos") return falha("Cabeçalho do backup inválido (unidade dos valores).");
  if (!obj.integridade || obj.integridade.algoritmo !== "SHA-256" || !/^[0-9a-f]{64}$/.test(String(obj.integridade.checksum))) return falha("O backup não tem checksum de integridade válido.");
  if (!obj.dados || typeof obj.dados !== "object" || Array.isArray(obj.dados)) return falha("O backup não contém dados.");
  for (const t of Object.keys(obj.dados)) if (!TABELAS_BACKUP.includes(t)) return falha(`O backup contém uma tabela desconhecida (${t.slice(0, 40)}).`);
  for (const t of TABELAS_BACKUP) if (!Array.isArray(obj.dados[t])) return falha(`O backup está incompleto: falta a tabela ${t}.`);
  if ((await sha256Hex(canonico(obj.dados))) !== obj.integridade.checksum) {
    return falha("O arquivo foi alterado ou está corrompido: o checksum não confere. Nada foi restaurado.");
  }
  const contagem = Object.fromEntries(TABELAS_BACKUP.map((t) => [t, obj.dados[t].length]));
  if (obj.contagem && typeof obj.contagem === "object") {
    for (const t of TABELAS_BACKUP) if (obj.contagem[t] !== contagem[t]) avisos.push(`Contagem do cabeçalho diferente dos dados em ${t}.`);
  }
  // Dados antigos são levados ao schema atual pelas MESMAS migrações do banco (cada uma pode transformar um backup).
  let dados;
  try { dados = migrarDadosBackup(obj.dados, obj.schema, schemaAtual, migracoes); } catch (e) { return falha(`Não foi possível converter os dados deste backup: ${e.message}`); }
  for (const t of TABELAS_BACKUP) {
    const ids = new Set();
    dados[t].forEach((r, i) => {
      if (erros.length >= MAX_ERROS) return;
      const ref = `${t}[${i}]` + (r && Number.isSafeInteger(r.id) ? ` (id ${r.id})` : "");
      for (const prob of VALIDADORES[t](r)) if (erros.length < MAX_ERROS) erros.push(`${ref}: ${prob}`);
      if (t !== "configuracoes" && r && Number.isSafeInteger(r.id)) {
        if (ids.has(r.id)) erros.push(`${ref}: id repetido`);
        ids.add(r.id);
      }
    });
  }
  if (!erros.length) for (const p of validarRelacoes(dados)) if (erros.length < MAX_ERROS) erros.push(p);
  if (!dados.categorias.length) avisos.push("O backup não tem categorias.");
  const resumo = { aplicativo: String(obj.aplicativo || ""), versaoApp: String(obj.versaoApp || "?"), criadoEm: String(obj.criadoEm || ""), schema: obj.schema, contagem, checksum: obj.integridade.checksum };
  return { ok: erros.length === 0, erros, avisos, resumo, dados: erros.length ? null : dados };
}

function falha(msg) { return { ok: false, erros: [msg], avisos: [], resumo: null, dados: null }; }

/**
 * Aplica, em ordem, a transformação de backup de cada migração com versão > schemaDoBackup.
 * Trabalha numa CÓPIA: o objeto lido do arquivo nunca é alterado.
 */
export function migrarDadosBackup(dados, schemaDoBackup, schemaAtual, migracoes) {
  let d = JSON.parse(JSON.stringify(dados));
  for (const m of [...migracoes].sort((a, b) => a.versao - b.versao)) {
    if (m.versao > schemaDoBackup && m.versao <= schemaAtual && typeof m.backup === "function") d = m.backup(d);
  }
  return d;
}
