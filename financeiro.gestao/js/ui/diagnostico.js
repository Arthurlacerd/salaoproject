// Diagnóstico: estado real de cada parte, relatório para copiar (sem dados pessoais) e controle de versões.
import { h } from "./dom.js";
import { icone } from "./icones.js";
import { cabecalho, cartao, botao, toast, confirmar, mensagemDeErro } from "./componentes.js";
import * as Diag from "../data/diagnostico.js";
import * as Atu from "../data/atualizacao.js";
import { INFO } from "../data/database.js";

const ICONES = { ok: "check", aviso: "alerta", erro: "alerta", indisponivel: "info" };

export async function render(ctx) {
  const itens = await Diag.executar();
  const versoes = await Atu.versoesEmCache();
  const texto = Diag.relatorio(itens);
  const resumo = itens.some((i) => i.estado === "erro") ? "erro" : itens.some((i) => i.estado === "aviso") ? "aviso" : "ok";
  const copiar = async () => {
    try { await navigator.clipboard.writeText(texto); toast("Relatório copiado.", "sucesso"); }
    catch (_) { const area = document.getElementById("relatorio-texto"); if (area) { area.hidden = false; area.select(); } toast("Copie o relatório no quadro abaixo.", "info"); }
  };
  return h("div", { class: "tela tela-diagnostico" },
    cabecalho({ titulo: "Diagnóstico", subtitulo: `Estado real de cada parte do aplicativo · ${INFO.sistema} ${INFO.versao}`, acoes: [botao({ rotulo: "Verificar de novo", icone: "atualizar", estilo: "secundario", acao: "rediagnosticar", aoClicar: () => ctx.recarregar() })] }),
    h("p", { class: ["diag-resumo", "diag-resumo-" + resumo], role: "status", dataset: { resumo } }, resumo === "ok" ? "Tudo funcionando." : resumo === "aviso" ? "Funcionando, com pontos de atenção abaixo." : "Há problemas: veja os itens marcados com ERRO."),
    cartao({}, h("ul", { class: "lista-diag" }, itens.map((i) => h("li", { class: ["diag", "diag-" + i.estado], dataset: { diag: i.id, estado: i.estado } },
      h("span", { class: "diag-icone", "aria-hidden": "true" }, icone(ICONES[i.estado], { tamanho: 18 })),
      h("span", { class: "diag-textos" }, h("span", { class: "diag-linha" }, h("strong", null, i.rotulo), h("span", { class: "diag-estado" }, Diag.ROTULO_ESTADO[i.estado])), h("small", null, i.detalhe)))))),
    cartao({ titulo: "Relatório", subtitulo: "Sem dados pessoais: pode ser enviado a quem dá suporte" },
      h("div", { class: "form-acoes" }, botao({ rotulo: "Copiar relatório", icone: "copiar", estilo: "secundario", acao: "copiar-relatorio", aoClicar: copiar })),
      h("textarea", { id: "relatorio-texto", class: "relatorio-texto", readonly: true, rows: 8, hidden: true, value: texto, "aria-label": "Relatório do diagnóstico" })),
    cartao({ titulo: "Versões do aplicativo", subtitulo: "Versões guardadas no aparelho (os dados não dependem delas)" },
      h("p", null, `Em uso: ${INFO.versao}. Guardadas: ${versoes.length ? versoes.join(", ") : "nenhuma (sem service worker)"}.`),
      h("div", { class: "form-acoes" },
        botao({ rotulo: "Verificar atualização", icone: "atualizar", acao: "verificar-atualizacao", aoClicar: async (e) => {
          const bt = e.currentTarget; bt.disabled = true;
          try { const r = await Atu.verificarAtualizacao(); toast(r.aguardando ? `Versão ${r.versao || "nova"} pronta para instalar: use o aviso no topo.` : "Você já está na versão mais recente.", r.aguardando ? "aviso" : "sucesso"); }
          catch (err) { toast("Não foi possível verificar: " + mensagemDeErro(err), "erro"); } finally { bt.disabled = false; }
        } }),
        versoes.length > 2 ? botao({ rotulo: "Remover versões antigas", estilo: "fantasma", acao: "remover-versoes", aoClicar: async () => {
          if (!(await confirmar({ titulo: "Remover versões antigas?", mensagem: "Mantém a versão em uso e a anterior. Só arquivos do aplicativo são removidos; seus dados não são tocados.", ok: "Remover" }))) return;
          const r = await Atu.removerVersoesAntigas(); toast(r.length ? `Removidas: ${r.join(", ")}.` : "Nada a remover.", "sucesso"); ctx.recarregar();
        } }) : null)));
}
