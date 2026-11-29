// Migrações do banco (IndexedDB) — incrementais, numeradas 1..N e NUNCA destrutivas.
//
// Cada migração pode ter até três partes:
//   estrutura(db, tx)  cria lojas (object stores) e índices. Roda dentro do "onupgradeneeded" do IndexedDB.
//                      A versão NATIVA do banco é o maior número de migração que tem `estrutura`.
//   dados(t, ctx)      ajusta registros. Roda depois da abertura, numa transação própria (tudo ou nada), com uma
//                      cópia de segurança antes quando já há dados do usuário. A versão LÓGICA (schema) fica em
//                      configuracoes.schemaVersao.
//   backup(dados)      converte os dados de um backup do schema anterior para este (restaurar backups antigos).
//
// Regras: nunca apagar loja, índice ou banco; nunca reescrever uma migração já publicada; toda mudança de
// estrutura é uma migração NOVA com número seguinte; o build (tools/construir.mjs) confere banco/schema em versao.js.
// Este arquivo não usa nada do navegador no carregamento: o build e os testes o importam no Node.
import { CATEGORIAS_PADRAO, CONFIG_PADRAO } from "./padroes.js";

export const MIGRACOES = [
  {
    versao: 1,
    descricao: "Estrutura inicial: categorias, receitas, despesas, orçamentos, metas e suas movimentações, histórico, configurações e cópias de segurança; categorias e configurações padrão",
    estrutura(db) {
      const auto = { keyPath: "id", autoIncrement: true };
      db.createObjectStore("categorias", auto).createIndex("tipo", "tipo");
      const rec = db.createObjectStore("receitas", auto);
      rec.createIndex("data", "data");
      rec.createIndex("categoriaId", "categoriaId");
      const des = db.createObjectStore("despesas", auto);
      des.createIndex("data", "data");
      des.createIndex("categoriaId", "categoriaId");
      const orc = db.createObjectStore("orcamentos", auto);
      orc.createIndex("mes", ["ano", "mes"]);
      orc.createIndex("mesCategoria", ["ano", "mes", "categoriaId"], { unique: true });
      orc.createIndex("categoriaId", "categoriaId");
      db.createObjectStore("metas", auto).createIndex("status", "status");
      const mov = db.createObjectStore("movimentosMeta", auto);
      mov.createIndex("metaId", "metaId");
      mov.createIndex("data", "data");
      const his = db.createObjectStore("historico", auto);
      his.createIndex("quando", "quando");
      his.createIndex("entidade", "entidade");
      db.createObjectStore("configuracoes", { keyPath: "chave" });
      db.createObjectStore("copias", auto).createIndex("criadoEm", "criadoEm");
    },
    async dados(t, { agora }) { // idempotente: só cria o que não existe
      let criadas = 0;
      if ((await t.categorias.contar()) === 0) {
        for (const [i, c] of CATEGORIAS_PADRAO.entries()) {
          await t.categorias.adicionar({ nome: c.nome, tipo: c.tipo, ativo: true, icone: c.icone, ordem: i, criadoEm: agora, atualizadoEm: agora });
          criadas++;
        }
      }
      for (const [chave, valor] of Object.entries(CONFIG_PADRAO)) {
        if (!(await t.configuracoes.obter(chave))) await t.configuracoes.salvar({ chave, valor });
      }
      return `${criadas} categorias padrão e configurações iniciais`;
    },
    backup: (dados) => dados, // backups começam no schema 1: nada a converter
  },
];

export const versaoNativa = (lista = MIGRACOES) => Math.max(0, ...lista.filter((m) => m.estrutura).map((m) => m.versao));
export const versaoLogica = (lista = MIGRACOES) => Math.max(0, ...lista.map((m) => m.versao));
