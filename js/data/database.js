// Camada de acesso ao IndexedDB. Nenhuma outra parte do app fala direto com o IndexedDB.
import { abrirBanco, versaoNativa, versaoLogica, TABELAS_BASE, pendentes, migrarDados } from "./migracoes.js";
import { PADROES, CATALOGO, resolver, conferirGravacao, valorValido } from "./configuracoes.js";
export const NOME_BANCO = "salao_gestao";
export const INFO = globalThis.SALAO_VERSAO || { sistema: "Salão.gestão", versao: "0.0.0", data: "", banco: 1, schema: 1, alteracoes: [], arquivos: [] }; // fonte única: js/versao.js
export const VERSAO_APP = INFO.versao;
export const VERSAO_BANCO = versaoNativa(); // versão nativa do IndexedDB (migrations de estrutura)
export const VERSAO_SCHEMA = versaoLogica(); // versão lógica (migrations de dados)
export const TABELAS = TABELAS_BASE;
let _db = null;

export async function abrir() {
  if (_db) return _db;
  if (!("indexedDB" in self)) throw new Error("Este navegador não oferece IndexedDB.");
  const db = await abrirBanco(NOME_BANCO);
  db.onversionchange = () => { db.close(); _db = null; };
  return (_db = db);
}
export async function migracoesPendentes() { return pendentes(await abrir()); }
export async function executarMigracoes() { return migrarDados(await abrir()); }
export function fechar() { if (_db) { _db.close(); _db = null; } }
const req = (r) => new Promise((ok, erro) => { r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });

/** Executa `fn` em UMA transação (tudo ou nada). Dentro dela só use await nas operações recebidas.
 *  opcoes.durability ("strict"): pedida ao navegador quando ele oferece; a correção nunca depende dela. */
// 11.5 (C2): sessão ativa. Toda transação de ESCRITA com alguém logado confere, DENTRO da própria transação, que o
// usuário ainda existe, está ativo e tem o mesmo perfil. Se não (desativado ou alterado em outra aba), nada é gravado e
// o app encerra a sessão (aoEncerrarSessao, registrado pelo app.js). Continua local-first: não é autenticação de servidor.
export const MSG_SESSAO_ENCERRADA = "Sua sessão foi encerrada: este usuário foi desativado ou alterado. Entre novamente.";
let aoEncerrarSessao = null;
export function quandoSessaoEncerrar(fn) { aoEncerrarSessao = fn; }
export const sessaoConfere = (u) => !!(sessao.usuario && u && u.ativo && u.perfil === sessao.usuario.perfil);
export function erroSessaoEncerrada() { const e = new Error(MSG_SESSAO_ENCERRADA); e.codigo = "SESSAO_ENCERRADA"; return e; }
export function avisarSessaoEncerrada() { try { if (aoEncerrarSessao) aoEncerrarSessao(); } catch (_) {} }
export async function transacao(stores, modo, fn, opcoes = {}) {
  const db = await abrir();
  const conferir = modo === "readwrite" && sessao.usuario != null && sessao.usuario.id != null, escopo = conferir && !stores.includes("usuarios") ? [...stores, "usuarios"] : stores;
  let t; if (opcoes.durability) { try { t = db.transaction(escopo, modo, { durability: opcoes.durability }); } catch (_) { t = db.transaction(escopo, modo); } } else t = db.transaction(escopo, modo);
  const api = {};
  for (const s of stores) {
    const o = t.objectStore(s);
    api[s] = {
      get: (id) => req(o.get(id)), todos: () => req(o.getAll()), contar: () => req(o.count()),
      adicionar: (v) => req(o.add(v)), salvar: (v) => req(o.put(v)), apagar: (id) => req(o.delete(id)), limpar: () => req(o.clear()),
      porIndice: (i, v) => req(o.index(i).getAll(v)),
    };
  }
  const fim = new Promise((ok, erro) => { t.oncomplete = ok; t.onerror = () => erro(t.error); t.onabort = () => erro(t.error || new Error("Operação cancelada.")); });
  let saida;
  try {
    if (conferir && !sessaoConfere(await req(t.objectStore("usuarios").get(sessao.usuario.id)))) throw erroSessaoEncerrada(); // antes de qualquer escrita
    saida = await fn(api);
  } catch (e) { try { t.abort(); } catch (_) {} await fim.catch(() => {}); if (e && e.codigo === "SESSAO_ENCERRADA") avisarSessaoEncerrada(); throw e; }
  await fim;
  return saida;
}
export const ler = (store) => transacao([store], "readonly", (t) => t[store].todos());
export const obter = (store, id) => transacao([store], "readonly", (t) => t[store].get(id));
// 11.4 (só leitura, sem mudar a estrutura): contagem sem ler a tabela inteira e leitura pelos índices que já existem.
export const contar = (store) => transacao([store], "readonly", (t) => t[store].contar());
export const lerPorIndice = (store, indice, chave) => transacao([store], "readonly", (t) => t[store].porIndice(indice, chave));
/** Chave aceita pelo IndexedDB nas buscas por igualdade usadas aqui (número válido ou texto). */
export const chaveSimples = (k) => (typeof k === "number" && !Number.isNaN(k)) || typeof k === "string";

export function agora() { const d = new Date(), p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; }
export function hoje() { return agora().slice(0, 10); }
export const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

// ---- sessão (usuário atual) usada pela auditoria e permissões ----
export const sessao = { usuario: null }; // {id,usuario,nome,perfil}
export function auditar(t, acao, entidade, entidade_id, resumo = "", campo = null, anterior = null, novo = null) {
  return t.auditoria.adicionar({ quando: agora(), acao, entidade, entidade_id, campo, valor_anterior: anterior == null ? null : String(anterior), valor_novo: novo == null ? null : String(novo), resumo, usuario: sessao.usuario?.nome || "sistema" });
}
// ---- configurações (chave/valor) ----
// 11.5.1: padrões e validação vêm do catálogo central (configuracoes.js). Toda leitura e gravação passa por ele.
export const CONFIG_PADRAO = PADROES;
/** Configuração SEGURA: uma leitura da store; valor inválido vira o padrão; só chaves do catálogo. */
export async function config() { return resolver(await ler("config")).config; }
/** Igual a config(), com a lista das chaves cujo valor gravado foi recusado (Diagnóstico; nunca os valores). */
export async function configVerificada() { return resolver(await ler("config")); }
/** 11.5.1: torna DURÁVEL a normalização das configurações conhecidas inválidas (usado antes de um retorno de versão: as
 *  versões anteriores leem a store crua). Numa transação: valor inválido → padrão (ou removido, nas técnicas sem padrão),
 *  com uma auditoria por chave guardando o valor anterior (campo valor_anterior, que nenhuma tela de nenhuma versão exibe)
 *  — nada some em silêncio. Depois confere de novo dentro da transação. Devolve as chaves normalizadas. */
export async function normalizarConfiguracoes(motivo) {
  return transacao(["config", "auditoria"], "readwrite", async (t) => {
    const feitas = [];
    for (const l of await t.config.todos()) {
      if (!Object.prototype.hasOwnProperty.call(CATALOGO, l.chave) || valorValido(l.chave, l.valor)) continue;
      const padrao = CATALOGO[l.chave].padrao;
      if (padrao === undefined) await t.config.apagar(l.chave); else await t.config.salvar({ chave: l.chave, valor: padrao });
      await auditar(t, "correcao", "configuracao", null, `Configuração inválida normalizada (${motivo}): ${l.chave}`, l.chave, typeof l.valor === "string" ? l.valor : JSON.stringify(l.valor) ?? String(l.valor), padrao ?? null);
      feitas.push(l.chave);
    }
    const { invalidas } = resolver(await t.config.todos()); // inclui o par início/fim do expediente
    if (invalidas.length) { // par incoerente: os dois campos válidos isoladamente, mas fim <= início
      for (const k of invalidas) { const atual = await t.config.get(k); if (atual && atual.valor === PADROES[k]) continue; await t.config.salvar({ chave: k, valor: PADROES[k] });
        await auditar(t, "correcao", "configuracao", null, `Configuração inválida normalizada (${motivo}): ${k}`, k, atual ? String(atual.valor) : null, PADROES[k]); feitas.push(k); }
    }
    if (resolver(await t.config.todos()).invalidas.length) throw new Error("Não foi possível normalizar as configurações; nada foi alterado.");
    return [...new Set(feitas)].sort();
  });
}
/** Gravação validada de uma configuração (compatibilidade com os chamadores existentes). */
export async function definirConfig(chave, valor) { const v = String(valor); conferirGravacao(chave, v); return transacao(["config"], "readwrite", (t) => t.config.salvar({ chave, valor: v })); }
/** 11.9.0: grava um conjunto de configurações como uma única operação atômica.
 *  Todas as chaves/valores são validados ANTES da transação; configuração e auditoria
 *  são confirmadas juntas ou nenhuma delas é gravada. */
export async function definirConfiguracoes(entradas) {
  if (!entradas || typeof entradas !== "object" || Array.isArray(entradas)) throw new Error("Conjunto de configurações inválido: nada foi salvo.");
  const novos = Object.entries(entradas).map(([chave, valor]) => [chave, String(valor ?? "")]);
  if (!novos.length) throw new Error("Nenhuma configuração foi informada.");
  for (const [chave, valor] of novos) conferirGravacao(chave, valor);
  return transacao(["config", "auditoria"], "readwrite", async (t) => {
    const atuais = Object.fromEntries((await t.config.todos()).map((l) => [l.chave, l.valor]));
    const conjunto = { ...atuais, ...Object.fromEntries(novos) };
    const { invalidas } = resolver(Object.entries(conjunto).map(([chave, valor]) => ({ chave, valor })));
    if (invalidas.includes("agenda_inicio") || invalidas.includes("agenda_fim")) throw new Error("O fim do expediente deve ser depois do início; nada foi salvo.");
    for (const [chave, valor] of novos) await t.config.salvar({ chave, valor });
    await auditar(t, "edicao", "configuracao", null, "Configurações alteradas");
    return novos.map(([chave]) => chave);
  });
}
