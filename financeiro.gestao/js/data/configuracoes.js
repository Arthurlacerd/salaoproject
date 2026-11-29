// Configurações do usuário (moeda, mês financeiro, alerta, saldo inicial, lembrete de backup) e chaves internas.
// Ficam no IndexedDB (loja "configuracoes"), nunca no localStorage. Toda mudança do usuário vai para o histórico.
import { transacao } from "./database.js";
import { registrar } from "./historico.js";
import { CONFIG_PADRAO, CHAVES_INTERNAS } from "./padroes.js";
import { REGRAS_CONFIG, ErroValidacao } from "../nucleo/validacao.js";

export const ROTULOS_CONFIG = {
  moeda: "Moeda",
  diaInicioMes: "Início do mês financeiro",
  percentualAlerta: "Alerta de orçamento (%)",
  saldoInicial: "Saldo inicial",
  lembreteBackupDias: "Lembrete de backup (dias)",
};

/** Configuração completa (valores gravados válidos; o que faltar ou estiver inválido usa o padrão). */
export async function ler() {
  const regs = await transacao(["configuracoes"], "readonly", (t) => t.configuracoes.todos());
  const c = { ...CONFIG_PADRAO };
  for (const r of regs) if (Object.hasOwn(CONFIG_PADRAO, r.chave) && REGRAS_CONFIG[r.chave](r.valor)) c[r.chave] = r.valor;
  return c;
}

/** Grava uma configuração do usuário (validada) e registra antes/depois no histórico. */
export async function definir(chave, valor) {
  if (!Object.hasOwn(REGRAS_CONFIG, chave)) throw new ErroValidacao(`Configuração desconhecida: ${chave}`);
  if (!REGRAS_CONFIG[chave](valor)) throw new ErroValidacao(`Valor inválido para ${ROTULOS_CONFIG[chave] || chave}.`);
  return transacao(["configuracoes", "historico"], "readwrite", async (t) => {
    const atual = await t.configuracoes.obter(chave);
    const antes = atual ? atual.valor : CONFIG_PADRAO[chave];
    if (JSON.stringify(antes) === JSON.stringify(valor)) return false;
    await t.configuracoes.salvar({ chave, valor });
    await registrar(t, { entidade: "configuracao", acao: "alterar", resumo: `${ROTULOS_CONFIG[chave] || chave} alterado`, antes: { chave, valor: antes }, depois: { chave, valor } });
    return true;
  });
}

/** Chaves internas do aparelho (não são do usuário, não vão no backup, não entram no histórico). */
export async function lerInterna(chave) {
  if (!CHAVES_INTERNAS.includes(chave)) throw new Error(`Chave interna desconhecida: ${chave}`);
  const r = await transacao(["configuracoes"], "readonly", (t) => t.configuracoes.obter(chave));
  return r ? r.valor : null;
}
export async function gravarInterna(chave, valor) {
  if (!CHAVES_INTERNAS.includes(chave)) throw new Error(`Chave interna desconhecida: ${chave}`);
  return transacao(["configuracoes"], "readwrite", (t) => t.configuracoes.salvar({ chave, valor }));
}
