// Inicialização do FINANCEIRO.GESTÃO (carregada por app.js depois de garantir js/versao.js).
//
// Ordem: versão → moldura → banco (abre e aplica migrações de estrutura, com cópia antes) → migrações de dados (com
// cópia antes) → configurações → service worker → telas. Qualquer falha mostra uma tela clara e NÃO altera dados.
//
// Shell de outro aplicativo: neste mesmo endereço (GitHub Pages) pode existir o Salão.gestão, cujo service worker
// responde qualquer navegação dentro de /salaoproject/ com o index.html DELE. Como os caminhos são relativos, essa
// página acaba carregando o nosso js/app.js. Por isso o app monta a interface inteira sozinho, garante os próprios
// estilos e, assim que o NOSSO service worker estiver ativo, recarrega UMA vez para abrir com o nosso index.html.
import { h } from "./ui/dom.js";
import { montarShell, telaMensagem } from "./ui/shell.js";
import { botao, toast } from "./ui/componentes.js";
import * as Rota from "./router.js";
import * as Atu from "./data/atualizacao.js";
import * as Db from "./data/database.js";
import { registrarTelas } from "./telas.js";

const ESTILOS = ["css/style.css", "css/componentes.css", "css/dashboard.css"];
const shellProprio = () => !!document.querySelector('meta[name="aplicativo"][content="financeiro.gestao"]');

function garantirShell() {
  if (shellProprio()) return true;
  const raiz = new URL("../", import.meta.url);
  for (const css of ESTILOS) {
    const href = new URL(css, raiz).href;
    if (![...document.querySelectorAll('link[rel="stylesheet"]')].some((l) => l.href === href)) document.head.append(h("link", { rel: "stylesheet", href }));
  }
  document.title = "FINANCEIRO.GESTÃO";
  return false;
}

/** Recarrega uma única vez (trava na sessão) quando o nosso service worker assume a pasta do app. */
async function corrigirShellAlheio(reg) {
  if (!reg) return;
  const ativo = await Atu.esperarAtivo(reg);
  if (!ativo) return;
  let ultima = 0;
  try { ultima = Number(sessionStorage.getItem("financeiro_recarga_shell")) || 0; sessionStorage.setItem("financeiro_recarga_shell", String(Date.now())); } catch (_) { /* sem sessionStorage: segue */ }
  if (Date.now() - ultima > 30000) location.reload();
}

function telaErroInicial(e) {
  const cod = e && e.codigo;
  if (cod === "VERSAO_BANCO") {
    return telaMensagem({ titulo: "Atualize o aplicativo", texto: e.message, detalhe: "Seus dados estão intactos. Abra o aplicativo com internet para receber a versão mais nova.",
      acoes: [botao({ rotulo: "Tentar de novo", aoClicar: () => location.reload() })] });
  }
  if (cod === "SEM_INDEXEDDB") return telaMensagem({ titulo: "Armazenamento indisponível", texto: e.message, detalhe: "Use um navegador atualizado (Chrome, Edge, Firefox ou Safari) fora do modo privado." });
  if (cod === "BLOQUEADO") return telaMensagem({ titulo: "Outra aba está aberta", texto: e.message, acoes: [botao({ rotulo: "Tentar de novo", aoClicar: () => location.reload() })] });
  return telaMensagem({ titulo: "Não foi possível abrir os dados", texto: String((e && e.message) || e), detalhe: "Nenhum dado foi apagado ou alterado. Recarregue a página; se continuar, abra Configurações › Diagnóstico.",
    acoes: [botao({ rotulo: "Recarregar", aoClicar: () => location.reload() })] });
}

async function iniciar() {
  const proprio = garantirShell();
  const conteudo = montarShell();
  try {
    await Db.abrir();
    await Db.executarMigracoes(); // cópia de segurança antes, se já houver dados
    await Db.registrarVersaoEmUso();
  } catch (e) {
    console.error(e);
    telaErroInicial(e);
    Atu.registrar(); // mesmo com erro, permite receber uma versão corrigida
    return;
  }
  Db.aoMudarVersao(() => telaMensagem({ titulo: "O aplicativo foi atualizado em outra aba", texto: "Para continuar com segurança, recarregue esta página.", acoes: [botao({ rotulo: "Recarregar", aoClicar: () => location.reload() })] }));
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (_) { /* opcional */ }

  registrarTelas(Rota.registrar);
  await Rota.iniciar(conteudo);

  const reg = await Atu.registrar();
  if (!proprio) corrigirShellAlheio(reg);
  if (!navigator.onLine) toast("Você está offline. O aplicativo e os seus dados continuam funcionando.", "info");
}

iniciar().catch((e) => { console.error(e); telaErroInicial(e); });
