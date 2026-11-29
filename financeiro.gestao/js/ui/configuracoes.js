// Configurações: preferências (moeda, mês financeiro, alerta, saldo inicial, lembrete de backup) e acesso a
// categorias, backup e restauração, diagnóstico e informações do aplicativo.
import { h } from "./dom.js";
import { icone } from "./icones.js";
import { cabecalho, cartao, botao, toast, confirmar, campo, seletor, entradaValor, aviso, mensagemDeErro } from "./componentes.js";
import * as Cfg from "../data/configuracoes.js";
import { MOEDAS, ErroValidacao } from "../nucleo/validacao.js";
import { paraCentavos, paraTexto } from "../nucleo/dinheiro.js";
import { INFO, VERSAO_SCHEMA, VERSAO_BANCO } from "../data/database.js";
import { dataBR } from "../nucleo/datas.js";

const MENU = [
  { href: "#/configuracoes/categorias", icone: "categorias", titulo: "Categorias", texto: "Criar, renomear, desativar categorias de receita e despesa" },
  { href: "#/configuracoes/backup", icone: "baixar", titulo: "Backup e restauração", texto: "Exportar, validar e restaurar seus dados; cópias de segurança" },
  { href: "#/configuracoes/diagnostico", icone: "escudo", titulo: "Diagnóstico", texto: "Banco de dados, modo offline, cache, armazenamento, atualização" },
  { href: "#/historico", icone: "historico", titulo: "Histórico", texto: "Lançamentos e todas as alterações registradas" },
  { href: "#/configuracoes/sobre", icone: "info", titulo: "Sobre o aplicativo", texto: `${INFO.sistema} ${INFO.versao} · privacidade` },
];

/** Saldo inicial aceita sinal: "-1.500,00" = saldo negativo (conta no vermelho). */
function lerSaldoInicial(t) {
  const txt = String(t || "").trim();
  if (!txt) return 0;
  const neg = /^[-−]/.test(txt);
  const c = paraCentavos(txt.replace(/^[-−]\s*/, ""));
  return Number.isSafeInteger(c) ? (neg ? -c : c) : NaN;
}

export async function render(ctx) {
  const cfg = ctx.cfg;
  const saldo = entradaValor({ nome: "saldoInicial", valor: null, obrigatorio: false, placeholder: "0,00" });
  saldo.value = cfg.saldoInicial ? paraTexto(cfg.saldoInicial) : "";
  const form = h("form", { class: "formulario formulario-config", name: "preferencias", novalidate: true },
    h("div", { class: "campos-linha" },
      campo({ rotulo: "Moeda", controle: seletor({ nome: "moeda", valor: cfg.moeda, opcoes: Object.entries(MOEDAS).map(([valor, rotulo]) => ({ valor, rotulo })) }), ajuda: "Só muda o símbolo exibido; os valores não são convertidos." }),
      campo({ rotulo: "Início do mês financeiro", controle: seletor({ nome: "diaInicioMes", valor: cfg.diaInicioMes, opcoes: Array.from({ length: 28 }, (_, i) => ({ valor: i + 1, rotulo: i === 0 ? "Dia 1 (mês do calendário)" : `Dia ${i + 1}` })) }), ajuda: "Ex.: dia 5 se o seu mês começa quando o salário cai." })),
    h("div", { class: "campos-linha" },
      campo({ rotulo: "Alerta de orçamento", controle: seletor({ nome: "percentualAlerta", valor: cfg.percentualAlerta, opcoes: [50, 60, 70, 75, 80, 85, 90, 95, 100].concat([cfg.percentualAlerta]).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b).map((p) => ({ valor: p, rotulo: `${p}% do limite` })) }), ajuda: "A categoria fica 🟡 “próxima do limite” a partir deste ponto." }),
      campo({ rotulo: "Lembrete de backup", controle: seletor({ nome: "lembreteBackupDias", valor: cfg.lembreteBackupDias, opcoes: [{ valor: 0, rotulo: "Não lembrar" }, ...[7, 15, 30].concat([cfg.lembreteBackupDias]).filter((v, i, a) => v && a.indexOf(v) === i).sort((a, b) => a - b).map((d) => ({ valor: d, rotulo: `Após ${d} dias sem backup` }))] }) })),
    campo({ rotulo: "Saldo inicial", controle: saldo, ajuda: "O dinheiro que você já tinha antes do primeiro lançamento (use − para saldo negativo). Entra só no “Saldo atual”." }),
    h("div", { class: "form-acoes" }, botao({ rotulo: "Salvar preferências", tipo: "submit", acao: "salvar-preferencias" })));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const bt = form.querySelector("[type=submit]");
    bt.disabled = true;
    try {
      const novo = {
        moeda: form.elements.moeda.value,
        diaInicioMes: Number(form.elements.diaInicioMes.value),
        percentualAlerta: Number(form.elements.percentualAlerta.value),
        lembreteBackupDias: Number(form.elements.lembreteBackupDias.value),
        saldoInicial: lerSaldoInicial(form.elements.saldoInicial.value),
      };
      if (!Number.isSafeInteger(novo.saldoInicial)) throw new ErroValidacao("Saldo inicial inválido. Exemplo: 1.500,00 ou -200,00.");
      if (novo.diaInicioMes !== cfg.diaInicioMes && !(await confirmar({ titulo: "Mudar o início do mês?", mensagem: `Com o mês começando no dia ${novo.diaInicioMes}, os lançamentos passam a ser agrupados em outros meses nos relatórios e no orçamento. Nenhum lançamento é alterado, e a mudança fica no histórico.`, ok: "Mudar" }))) return;
      let mudou = 0;
      for (const [k, v] of Object.entries(novo)) if (await Cfg.definir(k, v)) mudou++;
      toast(mudou ? "Preferências salvas." : "Nada mudou.", mudou ? "sucesso" : "info");
      ctx.recarregar();
    } catch (err) { toast(mensagemDeErro(err), "erro"); } finally { bt.disabled = false; }
  });
  return h("div", { class: "tela tela-configuracoes" },
    cabecalho({ titulo: "Configurações" }),
    cartao({ titulo: "Preferências" }, form),
    h("nav", { class: "menu-config", "aria-label": "Mais configurações" }, MENU.map((m) => h("a", { href: m.href, class: "menu-config-item", dataset: { acao: "menu-" + m.href.split("/").pop() } },
      h("span", { class: "menu-config-icone" }, icone(m.icone, { tamanho: 22 })),
      h("span", { class: "menu-config-textos" }, h("strong", null, m.titulo), h("small", null, m.texto)),
      icone("direita", { tamanho: 18, classe: "menu-config-seta" })))));
}

export async function renderSobre() {
  return h("div", { class: "tela tela-sobre" },
    cabecalho({ titulo: "Sobre o aplicativo" }),
    cartao({ titulo: `${INFO.sistema} ${INFO.versao}`, subtitulo: `Versão de ${dataBR(INFO.data)} · banco v${VERSAO_BANCO} · dados (schema) v${VERSAO_SCHEMA}` },
      h("p", null, "Gestor financeiro pessoal que compara o que você PLANEJOU com o que REALIZOU — sem julgar e sem bloquear gastos."),
      h("h3", { class: "subtitulo-secao" }, "Novidades desta versão"),
      h("ul", { class: "lista-pontos" }, (INFO.alteracoes || []).map((a) => h("li", null, a)))),
    cartao({ titulo: "Privacidade" },
      h("ul", { class: "lista-pontos" },
        h("li", null, "Seus dados financeiros ficam somente neste dispositivo (IndexedDB do navegador)."),
        h("li", null, "Nada é enviado para servidores: sem conta, sem anúncios, sem rastreamento, sem analytics."),
        h("li", null, "O aplicativo funciona offline. A internet só é usada para baixar versões novas do próprio aplicativo."),
        h("li", null, "Faça backups: limpar os dados do navegador ou desinstalar o aplicativo apaga os dados deste aparelho."))),
    aviso({ tipo: "info", texto: "Valores são guardados em centavos inteiros (R$ 10,50 = 1050), sem arredondamentos de ponto flutuante." }));
}
