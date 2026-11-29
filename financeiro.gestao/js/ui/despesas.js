// Tela de despesas (lista do mês, formulário com prévia do orçamento e avisos de despesa não planejada/excesso).
import { renderLista, abrirFormulario } from "./lancamentos.js";

export const render = (ctx) => renderLista("despesa", ctx);
export const abrirNovaDespesa = (ctx) => abrirFormulario("despesa", ctx, null);
