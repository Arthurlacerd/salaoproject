// Tela de receitas (lista do mês, formulário de nova/edição).
import { renderLista, abrirFormulario } from "./lancamentos.js";

export const render = (ctx) => renderLista("receita", ctx);
export const abrirNovaReceita = (ctx) => abrirFormulario("receita", ctx, null);
