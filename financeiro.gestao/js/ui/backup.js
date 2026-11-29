// Backup e restauração: exportar (.financeirobackup), validar um arquivo, restaurar com confirmação e cópia de
// segurança, cópias guardadas no aparelho (baixar, restaurar, excluir) e desfazer a última restauração.
import { h, limpar } from "./dom.js";
import { icone } from "./icones.js";
import { cabecalho, cartao, botao, toast, modal, confirmar, aviso, par, caixa, vazio, mensagemDeErro } from "./componentes.js";
import * as Bkp from "../data/backup.js";
import { dataHoraBR } from "../nucleo/datas.js";

const kb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const ROTULOS = { categorias: "categorias", receitas: "receitas", despesas: "despesas", orcamentos: "orçamentos", metas: "metas", movimentosMeta: "movimentações de metas", historico: "registros no histórico", configuracoes: "configurações" };

/** Baixa um texto como arquivo (Blob local; nada sai do aparelho). */
export function baixarArquivo(texto, nome) {
  const url = URL.createObjectURL(new Blob([texto], { type: "application/octet-stream" }));
  const a = h("a", { href: url, download: nome, hidden: true });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function exportar() {
  const b = await Bkp.gerarBackup();
  baixarArquivo(b.texto, b.nome);
  await Bkp.registrarExportacao(b);
  return b;
}

function relatorio(an) {
  if (!an.ok) {
    return aviso({ tipo: "erro", titulo: "Este arquivo não pode ser restaurado", texto: "Nada foi alterado nos seus dados.",
      acoes: h("ul", { class: "lista-erros", dataset: { validacao: "falhou" } }, an.erros.slice(0, 12).map((e) => h("li", null, e)), an.erros.length > 12 ? h("li", null, `… e mais ${an.erros.length - 12}`) : null) });
  }
  const r = an.resumo, cont = Object.entries(r.contagem).filter(([, n]) => n > 0);
  return h("div", { class: "relatorio-backup", dataset: { validacao: "ok" } },
    aviso({ tipo: "sucesso", icone: "check", titulo: "Backup válido", texto: "Cabeçalho, checksum SHA-256, cada registro e as relações entre eles conferem." }),
    h("dl", { class: "pares" },
      par("Criado em", dataHoraBR(r.criadoEm)), par("Versão do aplicativo", r.versaoApp), par("Versão dos dados", `schema ${r.schema}`),
      par("Conteúdo", cont.map(([t, n]) => `${n} ${ROTULOS[t]}`).join(" · ") || "vazio"),
      par("Checksum", h("code", { class: "checksum" }, r.checksum.slice(0, 16) + "…"))),
    an.avisos.length ? h("ul", { class: "nota" }, an.avisos.map((a) => h("li", null, a))) : null);
}

/** Pergunta exigida antes de restaurar. Resolve com { baixarAntes } ou null. */
async function perguntarRestauracao() {
  const marca = caixa({ nome: "baixar-antes", rotulo: "Sim, baixar um backup dos dados atuais antes (recomendado)", marcado: true });
  const ok = await modal({
    titulo: "⚠️ Restaurar backup", tom: "atencao", classe: "modal-restaurar",
    conteudo: [h("p", { class: "destaque" }, "A restauração substituirá os dados atuais."), h("p", null, "Criar backup dos dados atuais antes de continuar?"), marca,
      h("p", { class: "texto-suave" }, "Além disso, uma cópia de segurança dos dados atuais é sempre guardada neste aparelho antes de restaurar: você pode desfazer a restauração depois.")],
    acoes: [{ rotulo: "Cancelar", valor: false, estilo: "secundario", acao: "cancelar" }, { rotulo: "Continuar", valor: true, acao: "continuar-restauracao", autofoco: true }],
  });
  return ok ? { baixarAntes: marca.querySelector("input").checked } : null;
}

async function executarRestauracao(texto, origem, ctx) {
  const resp = await perguntarRestauracao();
  if (!resp) return false;
  try {
    if (resp.baixarAntes) { const b = await exportar(); toast(`Backup dos dados atuais baixado (${b.nome}).`, "info"); }
    const r = await Bkp.restaurar(texto, { origem });
    toast(`Restauração concluída: ${r.contagem.receitas} receitas, ${r.contagem.despesas} despesas, ${r.contagem.orcamentos} orçamentos, ${r.contagem.metas} metas. Os dados anteriores estão na cópia nº ${r.copiaId}.`, "sucesso", { duracao: 9000 });
    ctx.recarregar();
    return true;
  } catch (e) {
    toast(`Restauração não realizada: ${mensagemDeErro(e)} Seus dados continuam como estavam.`, "erro");
    return false;
  }
}

export async function render(ctx) {
  const [s, copias] = await Promise.all([Bkp.situacao(), Bkp.listarCopias()]);
  const arquivo = h("input", { type: "file", accept: `${Bkp.EXTENSAO},.json,application/json,application/octet-stream`, name: "arquivo", id: "arquivo-backup", class: "entrada-arquivo" });
  const saidaAnalise = h("div", { class: "analise-backup", "aria-live": "polite" });
  let vez = 0;
  const analisar = async () => {
    const f = arquivo.files[0], eu = ++vez;
    limpar(saidaAnalise);
    if (!f) return;
    saidaAnalise.append(h("p", { class: "texto-suave" }, "Validando o arquivo…"));
    let an;
    try { an = await Bkp.analisarArquivo(f); } catch (e) { an = { ok: false, erros: [mensagemDeErro(e)], avisos: [] }; }
    if (eu !== vez) return; // outro arquivo foi escolhido: vale o último
    limpar(saidaAnalise);
    saidaAnalise.append(relatorio(an));
    if (an.ok) saidaAnalise.append(h("div", { class: "form-acoes" }, botao({ rotulo: "Restaurar este backup", icone: "enviar", acao: "restaurar-arquivo", aoClicar: async () => { if (await executarRestauracao(an.texto, "arquivo", ctx)) arquivo.value = ""; } })));
  };
  arquivo.addEventListener("change", analisar);

  const ultimaRestauracao = copias.find((c) => c.motivo === "antes_restauracao");
  const listaCopias = copias.length ? h("ul", { class: "lista lista-copias" }, copias.map((c) => h("li", { class: "item-copia", dataset: { copiaId: c.id, motivo: c.motivo } },
    h("div", { class: "item-textos" }, h("strong", null, `Nº ${c.id} · ${Bkp.MOTIVOS_COPIA[c.motivo] || c.motivo}`), h("small", null, `${dataHoraBR(c.criadoEm)} · versão ${c.versaoApp} · ${kb(c.bytes)} · ${c.contagem.receitas} receitas, ${c.contagem.despesas} despesas`)),
    h("div", { class: "item-acoes" },
      botao({ rotulo: "Baixar", estilo: "fantasma", pequeno: true, icone: "baixar", acao: "baixar-copia", aoClicar: async () => { const x = await Bkp.obterCopia(c.id); if (x) baixarArquivo(x.conteudo, Bkp.nomeArquivo(new Date(x.criadoEm), `-copia-${c.id}`)); } }),
      botao({ rotulo: "Restaurar", estilo: "secundario", pequeno: true, acao: "restaurar-copia", aoClicar: async () => {
        const an = await Bkp.analisarCopia(c.id);
        if (!an.ok) return toast("Esta cópia não pode ser restaurada: " + an.erros[0], "erro");
        await executarRestauracao(an.texto, "copia", ctx);
      } }),
      botao({ rotulo: "Excluir", estilo: "perigo-fantasma", pequeno: true, icone: "lixeira", acao: "excluir-copia", titulo: "Excluir esta cópia", aoClicar: async () => {
        if (!(await confirmar({ titulo: "Excluir a cópia?", mensagem: `A cópia nº ${c.id} (${Bkp.MOTIVOS_COPIA[c.motivo] || c.motivo}) será excluída deste aparelho. Seus dados atuais não mudam.`, ok: "Excluir", perigo: true }))) return;
        await Bkp.removerCopia(c.id); toast("Cópia excluída.", "sucesso"); ctx.recarregar();
      } }))))) : vazio({ icone: "cofre", titulo: "Nenhuma cópia de segurança ainda", texto: "Elas são criadas automaticamente antes de restaurar um backup e antes de atualizar o aplicativo." });

  return h("div", { class: "tela tela-backup" },
    cabecalho({ titulo: "Backup e restauração", subtitulo: "Seus dados ficam só neste aparelho — o backup é a proteção contra perda" }),
    cartao({ titulo: "Exportar backup", subtitulo: s.ultimoBackupEm ? `Último backup exportado: ${dataHoraBR(s.ultimoBackupEm)} (há ${s.dias} dia(s))` : "Nenhum backup exportado ainda" },
      h("p", null, `Gera um arquivo ${Bkp.EXTENSAO} com todos os seus dados (receitas, despesas, categorias, orçamentos, metas, histórico e preferências), com checksum para conferir a integridade. Guarde-o fora do aparelho (nuvem, e-mail para você mesmo, computador).`),
      h("div", { class: "form-acoes" }, botao({ rotulo: "Exportar backup", icone: "baixar", acao: "exportar-backup", aoClicar: async (e) => {
        const bt = e.currentTarget; bt.disabled = true;
        try { const b = await exportar(); toast(`Backup exportado: ${b.nome} (${kb(b.bytes)}).`, "sucesso"); ctx.recarregar(); } catch (err) { toast("Não foi possível exportar: " + mensagemDeErro(err), "erro"); bt.disabled = false; }
      } }))),
    cartao({ titulo: "Importar e restaurar", subtitulo: "Escolha um arquivo para validar. Nada é alterado até você confirmar." },
      h("label", { for: "arquivo-backup", class: "rotulo-arquivo" }, icone("enviar", { tamanho: 18 }), h("span", null, "Escolher arquivo de backup")), arquivo, saidaAnalise),
    ultimaRestauracao ? cartao({ titulo: "Desfazer a última restauração", classe: "cartao-desfazer" },
      h("p", null, `Volta os dados ao estado de antes da última restauração (cópia nº ${ultimaRestauracao.id}, de ${dataHoraBR(ultimaRestauracao.criadoEm)}). Isso também é uma restauração: o estado atual é guardado antes.`),
      h("div", { class: "form-acoes" }, botao({ rotulo: "Desfazer a última restauração", estilo: "secundario", icone: "atualizar", acao: "desfazer-restauracao", aoClicar: async () => {
        const an = await Bkp.analisarCopia(ultimaRestauracao.id);
        if (!an.ok) return toast("Esta cópia não pode ser restaurada: " + an.erros[0], "erro");
        await executarRestauracao(an.texto, "copia", ctx);
      } }))) : null,
    cartao({ titulo: "Cópias de segurança neste aparelho", subtitulo: "Não substituem o backup exportado: somem se os dados do navegador forem limpos" }, listaCopias));
}
