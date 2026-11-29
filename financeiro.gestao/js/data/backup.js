// Backup e restauração.
//
//  Exportar  → arquivo .financeirobackup baixado (é a proteção principal: fica fora do aparelho).
//  Validar   → o arquivo é conferido por completo (cabeçalho, checksum, cada registro, relações) sem gravar nada.
//  Restaurar → 1) uma CÓPIA DE SEGURANÇA dos dados atuais é gravada no aparelho (obrigatória: se falhar, nada muda);
//              2) os dados são substituídos numa ÚNICA transação, conferida antes de confirmar (tudo ou nada);
//              3) a restauração fica no histórico. A cópia permite desfazer.
//  Cópias    → ficam na loja "copias" (criadas antes de restaurar, atualizar e migrar). Nunca são sobrescritas.
import { abrir, transacao, transacaoEm, exportarDados, gravarCopia, LOJAS_DADOS, INFO, VERSAO_SCHEMA, VERSAO_BANCO, agoraISO } from "./database.js";
import { registrar } from "./historico.js";
import { lerInterna, gravarInterna } from "./configuracoes.js";
import { MIGRACOES } from "./migracoes.js";
import { CHAVES_INTERNAS } from "./padroes.js";
import { montarBackup, serializar, validarTextoBackup, bytesUtf8, EXTENSAO, LIMITE_BYTES, TABELAS_BACKUP } from "../nucleo/backup_formato.js";

export { EXTENSAO, LIMITE_BYTES };
export const MOTIVOS_COPIA = {
  antes_restauracao: "Antes de uma restauração",
  antes_atualizacao: "Antes de atualizar o aplicativo",
  antes_migracao: "Antes de atualizar a estrutura dos dados",
  manual: "Criada manualmente",
};
const CTX = () => ({ schemaAtual: VERSAO_SCHEMA, migracoes: MIGRACOES });
const p2 = (n) => String(n).padStart(2, "0");

/** "financeiro-gestao-backup-2026-11-29-1830.financeirobackup" (hora local). */
export function nomeArquivo(d = new Date(), sufixo = "") {
  return `financeiro-gestao-backup-${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${sufixo}${EXTENSAO}`;
}

/** Monta o backup completo dos dados atuais. */
export async function gerarBackup() {
  const db = await abrir();
  const { dados } = await exportarDados(db);
  const backup = await montarBackup(dados, { versaoApp: INFO.versao, schema: VERSAO_SCHEMA, banco: VERSAO_BANCO });
  const texto = serializar(backup);
  return { backup, texto, bytes: bytesUtf8(texto), nome: nomeArquivo() };
}

/** Registra que um backup foi exportado (data do último backup + histórico). */
export async function registrarExportacao(info) {
  await gravarInterna("ultimoBackupEm", agoraISO());
  await transacao(["historico"], "readwrite", (t) => registrar(t, { entidade: "backup", acao: "exportar", resumo: `Backup exportado (${info.bytes} bytes; ${Object.values(info.backup.contagem).reduce((a, b) => a + b, 0)} registros)`, depois: { contagem: info.backup.contagem, checksum: info.backup.integridade.checksum } }));
}

/** Lê e valida um arquivo escolhido pelo usuário. Não grava nada. */
export async function analisarArquivo(arquivo) {
  if (!arquivo) throw new Error("Escolha um arquivo de backup.");
  if (arquivo.size > LIMITE_BYTES) return { ok: false, erros: [`O arquivo tem mais de ${LIMITE_BYTES / 1024 / 1024} MB e não pode ser restaurado.`], avisos: [], resumo: null, dados: null, texto: null };
  let texto;
  try { texto = await arquivo.text(); } catch (_) { return { ok: false, erros: ["Não foi possível ler o arquivo escolhido."], avisos: [], resumo: null, dados: null, texto: null }; }
  return { ...(await validarTextoBackup(texto, CTX())), texto, nomeArquivo: arquivo.name };
}
export async function analisarTexto(texto) { return { ...(await validarTextoBackup(texto, CTX())), texto }; }

/**
 * Substitui os dados atuais pelos do backup validado. Revalida o texto (nunca confia só na análise anterior),
 * grava a cópia de segurança e só então troca tudo numa transação única.
 * @returns {Promise<{copiaId:number, contagem:object}>}
 */
export async function restaurar(texto, { origem = "arquivo" } = {}) {
  const v = await validarTextoBackup(texto, CTX());
  if (!v.ok) throw new Error("O backup não passou na validação: " + v.erros.slice(0, 3).join("; "));
  const db = await abrir();
  const copia = await gravarCopia(db, "antes_restauracao"); // se falhar, lança erro e NADA é alterado
  const esperado = Object.fromEntries(TABELAS_BACKUP.map((tb) => [tb, v.dados[tb].length]));
  await transacaoEm(db, LOJAS_DADOS, "readwrite", async (t) => {
    const internas = (await t.configuracoes.todos()).filter((c) => CHAVES_INTERNAS.includes(c.chave));
    for (const loja of LOJAS_DADOS) await t[loja].limpar();
    for (const loja of TABELAS_BACKUP) for (const reg of v.dados[loja]) await t[loja].salvar(reg);
    for (const c of internas) await t.configuracoes.salvar(c);
    for (const loja of TABELAS_BACKUP) { // conferência antes de confirmar: qualquer diferença desfaz tudo
      const n = loja === "configuracoes" ? (await t.configuracoes.todos()).filter((c) => !CHAVES_INTERNAS.includes(c.chave)).length : await t[loja].contar();
      if (n !== esperado[loja]) throw new Error(`Conferência da restauração falhou em ${loja} (${n} de ${esperado[loja]}). Nada foi alterado.`);
    }
    await registrar(t, { entidade: "backup", acao: "restaurar", resumo: `Dados restaurados de ${origem === "copia" ? "uma cópia de segurança" : "um arquivo"} (backup da versão ${v.resumo.versaoApp}, criado em ${v.resumo.criadoEm}). Cópia dos dados anteriores: nº ${copia.id}`, depois: { contagem: esperado, checksum: v.resumo.checksum, copiaAnterior: copia.id } });
  });
  return { copiaId: copia.id, contagem: esperado };
}

// ---------- cópias de segurança no aparelho ----------
export async function criarCopia(motivo = "manual") {
  if (!Object.hasOwn(MOTIVOS_COPIA, motivo)) throw new Error("Motivo de cópia desconhecido.");
  return gravarCopia(await abrir(), motivo);
}
/** Lista sem o conteúdo (mais recentes primeiro). */
export async function listarCopias() {
  const l = await transacao(["copias"], "readonly", (t) => t.copias.todos());
  return l.map(({ conteudo, ...resto }) => resto).sort((a, b) => b.id - a.id); // eslint-disable-line no-unused-vars
}
export const obterCopia = (id) => transacao(["copias"], "readonly", (t) => t.copias.obter(id));
export async function analisarCopia(id) {
  const c = await obterCopia(id);
  if (!c) return { ok: false, erros: ["Esta cópia não existe mais neste aparelho."], avisos: [], resumo: null, dados: null, texto: null };
  return { ...(await validarTextoBackup(c.conteudo, CTX())), texto: c.conteudo, copia: { id: c.id, motivo: c.motivo, criadoEm: c.criadoEm } };
}
/** Exclui uma cópia (só a pedido do usuário, com confirmação na tela). */
export async function removerCopia(id) {
  return transacao(["copias", "historico"], "readwrite", async (t) => {
    const c = await t.copias.obter(id);
    if (!c) return;
    await t.copias.remover(id);
    await registrar(t, { entidade: "backup", entidadeId: id, acao: "excluir", resumo: `Cópia de segurança nº ${id} excluída (${MOTIVOS_COPIA[c.motivo] || c.motivo}, ${c.criadoEm})` });
  });
}

/** Situação do backup para avisos: data do último exportado e se há dados que valem um backup. */
export async function situacao() {
  const ultimoBackupEm = await lerInterna("ultimoBackupEm");
  const temDados = await transacao(["receitas", "despesas", "orcamentos", "metas"], "readonly", async (t) =>
    (await t.receitas.contar()) + (await t.despesas.contar()) + (await t.orcamentos.contar()) + (await t.metas.contar()) > 0);
  const dias = ultimoBackupEm ? Math.floor((Date.now() - new Date(ultimoBackupEm).getTime()) / 864e5) : null;
  return { ultimoBackupEm, dias, temDados };
}
