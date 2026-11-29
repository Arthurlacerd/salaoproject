// Diagnóstico: confere de verdade cada parte (banco, IndexedDB, service worker, cache, armazenamento, integridade dos
// dados, backup) e diz o estado real. Quando algo não pode ser verificado neste navegador, o item aparece como
// "indisponível" com o motivo — nunca como "OK". O relatório não contém dados pessoais (descrições, valores, nomes).
import { abrir, LOJAS, VERSAO_BANCO, VERSAO_SCHEMA, INFO, schemaGravado, transacao } from "./database.js";
import { VALIDADORES, validarRelacoes, REGRAS_CONFIG } from "../nucleo/validacao.js";
import { TABELAS_BACKUP } from "../nucleo/backup_formato.js";
import { CACHE_ATUAL, URL_SW, RAIZ_APP, suportaSW, controladoPorEste, versoesEmCache, ultimoErroInstalacao, situacaoAtualizacao } from "./atualizacao.js";
import { situacao as situacaoBackup } from "./backup.js";
import { ler as lerConfig } from "./configuracoes.js";
import { dataHoraBR } from "../nucleo/datas.js";

const item = (id, rotulo, estado, detalhe = "") => ({ id, rotulo, estado, detalhe });
const kb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

async function checar(id, rotulo, fn) {
  try { return await fn(); } catch (e) { return item(id, rotulo, "erro", String((e && e.message) || e)); }
}

export async function executar() {
  const itens = [];
  itens.push(item("versao", "Versão", "ok", `${INFO.sistema} ${INFO.versao} (${INFO.data}) · banco v${VERSAO_BANCO} · schema v${VERSAO_SCHEMA}`));
  itens.push(globalThis.isSecureContext
    ? item("contexto", "Contexto seguro (HTTPS/localhost)", "ok", location.protocol + "//" + location.host)
    : item("contexto", "Contexto seguro (HTTPS/localhost)", "erro", "Sem HTTPS: o navegador desliga o modo offline e pode limitar o armazenamento."));
  itens.push(globalThis.indexedDB ? item("indexeddb", "IndexedDB", "ok", "Disponível") : item("indexeddb", "IndexedDB", "erro", "Este navegador não oferece IndexedDB."));

  itens.push(await checar("banco", "Banco de dados", async () => {
    const db = await abrir();
    const faltando = LOJAS.filter((l) => !db.objectStoreNames.contains(l));
    if (faltando.length) return item("banco", "Banco de dados", "erro", `Lojas ausentes: ${faltando.join(", ")}`);
    const cont = await transacao(TABELAS_BACKUP, "readonly", async (t) => { const r = {}; for (const l of TABELAS_BACKUP) r[l] = await t[l].contar(); return r; });
    const sch = await schemaGravado();
    const est = db.version === VERSAO_BANCO && sch === VERSAO_SCHEMA ? "ok" : "erro";
    return item("banco", "Banco de dados", est, `${db.name} · v${db.version} · schema ${sch}/${VERSAO_SCHEMA} · ${cont.receitas} receitas, ${cont.despesas} despesas, ${cont.orcamentos} orçamentos, ${cont.metas} metas, ${cont.categorias} categorias, ${cont.historico} registros no histórico`);
  }));

  itens.push(await checar("integridade", "Integridade dos dados", async () => {
    const dados = await transacao(TABELAS_BACKUP, "readonly", async (t) => { const r = {}; for (const l of TABELAS_BACKUP) r[l] = await t[l].todos(); return r; });
    dados.configuracoes = dados.configuracoes.filter((c) => Object.hasOwn(REGRAS_CONFIG, c.chave)); // as internas não são do usuário
    const problemas = [];
    for (const l of TABELAS_BACKUP) for (const r of dados[l]) for (const p of VALIDADORES[l](r)) problemas.push(`${l}${r && r.id ? " " + r.id : ""}: ${p}`);
    problemas.push(...validarRelacoes(dados));
    return problemas.length
      ? item("integridade", "Integridade dos dados", "erro", `${problemas.length} problema(s): ${problemas.slice(0, 5).join(" | ")}${problemas.length > 5 ? " …" : ""}`)
      : item("integridade", "Integridade dos dados", "ok", "Todos os registros válidos e consistentes (valores em centavos, datas, categorias, metas)");
  }));

  if (!("serviceWorker" in navigator)) itens.push(item("sw", "Service Worker", "indisponivel", "Este navegador não oferece service worker: o app funciona, mas não abre offline."));
  else if (!suportaSW()) itens.push(item("sw", "Service Worker", "erro", "Página sem HTTPS: o service worker não pode ser usado."));
  else itens.push(await checar("sw", "Service Worker", async () => {
    const reg = await navigator.serviceWorker.getRegistration(RAIZ_APP);
    if (!reg || !reg.active) return item("sw", "Service Worker", "erro", reg ? "Registrado, ainda sem versão ativa (instalando ou falhou)" : "Não registrado");
    if (reg.active.scriptURL !== URL_SW) return item("sw", "Service Worker", "erro", `Ativo, mas com outro script (${new URL(reg.active.scriptURL).pathname})`);
    if (!controladoPorEste()) return item("sw", "Service Worker", "aviso", `Ativo (escopo ${new URL(reg.scope).pathname}), mas esta página ainda não é controlada por ele: recarregue.`);
    return item("sw", "Service Worker", "ok", `Ativo e controlando a página · escopo ${new URL(reg.scope).pathname}`);
  }));

  if (!globalThis.caches) itens.push(item("cache", "Cache offline", "indisponivel", "Cache Storage indisponível neste navegador."));
  else itens.push(await checar("cache", "Cache offline", async () => {
    if (!(await caches.has(CACHE_ATUAL))) return item("cache", "Cache offline", "erro", `${CACHE_ATUAL} não existe: o app ainda não abre offline.`);
    const c = await caches.open(CACHE_ATUAL);
    const faltando = [];
    for (const f of INFO.arquivos || []) if (!(await c.match(new URL(f, RAIZ_APP).href))) faltando.push(f);
    if (!(INFO.arquivos || []).length) return item("cache", "Cache offline", "aviso", "Lista de arquivos vazia (build não executado)");
    return faltando.length ? item("cache", "Cache offline", "erro", `${faltando.length} arquivo(s) ausente(s): ${faltando.slice(0, 4).join(", ")}`) : item("cache", "Cache offline", "ok", `${CACHE_ATUAL} íntegro (${INFO.arquivos.length} arquivos)`);
  }));

  itens.push(await checar("atualizacao", "Atualização", async () => {
    const versoes = await versoesEmCache(), erro = await ultimoErroInstalacao(), s = situacaoAtualizacao();
    if (s.aguardando) return item("atualizacao", "Atualização", "aviso", `Versão ${s.versaoAguardando || "nova"} pronta: toque em "Atualizar agora" (uma cópia dos dados é feita antes).`);
    if (erro && erro.versao !== INFO.versao) return item("atualizacao", "Atualização", "aviso", `A última tentativa de instalar a versão ${erro.versao} falhou (${dataHoraBR(erro.quando)}): ${erro.erro}. A versão atual continua funcionando.`);
    return item("atualizacao", "Atualização", "ok", `Nenhuma versão aguardando · versões guardadas: ${versoes.length ? versoes.join(", ") : "nenhuma"}`);
  }));

  if (!navigator.storage || !navigator.storage.estimate) itens.push(item("armazenamento", "Espaço de armazenamento", "indisponivel", "O navegador não informa o espaço disponível."));
  else itens.push(await checar("armazenamento", "Espaço de armazenamento", async () => {
    const { usage = 0, quota = 0 } = await navigator.storage.estimate();
    const persistente = navigator.storage.persisted ? await navigator.storage.persisted() : null;
    const uso = quota ? usage / quota : 0;
    const est = uso > 0.8 ? "aviso" : persistente === false ? "aviso" : "ok";
    return item("armazenamento", "Espaço de armazenamento", est, `${kb(usage)} usados de ${kb(quota)} (${(uso * 100).toFixed(1)}%, total deste site)` +
      (persistente === true ? " · armazenamento persistente" : persistente === false ? " · não persistente: o navegador pode apagar os dados se faltar espaço. Exporte backups." : ""));
  }));

  itens.push(await checar("backup", "Backup", async () => {
    const s = await situacaoBackup(), cfg = await lerConfig();
    if (!s.temDados) return item("backup", "Backup", "ok", "Ainda não há lançamentos para guardar.");
    if (!s.ultimoBackupEm) return item("backup", "Backup", "aviso", "Nenhum backup exportado ainda. Exporte um em Configurações › Backup.");
    const velho = cfg.lembreteBackupDias > 0 && s.dias > cfg.lembreteBackupDias;
    return item("backup", "Backup", velho ? "aviso" : "ok", `Último backup exportado em ${dataHoraBR(s.ultimoBackupEm)} (há ${s.dias} dia(s)).`);
  }));
  return itens;
}

export const ROTULO_ESTADO = { ok: "OK", aviso: "ATENÇÃO", erro: "ERRO", indisponivel: "INDISPONÍVEL" };
/** Texto para copiar e enviar a quem dá suporte. Sem dados pessoais. */
export function relatorio(itens) {
  return [`Diagnóstico — ${INFO.sistema} ${INFO.versao}`, `Gerado em ${dataHoraBR(new Date().toISOString())}`, `Navegador: ${navigator.userAgent}`, "",
    ...itens.map((i) => `[${ROTULO_ESTADO[i.estado]}] ${i.rotulo}: ${i.detalhe}`)].join("\n");
}
