// Validação dos registros GRAVADOS. A mesma regra vale para o que a interface grava e para o que um backup traz:
// um registro só entra no banco se passar por aqui. As mensagens dizem a tabela, o id e o campo, mas nunca repetem o
// conteúdo (descrições, valores), para que um relatório de erro possa ser compartilhado sem expor dados pessoais.
import { ehCentavos } from "./dinheiro.js";
import { dataValida, instanteValido, ehDiaInicio, mesValido } from "./datas.js";
import { ehPercentualAlerta } from "./orcamento.js";
import { CATEGORIAS_META, STATUS_META, TIPOS_MOVIMENTO } from "./metas.js";

export const LIMITES = { descricao: 80, observacao: 500, nomeCategoria: 40, nomeMeta: 60, icone: 16, resumo: 300 };
export const TIPOS_CATEGORIA = { receita: "Receita", despesa: "Despesa" };
export const TIPOS_RECEITA = { recebida: "Recebida", prevista: "Prevista" };
export const TIPOS_DESPESA = { variavel: "Variável", fixa: "Fixa" };
export const MOEDAS = { BRL: "Real (R$)", USD: "Dólar (US$)", EUR: "Euro (€)" };

/** Configurações do usuário (vão no backup) e suas regras. Chaves internas do app não entram aqui. */
export const REGRAS_CONFIG = {
  moeda: (v) => Object.hasOwn(MOEDAS, v),
  diaInicioMes: (v) => ehDiaInicio(v),
  percentualAlerta: (v) => ehPercentualAlerta(v),
  saldoInicial: (v) => ehCentavos(v, { negativo: true }),
  lembreteBackupDias: (v) => Number.isInteger(v) && v >= 0 && v <= 365,
};

const CONTROLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/; // eslint-disable-line no-control-regex
const CONTROLE_G = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g; // eslint-disable-line no-control-regex

/** Limpa um texto digitado: remove caracteres de controle e espaços nas pontas; em uma linha, quebras viram espaço. */
export function normalizarTexto(v, { multilinha = false } = {}) {
  let t = String(v ?? "").replace(/\r\n?/g, "\n").replace(CONTROLE_G, "");
  if (!multilinha) t = t.replace(/[\n\t]+/g, " ");
  return t.trim();
}
/** Forma usada para comparar nomes (sem acento, minúsculas, espaços simples). */
export const chaveNome = (s) => normalizarTexto(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ");

const ehId = (v) => Number.isSafeInteger(v) && v >= 1;
const ehBool = (v) => v === true || v === false;

function texto(erros, campo, v, { max, min = 1, multilinha = false }) {
  if (typeof v !== "string") return erros.push(`${campo}: precisa ser texto`);
  if (CONTROLE.test(v) || (!multilinha && /[\n\t]/.test(v))) return erros.push(`${campo}: contém caracteres não permitidos`);
  if (v !== v.trim()) return erros.push(`${campo}: espaços nas pontas`);
  if (v.length < min) return erros.push(min === 1 ? `${campo}: obrigatório` : `${campo}: muito curto`);
  if (v.length > max) erros.push(`${campo}: mais de ${max} caracteres`);
}
function data(erros, campo, v, { opcional = false } = {}) {
  if (opcional && v === null) return;
  if (!dataValida(v)) erros.push(`${campo}: data inválida`);
}
function instantes(erros, r, campos = ["criadoEm", "atualizadoEm"]) {
  for (const c of campos) if (!instanteValido(r[c])) erros.push(`${c}: data/hora inválida`);
}
function enumerado(erros, campo, v, mapa) {
  if (typeof v !== "string" || !Object.hasOwn(mapa, v)) erros.push(`${campo}: valor fora da lista`);
}
function centavos(erros, campo, v, opcoes) {
  if (!ehCentavos(v, opcoes)) erros.push(`${campo}: valor inválido (precisa ser inteiro em centavos${opcoes && opcoes.zero === false ? ", maior que zero" : ""})`);
}
function base(erros, r) {
  if (!r || typeof r !== "object" || Array.isArray(r)) { erros.push("registro inválido"); return false; }
  if (!ehId(r.id)) erros.push("id: precisa ser inteiro positivo");
  return true;
}
function camposExtras(erros, r, permitidos) {
  for (const k of Object.keys(r)) if (!permitidos.includes(k)) erros.push(`campo desconhecido: ${k}`);
}

export const CAMPOS = {
  categorias: ["id", "nome", "tipo", "ativo", "icone", "ordem", "criadoEm", "atualizadoEm"],
  receitas: ["id", "descricao", "valor", "categoriaId", "data", "tipo", "recorrente", "observacao", "criadoEm", "atualizadoEm"],
  despesas: ["id", "descricao", "valor", "categoriaId", "data", "tipo", "recorrente", "observacao", "orcamentoRelacionado", "criadoEm", "atualizadoEm"],
  orcamentos: ["id", "ano", "mes", "categoriaId", "limite", "observacao", "criadoEm", "atualizadoEm"],
  metas: ["id", "nome", "valorObjetivo", "valorAtual", "dataInicio", "dataObjetivo", "categoria", "status", "observacao", "criadoEm", "atualizadoEm"],
  movimentosMeta: ["id", "metaId", "tipo", "valor", "data", "observacao", "criadoEm"],
  historico: ["id", "quando", "entidade", "entidadeId", "acao", "resumo", "antes", "depois"],
};

export function validarCategoria(c) {
  const e = [];
  if (!base(e, c)) return e;
  camposExtras(e, c, CAMPOS.categorias);
  texto(e, "nome", c.nome, { max: LIMITES.nomeCategoria });
  enumerado(e, "tipo", c.tipo, TIPOS_CATEGORIA);
  if (!ehBool(c.ativo)) e.push("ativo: precisa ser verdadeiro ou falso");
  texto(e, "icone", c.icone, { max: LIMITES.icone });
  if (!Number.isSafeInteger(c.ordem) || c.ordem < 0) e.push("ordem: precisa ser inteiro ≥ 0");
  instantes(e, c);
  return e;
}

function lancamento(e, r, tipos) {
  texto(e, "descricao", r.descricao, { max: LIMITES.descricao });
  centavos(e, "valor", r.valor, { zero: false });
  if (!ehId(r.categoriaId)) e.push("categoriaId: precisa ser o id de uma categoria");
  data(e, "data", r.data);
  enumerado(e, "tipo", r.tipo, tipos);
  if (!ehBool(r.recorrente)) e.push("recorrente: precisa ser verdadeiro ou falso");
  texto(e, "observacao", r.observacao, { max: LIMITES.observacao, min: 0, multilinha: true });
  instantes(e, r);
}
export function validarReceita(r) {
  const e = [];
  if (!base(e, r)) return e;
  camposExtras(e, r, CAMPOS.receitas);
  lancamento(e, r, TIPOS_RECEITA);
  return e;
}
export function validarDespesa(d) {
  const e = [];
  if (!base(e, d)) return e;
  camposExtras(e, d, CAMPOS.despesas);
  lancamento(e, d, TIPOS_DESPESA);
  if (d.orcamentoRelacionado !== null && !ehId(d.orcamentoRelacionado)) e.push("orcamentoRelacionado: precisa ser null ou o id de um orçamento");
  return e;
}
export function validarOrcamento(o) {
  const e = [];
  if (!base(e, o)) return e;
  camposExtras(e, o, CAMPOS.orcamentos);
  if (!mesValido({ ano: o.ano, mes: o.mes })) e.push("ano/mes: período inválido");
  if (!ehId(o.categoriaId)) e.push("categoriaId: precisa ser o id de uma categoria");
  centavos(e, "limite", o.limite); // 0 é permitido: "planejei não gastar nada nesta categoria"
  texto(e, "observacao", o.observacao, { max: LIMITES.observacao, min: 0, multilinha: true });
  instantes(e, o);
  return e;
}
export function validarMeta(m) {
  const e = [];
  if (!base(e, m)) return e;
  camposExtras(e, m, CAMPOS.metas);
  texto(e, "nome", m.nome, { max: LIMITES.nomeMeta });
  centavos(e, "valorObjetivo", m.valorObjetivo, { zero: false });
  centavos(e, "valorAtual", m.valorAtual);
  data(e, "dataInicio", m.dataInicio);
  data(e, "dataObjetivo", m.dataObjetivo, { opcional: true });
  if (dataValida(m.dataInicio) && dataValida(m.dataObjetivo) && m.dataObjetivo < m.dataInicio) e.push("dataObjetivo: anterior à data de início");
  if (!CATEGORIAS_META.some((c) => c.id === m.categoria)) e.push("categoria: valor fora da lista");
  enumerado(e, "status", m.status, STATUS_META);
  texto(e, "observacao", m.observacao, { max: LIMITES.observacao, min: 0, multilinha: true });
  instantes(e, m);
  return e;
}
export function validarMovimento(mv) {
  const e = [];
  if (!base(e, mv)) return e;
  camposExtras(e, mv, CAMPOS.movimentosMeta);
  if (!ehId(mv.metaId)) e.push("metaId: precisa ser o id de uma meta");
  enumerado(e, "tipo", mv.tipo, TIPOS_MOVIMENTO);
  centavos(e, "valor", mv.valor, { zero: false });
  data(e, "data", mv.data);
  texto(e, "observacao", mv.observacao, { max: LIMITES.observacao, min: 0, multilinha: true });
  instantes(e, mv, ["criadoEm"]);
  return e;
}
const ehObjetoOuNulo = (v) => v === null || (typeof v === "object" && !Array.isArray(v));
export function validarHistorico(h) {
  const e = [];
  if (!base(e, h)) return e;
  camposExtras(e, h, CAMPOS.historico);
  if (!instanteValido(h.quando)) e.push("quando: data/hora inválida");
  if (typeof h.entidade !== "string" || !/^[a-zA-Z]{1,30}$/.test(h.entidade)) e.push("entidade: inválida");
  if (typeof h.acao !== "string" || !/^[a-zA-Z_]{1,30}$/.test(h.acao)) e.push("acao: inválida");
  if (h.entidadeId !== null && !ehId(h.entidadeId)) e.push("entidadeId: precisa ser null ou inteiro positivo");
  texto(e, "resumo", h.resumo, { max: LIMITES.resumo, min: 0 });
  if (!ehObjetoOuNulo(h.antes) || !ehObjetoOuNulo(h.depois)) e.push("antes/depois: precisam ser objeto ou null");
  return e;
}
export function validarConfig(c) {
  const e = [];
  if (!c || typeof c !== "object") return ["registro inválido"];
  if (!Object.hasOwn(REGRAS_CONFIG, c.chave)) return [`chave desconhecida: ${String(c.chave).slice(0, 40)}`];
  if (!REGRAS_CONFIG[c.chave](c.valor)) e.push(`${c.chave}: valor inválido`);
  if (Object.keys(c).some((k) => k !== "chave" && k !== "valor")) e.push("campo desconhecido");
  return e;
}

export const VALIDADORES = {
  categorias: validarCategoria,
  receitas: validarReceita,
  despesas: validarDespesa,
  orcamentos: validarOrcamento,
  metas: validarMeta,
  movimentosMeta: validarMovimento,
  historico: validarHistorico,
  configuracoes: validarConfig,
};

/** Erro de validação com a lista de problemas (a interface mostra a mensagem; os testes conferem a lista). */
export class ErroValidacao extends Error {
  constructor(mensagem, problemas = []) {
    super(mensagem);
    this.name = "ErroValidacao";
    this.problemas = problemas;
  }
}
/** Lança ErroValidacao se o registro tiver problemas. */
export function exigirValido(tabela, registro, rotulo = "Registro") {
  const problemas = VALIDADORES[tabela](registro);
  if (problemas.length) throw new ErroValidacao(`${rotulo} inválido: ${problemas.join("; ")}`, problemas);
}

/**
 * Regras ENTRE registros (referências e unicidade). Usadas na restauração e no diagnóstico de integridade.
 * @param {object} dados  { categorias, receitas, despesas, orcamentos, metas, movimentosMeta, historico, configuracoes }
 * @returns {string[]} problemas
 */
export function validarRelacoes(dados) {
  const p = [];
  const cat = new Map((dados.categorias || []).map((c) => [c.id, c]));
  const nomes = new Set();
  for (const c of dados.categorias || []) {
    const k = c.tipo + ":" + chaveNome(c.nome);
    if (nomes.has(k)) p.push(`categorias (id ${c.id}): nome repetido no mesmo tipo`);
    nomes.add(k);
  }
  const ref = (tabela, r, tipo) => {
    const c = cat.get(r.categoriaId);
    if (!c) p.push(`${tabela} (id ${r.id}): categoria ${r.categoriaId} não existe`);
    else if (c.tipo !== tipo) p.push(`${tabela} (id ${r.id}): categoria ${r.categoriaId} não é de ${tipo}`);
  };
  for (const r of dados.receitas || []) ref("receitas", r, "receita");
  for (const d of dados.despesas || []) ref("despesas", d, "despesa");
  const periodos = new Set();
  for (const o of dados.orcamentos || []) {
    ref("orcamentos", o, "despesa");
    const k = `${o.ano}-${o.mes}-${o.categoriaId}`;
    if (periodos.has(k)) p.push(`orcamentos (id ${o.id}): mais de um limite para a mesma categoria no mesmo mês`);
    periodos.add(k);
  }
  const metas = new Map((dados.metas || []).map((m) => [m.id, m]));
  const somaMov = new Map();
  for (const mv of dados.movimentosMeta || []) {
    if (!metas.has(mv.metaId)) { p.push(`movimentosMeta (id ${mv.id}): meta ${mv.metaId} não existe`); continue; }
    somaMov.set(mv.metaId, (somaMov.get(mv.metaId) || 0) + (mv.tipo === "aporte" ? mv.valor : -mv.valor));
  }
  for (const m of metas.values()) {
    if ((somaMov.get(m.id) || 0) !== m.valorAtual) p.push(`metas (id ${m.id}): valor atual não confere com as movimentações`);
  }
  const chaves = new Set();
  for (const c of dados.configuracoes || []) {
    if (chaves.has(c.chave)) p.push(`configuracoes: chave repetida (${String(c.chave).slice(0, 40)})`);
    chaves.add(c.chave);
  }
  return p;
}
