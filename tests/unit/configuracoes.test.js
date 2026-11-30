// 11.5.1: catálogo central das configurações — toda configuração gravada é dado não confiável. Valor inválido vira o
// padrão seguro na leitura, é recusado na gravação e ignorado na restauração; só chaves do catálogo são consumidas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CATALOGO, PADROES, valorValido, resolver, conferirGravacao, filtrarRestauracao } from "../../js/data/configuracoes.js";
import { ler } from "./_app.js";

const MARCADOR = 'document.documentElement.dataset.xss=1';
const PAYLOADS = [`#a85e70"><img src=x onerror="${MARCADOR}">`, "<script>" + MARCADOR + "</script>", "javascript:" + MARCADOR, "url(javascript:x)", "url(x)",
  "red", "#fff", "#a85e70;color:red", "#a85e70 ", " #a85e70", "expression(x)", "#GGGGGG", "", "#a85e70\n"];
const config = (linhas) => resolver(linhas).config;

test("caso 1: cor_principal legítima é aceita (maiúsculas e minúsculas)", () => {
  for (const v of ["#a85e70", "#A85E70", "#000000", "#ffffff"]) assert.equal(config([{ chave: "cor_principal", valor: v }]).cor_principal, v);
});
test("casos 2 e 3: cor com HTML, JavaScript, url() ou fora do formato #RRGGBB → padrão (cor_principal e cor_fundo)", () => {
  for (const chave of ["cor_principal", "cor_fundo"]) for (const v of PAYLOADS) {
    const r = resolver([{ chave, valor: v }]); assert.equal(r.config[chave], PADROES[chave], `${chave} = ${JSON.stringify(v)}`); assert.deepEqual(r.invalidas, [chave]);
  }
});
test("casos 4, 5 e 6: nome_sistema vazio, só espaços, null, número, objeto, lista, longo demais → 'Salão.gestão'", () => {
  for (const v of ["", "   ", null, undefined, 5, 0, {}, [], ["x"], true, "x".repeat(41)]) assert.equal(config([{ chave: "nome_sistema", valor: v }]).nome_sistema, "Salão.gestão", JSON.stringify(v));
  assert.equal(config([{ chave: "nome_sistema", valor: "Studio Bela" }]).nome_sistema, "Studio Bela");
  assert.equal(config([{ chave: "nome_sistema", valor: "x".repeat(40) }]).nome_sistema, "x".repeat(40));
  assert.equal(config([{ chave: "nome_sistema", valor: "<b>Salão</b>" }]).nome_sistema, "<b>Salão</b>", "texto com sinais é um nome válido: quem mostra escapa (teste estático abaixo)");
});
test("caso 7: horário inválido → padrão; par início ≥ fim → os dois padrões", () => {
  for (const v of ["25:00", "8:00", "08:60", "", "08:00:00", "0800", null, 800, "08:00<img>"]) {
    assert.equal(config([{ chave: "agenda_inicio", valor: v }]).agenda_inicio, "08:00", JSON.stringify(v)); assert.equal(config([{ chave: "agenda_fim", valor: v }]).agenda_fim, "19:00", JSON.stringify(v));
  }
  assert.deepEqual(config([{ chave: "agenda_inicio", valor: "09:30" }, { chave: "agenda_fim", valor: "18:00" }]), { ...PADROES, agenda_inicio: "09:30", agenda_fim: "18:00" });
  const r = resolver([{ chave: "agenda_inicio", valor: "20:00" }, { chave: "agenda_fim", valor: "10:00" }]);
  assert.deepEqual([r.config.agenda_inicio, r.config.agenda_fim], ["08:00", "19:00"]); assert.deepEqual(r.invalidas, ["agenda_fim", "agenda_inicio"]);
});
test("caso 8: bloqueio_minutos fora da faixa ou não inteiro → padrão; 0 e vazio (desativado, como na 11.5) aceitos", () => {
  for (const v of ["721", "9999", "-1", "1e2", "30.5", "abc", " 30", null, 30]) assert.equal(config([{ chave: "bloqueio_minutos", valor: v }]).bloqueio_minutos, "30", JSON.stringify(v));
  for (const v of ["0", "720", "15", ""]) assert.equal(config([{ chave: "bloqueio_minutos", valor: v }]).bloqueio_minutos, v);
});
test("tema e backup automático: só valores conhecidos", () => {
  for (const v of ["roxo", "", "Escuro", null, '"><img>']) assert.equal(config([{ chave: "tema", valor: v }]).tema, "claro");
  assert.equal(config([{ chave: "tema", valor: "escuro" }]).tema, "escuro");
  for (const chave of ["backup_automatico", "backup_antes_atualizar"]) {
    for (const v of ["2", "sim", "", true, 1, null]) assert.equal(config([{ chave, valor: v }])[chave], "1", `${chave}=${JSON.stringify(v)}`);
    assert.equal(config([{ chave, valor: "0" }])[chave], "0");
  }
});
test("chaves técnicas: válidas passam; inválidas ficam ausentes (quem lê já trata); JSON quebrado não chega a JSON.parse", () => {
  const ok = config([{ chave: "schema_versao", valor: "2" }, { chave: "historico_versoes", valor: '[{"versao":"11.5.0"}]' }, { chave: "historico_migracoes", valor: "[]" }, { chave: "ultima_verificacao_atualizacao", valor: "2026-11-30 10:00:00" }]);
  assert.equal(ok.schema_versao, "2"); assert.equal(ok.historico_versoes, '[{"versao":"11.5.0"}]'); assert.equal(ok.ultima_verificacao_atualizacao, "2026-11-30 10:00:00");
  const ruim = resolver([{ chave: "schema_versao", valor: "x" }, { chave: "historico_versoes", valor: "{quebrado" }, { chave: "historico_migracoes", valor: '{"a":1}' }, { chave: "ultima_verificacao_atualizacao", valor: "<img src=x>" }]);
  for (const k of ["schema_versao", "historico_versoes", "historico_migracoes", "ultima_verificacao_atualizacao"]) assert.equal(ruim.config[k], undefined, k);
  assert.deepEqual(ruim.invalidas, ["historico_migracoes", "historico_versoes", "schema_versao", "ultima_verificacao_atualizacao"]);
});
test("chaves desconhecidas nunca são consumidas; linhas malformadas não quebram; sem linhas = padrões", () => {
  const r = resolver([{ chave: "__proto__", valor: "x" }, { chave: "constructor", valor: "x" }, { chave: "inventada", valor: "<img>" }, null, 5, "x", { valor: "sem chave" }]);
  assert.deepEqual(r.config, PADROES); assert.deepEqual(r.invalidas, []); assert.equal(Object.getPrototypeOf(r.config), Object.prototype);
  assert.deepEqual(resolver(undefined).config, PADROES); assert.deepEqual(resolver([]).config, PADROES);
  assert.equal(valorValido("inventada", "x"), false); assert.equal(valorValido("toString", "x"), false);
});
test("padrões do catálogo são os mesmos da 11.5 e todos são válidos", () => {
  assert.deepEqual(PADROES, { nome_sistema: "Salão.gestão", cor_principal: "#a85e70", cor_fundo: "#f7efe4", tema: "claro", bloqueio_minutos: "30", agenda_inicio: "08:00", agenda_fim: "19:00", backup_automatico: "1", backup_antes_atualizar: "1" });
  for (const [k, v] of Object.entries(PADROES)) assert.ok(valorValido(k, v), k);
  for (const d of Object.values(CATALOGO)) assert.ok(["salao", "local"].includes(d.escopo));
});
test("gravação: chave desconhecida ou valor inválido → erro (nada gravado); válido passa", () => {
  assert.throws(() => conferirGravacao("inventada", "x"), /desconhecida/);
  for (const [k, v] of [["cor_principal", PAYLOADS[0]], ["nome_sistema", ""], ["nome_sistema", "   "], ["tema", "roxo"], ["agenda_inicio", "25:00"], ["bloqueio_minutos", "721"]]) assert.throws(() => conferirGravacao(k, v), /inválido/, k);
  assert.doesNotThrow(() => conferirGravacao("cor_principal", "#123abc")); assert.doesNotThrow(() => conferirGravacao("historico_versoes", "[]"));
});
test("restauração: válidas gravadas, inválidas ignoradas (só o nome), técnicas nunca vêm do backup, desconhecidas preservadas", () => {
  const r = filtrarRestauracao([["cor_principal", PAYLOADS[0]], ["nome_sistema", ""], ["tema", "escuro"], ["agenda_inicio", "09:00"], ["schema_versao", "1"], ["historico_versoes", "[]"], ["chave_futura", "qualquer"]]);
  assert.deepEqual([...r.aceitas], [["tema", "escuro"], ["agenda_inicio", "09:00"], ["chave_futura", "qualquer"]]);
  assert.deepEqual(r.ignoradas, ["cor_principal", "nome_sistema"]);
});
test("ultima_verificacao_atualizacao é técnica: fora do backup (LOCAIS)", () => {
  assert.match(ler("js/data/backup.js"), /export const LOCAIS = \[[^\]]*"ultima_verificacao_atualizacao"/);
});
test("nenhum valor de configuração entra no HTML sem esc() (views.js e shell.js); CSS só recebe valores validados pelo catálogo", () => {
  const chaves = Object.keys(CATALOGO).join("|"), falhas = [];
  for (const arq of ["js/ui/views.js", "js/ui/shell.js", "js/app.js"]) {
    const src = ler(arq);
    for (const m of src.matchAll(new RegExp(String.raw`\$\{([^{}]*\b(?:c|cfg)\.(?:${chaves})\b[^{}]*)\}`, "g"))) {
      const linha = src.slice(0, m.index).split("\n").length, texto = src.split("\n")[linha - 1];
      if (/setProperty\(/.test(texto)) continue; // variável de CSS: só cor #RRGGBB validada chega aqui
      if (/\besc\(|\bopts\(|===|!==/.test(m[1])) continue; // escapado; opts() escapa; comparação não vira HTML
      falhas.push(`${arq}:${linha}: \${${m[1]}}`);
    }
  }
  assert.deepEqual(falhas, []);
  assert.doesNotMatch(ler("js/ui/shell.js"), /nome_sistema\[0\]/, "o shell não indexa o nome (quebrava com nome vazio)");
});
