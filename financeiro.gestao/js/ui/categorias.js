// Categorias: criar, renomear, trocar ícone, desativar/reativar e excluir (só sem uso).
import { h } from "./dom.js";
import { cabecalho, cartao, botao, toast, modalFormulario, confirmar, campo, entradaTexto, vazio } from "./componentes.js";
import * as Cat from "../data/categorias.js";
import { TIPOS_CATEGORIA } from "../nucleo/validacao.js";

const SUGESTOES = ["🍔", "🛒", "⛽", "🚌", "🚗", "🏠", "💡", "📱", "💊", "🏥", "📚", "🎮", "🎬", "🍺", "✈️", "🛍️", "👕", "🐶", "👶", "🎁", "💇", "🏋️", "🔧", "📦", "💼", "💻", "➕", "🔁", "💰", "📈"];

async function formulario(tipo, cat = null) {
  const iconeInput = entradaTexto({ nome: "icone", valor: cat ? cat.icone : "", max: 16, placeholder: "🏷️" });
  const grade = h("div", { class: "grade-emojis", role: "group", "aria-label": "Sugestões de ícone" }, SUGESTOES.map((e) => h("button", { type: "button", class: "emoji", "aria-label": "Usar " + e, onClick: () => { iconeInput.value = e; } }, e)));
  const extras = [];
  if (cat) {
    extras.push({ rotulo: cat.ativo ? "Desativar" : "Reativar", estilo: "secundario", acao: cat.ativo ? "desativar-categoria" : "reativar-categoria", aoClicar: async () => { await Cat.atualizar(cat.id, { ativo: !cat.ativo }); return { ativo: !cat.ativo }; } });
    extras.push({ rotulo: "Excluir", estilo: "perigo-fantasma", icone: "lixeira", acao: "excluir-categoria", aoClicar: async () => {
      const u = await Cat.uso(cat.id), n = u.receitas + u.despesas + u.orcamentos;
      if (n) { toast(`“${cat.nome}” tem ${n} lançamento(s) ou orçamento(s) e não pode ser excluída — desative-a para escondê-la sem perder o histórico.`, "aviso", { duracao: 7000 }); return undefined; }
      if (!(await confirmar({ titulo: "Excluir a categoria?", mensagem: `“${cat.nome}” não tem uso e será excluída (fica registrado no histórico).`, ok: "Excluir", perigo: true }))) return undefined;
      await Cat.remover(cat.id);
      return { excluida: true };
    } });
  }
  return modalFormulario({
    titulo: cat ? "Editar categoria" : `Nova categoria de ${tipo}`, nome: "categoria", extras, rotuloOk: cat ? "Salvar" : "Criar",
    campos: [campo({ rotulo: "Nome", controle: entradaTexto({ nome: "nome", valor: cat ? cat.nome : "", max: 40, obrigatorio: true, placeholder: tipo === "despesa" ? "Ex.: Farmácia" : "Ex.: Aluguel recebido" }) }), campo({ rotulo: "Ícone (emoji)", controle: iconeInput }), grade],
    aoEnviar: async (form) => {
      const nome = form.elements.nome.value, icone = form.elements.icone.value;
      if (cat) { await Cat.atualizar(cat.id, { nome, icone }); return { salvo: true }; }
      return { id: await Cat.criar({ nome, tipo, icone }) };
    },
  });
}

export async function render(ctx) {
  const tipo = ctx.params.get("tipo") === "receita" ? "receita" : "despesa";
  const cats = await Cat.listar({ tipo });
  const recarregar = (msg) => (r) => { if (r) { toast(msg(r), "sucesso"); ctx.recarregar(); } };
  const nova = async () => recarregar(() => "Categoria criada.")(await formulario(tipo));
  const aba = (t) => h("a", { href: `#/configuracoes/categorias?tipo=${t}`, class: ["aba", tipo === t && "aba-ativa"], "aria-current": tipo === t ? "page" : null, dataset: { aba: t } }, TIPOS_CATEGORIA[t] === "Receita" ? "Receitas" : "Despesas");
  return h("div", { class: "tela tela-categorias" },
    cabecalho({ titulo: "Categorias", subtitulo: "Desativar esconde a categoria dos novos lançamentos sem apagar o histórico", acoes: [botao({ rotulo: "Nova categoria", icone: "mais", acao: "nova-categoria", aoClicar: nova })] }),
    h("nav", { class: "abas", "aria-label": "Tipo de categoria" }, aba("despesa"), aba("receita")),
    cartao({}, cats.length ? h("ul", { class: "lista lista-categorias-config" }, cats.map((c) => h("li", null,
      h("button", { type: "button", class: ["item-categoria", !c.ativo && "inativa"], dataset: { categoriaId: c.id, acao: "editar-categoria" }, onClick: async () => recarregar((r) => (r.excluida ? "Categoria excluída." : r.ativo === false ? "Categoria desativada." : r.ativo === true ? "Categoria reativada." : "Categoria salva."))(await formulario(tipo, c)) },
        h("span", { class: "categoria-icone", "aria-hidden": "true" }, c.icone), h("span", { class: "item-textos" }, h("strong", null, c.nome), c.ativo ? null : h("small", null, "Desativada")))))) : vazio({ icone: "categorias", titulo: "Nenhuma categoria", acao: botao({ rotulo: "Nova categoria", icone: "mais", aoClicar: nova }) })));
}
