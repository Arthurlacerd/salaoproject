// Acesso ao IndexedDB. Só os módulos de js/data falam com o banco; a interface usa as funções deles.
//
// Garantias:
//  * o banco NUNCA é apagado nem recriado por este código (não existe deleteDatabase no aplicativo);
//  * a estrutura só muda por migração (migracoes.js), e antes de uma mudança de estrutura em um banco que já existe
//    é gravada uma cópia de segurança dos dados no formato antigo;
//  * cada operação de gravação é uma transação: ou tudo é gravado, ou nada.
import { MIGRACOES, versaoNativa, versaoLogica } from "./migracoes.js";
import { CHAVES_INTERNAS } from "./padroes.js";
import { agoraISO } from "../nucleo/datas.js";
import { REGRAS_CONFIG } from "../nucleo/validacao.js";
import { montarBackup, serializar, bytesUtf8, TABELAS_BACKUP } from "../nucleo/backup_formato.js";

export const NOME_BANCO = "financeiro_gestao"; // nome próprio: o Salão.gestão, na mesma origem, usa "salao_gestao"
export const LOJAS_DADOS = ["categorias", "receitas", "despesas", "orcamentos", "metas", "movimentosMeta", "historico", "configuracoes"];
export const LOJAS = [...LOJAS_DADOS, "copias"];
export const INFO = globalThis.FINANCEIRO_VERSAO || { sistema: "FINANCEIRO.GESTÃO", versao: "0.0.0", data: "", banco: 1, schema: 1, alteracoes: [], arquivos: [] };
export const VERSAO_BANCO = versaoNativa();
export const VERSAO_SCHEMA = versaoLogica();
export { agoraISO };

let conexao = null;
let aoMudar = null;
/** Chamado quando outra aba abre uma versão mais nova do banco (esta conexão é fechada para não bloqueá-la). */
export function aoMudarVersao(fn) { aoMudar = fn; }

export const pedido = (r) => new Promise((ok, erro) => { r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });
function erroCod(msg, codigo) { return Object.assign(new Error(msg), { codigo }); }

/** Versão do banco já existente neste aparelho (0 = não existe). Não cria nem altera nada. */
export async function versaoExistente(nome = NOME_BANCO) {
  if (typeof indexedDB.databases === "function") {
    try { const d = (await indexedDB.databases()).find((x) => x.name === nome); return d ? d.version : 0; } catch (_) { /* segue pelo método abaixo */ }
  }
  return new Promise((ok) => {
    const r = indexedDB.open(nome);
    r.onupgradeneeded = () => r.transaction.abort(); // só ocorre se o banco não existia: desfaz a criação
    r.onsuccess = () => { const v = r.result.version; r.result.close(); ok(v); };
    r.onerror = (e) => { e.preventDefault(); ok(0); };
  });
}

function abrirNaVersao(nome, versao, lista) {
  return new Promise((ok, erro) => {
    const r = indexedDB.open(nome, versao);
    r.onupgradeneeded = (e) => {
      for (const m of lista.filter((x) => x.estrutura && x.versao > e.oldVersion && x.versao <= versao).sort((a, b) => a.versao - b.versao)) m.estrutura(r.result, r.transaction);
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(r.error && r.error.name === "VersionError"
      ? erroCod("Os dados deste aparelho foram gravados por uma versão mais nova do aplicativo. Atualize o aplicativo para abri-los. Nada foi alterado.", "VERSAO_BANCO")
      : r.error);
    r.onblocked = () => erro(erroCod("Feche as outras abas do FINANCEIRO.GESTÃO e tente de novo.", "BLOQUEADO"));
  });
}

/**
 * Abre um banco aplicando as migrações de ESTRUTURA pendentes. Se o banco já existe numa versão anterior, grava uma
 * cópia de segurança dos dados (no formato antigo) ANTES de mudar a estrutura.
 */
export async function abrirBanco(nome = NOME_BANCO, lista = MIGRACOES) {
  if (!globalThis.indexedDB) throw erroCod("Este navegador não oferece IndexedDB (armazenamento local).", "SEM_INDEXEDDB");
  const alvo = versaoNativa(lista), atual = await versaoExistente(nome);
  if (atual > alvo) throw erroCod("Os dados deste aparelho foram gravados por uma versão mais nova do aplicativo. Atualize o aplicativo para abri-los. Nada foi alterado.", "VERSAO_BANCO");
  if (atual > 0 && atual < alvo) {
    const antigo = await abrirNaVersao(nome, atual, lista); // abre SEM mudar nada
    try { if (await temDadosDoUsuario(antigo)) await gravarCopia(antigo, "antes_migracao"); } finally { antigo.close(); }
  }
  const db = await abrirNaVersao(nome, alvo, lista);
  return db;
}

/** Conexão do aplicativo (aberta uma vez; fechada se outra aba atualizar o banco). */
export async function abrir() {
  if (conexao) return conexao;
  const db = await abrirBanco(NOME_BANCO, MIGRACOES);
  db.onversionchange = () => { db.close(); conexao = null; if (aoMudar) aoMudar(); };
  conexao = db;
  return db;
}
export function fechar() { if (conexao) { conexao.close(); conexao = null; } }

function api(loja) {
  return {
    obter: (k) => pedido(loja.get(k)),
    todos: () => pedido(loja.getAll()),
    contar: () => pedido(loja.count()),
    adicionar: (v) => pedido(loja.add(v)),
    salvar: (v) => pedido(loja.put(v)),
    remover: (k) => pedido(loja.delete(k)),
    limpar: () => pedido(loja.clear()),
    porIndice: (indice, faixa) => pedido(loja.index(indice).getAll(faixa)),
    umPorIndice: (indice, chave) => pedido(loja.index(indice).get(chave)),
    contarPorIndice: (indice, faixa) => pedido(loja.index(indice).count(faixa)),
  };
}

/**
 * Executa `fn` numa transação de `db` (tudo ou nada). Dentro de `fn`, use await só nas operações recebidas
 * (esperar outra coisa encerraria a transação). Se `fn` lançar erro, a transação é desfeita.
 */
export async function transacaoEm(db, lojas, modo, fn) {
  const tx = db.transaction(lojas, modo);
  const t = {};
  for (const nome of lojas) t[nome] = api(tx.objectStore(nome));
  const fim = new Promise((ok, erro) => {
    tx.oncomplete = () => ok();
    tx.onerror = () => erro(tx.error);
    tx.onabort = () => erro(tx.error || new Error("Operação cancelada: nada foi gravado."));
  });
  let saida;
  try { saida = await fn(t); } catch (e) { try { tx.abort(); } catch (_) { /* já encerrada */ } await fim.catch(() => {}); throw e; }
  await fim;
  return saida;
}
export const transacao = async (lojas, modo, fn) => transacaoEm(await abrir(), lojas, modo, fn);
export const lerTodos = (loja) => transacao([loja], "readonly", (t) => t[loja].todos());
export const obter = (loja, id) => transacao([loja], "readonly", (t) => t[loja].obter(id));
export const faixa = (inicio, fim) => IDBKeyRange.bound(inicio, fim);

/** Há dados do usuário (lançamentos, orçamentos ou metas)? */
export async function temDadosDoUsuario(db) {
  return transacaoEm(db, ["receitas", "despesas", "orcamentos", "metas"], "readonly", async (t) =>
    (await t.receitas.contar()) + (await t.despesas.contar()) + (await t.orcamentos.contar()) + (await t.metas.contar()) > 0);
}

/**
 * Lê TODOS os dados numa única transação de leitura (retrato consistente). As configurações internas do aparelho
 * (versão do schema, histórico de migrações, data do último backup) não fazem parte dos dados exportados.
 */
export async function exportarDados(db) {
  const lojas = LOJAS_DADOS.filter((l) => db.objectStoreNames.contains(l));
  const brutos = await transacaoEm(db, lojas, "readonly", async (t) => {
    const r = {};
    for (const l of lojas) r[l] = await t[l].todos();
    return r;
  });
  const config = brutos.configuracoes || [];
  const schemaReg = config.find((c) => c.chave === "schemaVersao");
  const dados = {};
  for (const tabela of TABELAS_BACKUP) dados[tabela] = brutos[tabela] || [];
  dados.configuracoes = config.filter((c) => Object.hasOwn(REGRAS_CONFIG, c.chave) && !CHAVES_INTERNAS.includes(c.chave));
  return { dados, schema: schemaReg ? schemaReg.valor : 0 };
}

/** Grava uma cópia de segurança completa na loja "copias" (fica no aparelho; não substitui o backup exportado). */
export async function gravarCopia(db, motivo) {
  const { dados, schema } = await exportarDados(db);
  const backup = await montarBackup(dados, { versaoApp: INFO.versao, schema: schema || 1, banco: db.version });
  const conteudo = serializar(backup);
  const registro = { criadoEm: agoraISO(), motivo, versaoApp: INFO.versao, schema: backup.schema, contagem: backup.contagem, checksum: backup.integridade.checksum, bytes: bytesUtf8(conteudo), conteudo };
  const id = await transacaoEm(db, ["copias"], "readwrite", (t) => t.copias.adicionar(registro));
  return { id, ...registro };
}

// ---------- migrações de dados ----------
export async function schemaGravadoEm(db) {
  const c = await transacaoEm(db, ["configuracoes"], "readonly", (t) => t.configuracoes.obter("schemaVersao"));
  return c ? c.valor : 0;
}
export async function migracoesPendentesEm(db, lista = MIGRACOES) {
  const atual = await schemaGravadoEm(db);
  return lista.filter((m) => m.versao > atual).sort((a, b) => a.versao - b.versao);
}
/** Executa as migrações de dados pendentes: cópia de segurança antes (se houver dados), uma transação por migração. */
export async function executarMigracoesEm(db, lista = MIGRACOES) {
  const pendentes = await migracoesPendentesEm(db, lista);
  if (!pendentes.length) return [];
  if (await temDadosDoUsuario(db)) await gravarCopia(db, "antes_migracao");
  const lojas = [...db.objectStoreNames];
  const feitas = [];
  for (const m of pendentes) {
    await transacaoEm(db, lojas, "readwrite", async (t) => {
      const agora = agoraISO();
      const resumo = m.dados ? await m.dados(t, { agora }) : "";
      await t.configuracoes.salvar({ chave: "schemaVersao", valor: m.versao });
      const h = ((await t.configuracoes.obter("historicoMigracoes")) || {}).valor || [];
      h.push({ versao: m.versao, quando: agora, versaoApp: INFO.versao });
      await t.configuracoes.salvar({ chave: "historicoMigracoes", valor: h.slice(-100) });
      await t.historico.adicionar({ quando: agora, entidade: "sistema", entidadeId: null, acao: "migrar", resumo: `Migração ${m.versao}: ${resumo || m.descricao}`.slice(0, 300), antes: null, depois: null });
    });
    feitas.push(m.versao);
  }
  return feitas;
}
export const executarMigracoes = async () => executarMigracoesEm(await abrir(), MIGRACOES);
export const schemaGravado = async () => schemaGravadoEm(await abrir());

/** Registra a versão do aplicativo em uso neste aparelho (para o Diagnóstico). Não altera dados financeiros. */
export async function registrarVersaoEmUso() {
  return transacao(["configuracoes"], "readwrite", async (t) => {
    const reg = await t.configuracoes.obter("versoesUsadas");
    const lista = (reg && reg.valor) || [];
    if (!lista.length || lista[lista.length - 1].versao !== INFO.versao) {
      lista.push({ versao: INFO.versao, desde: agoraISO() });
      await t.configuracoes.salvar({ chave: "versoesUsadas", valor: lista.slice(-50) });
    }
    if (!(await t.configuracoes.obter("instaladoEm"))) await t.configuracoes.salvar({ chave: "instaladoEm", valor: agoraISO() });
    return lista;
  });
}
