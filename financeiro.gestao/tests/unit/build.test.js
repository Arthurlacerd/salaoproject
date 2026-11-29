// O build aprova o repositório e REPROVA cada tipo de publicação perigosa (numa cópia temporária).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { construir } from "../../tools/construir.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
function copia() {
  const d = mkdtempSync(path.join(tmpdir(), "financeiro-build-"));
  for (const f of ["index.html", "manifest.webmanifest", "sw.js", "css", "js", "assets", "docs"]) cpSync(path.join(RAIZ, f), path.join(d, f), { recursive: true });
  return d;
}
const editar = (d, f, fn) => writeFileSync(path.join(d, f), fn(readFileSync(path.join(d, f), "utf8")));

test("o repositório passa no build em modo verificação (lista de cache e hashes em dia)", async () => {
  const r = await construir({ raiz: RAIZ, verificar: true });
  assert.deepEqual(r.erros, []);
  assert.ok(r.ok.length >= 5);
});

const CASOS = [
  ["arquivo alterado sem rodar o build", true, (d) => editar(d, "js/router.js", (t) => t + "\n// mudança\n"), /desatualizado.*router\.js/],
  ["referência a arquivo inexistente", false, (d) => editar(d, "index.html", (t) => t.replace("</head>", '<link rel="stylesheet" href="css/nao-existe.css">\n</head>')), /não existe/],
  ["referência absoluta (quebra em subpasta)", false, (d) => editar(d, "index.html", (t) => t.replace('href="css/style.css"', 'href="/css/style.css"')), /absoluto ou externo/],
  ["dependência externa (CDN)", false, (d) => editar(d, "js/app.js", (t) => 'import "https://cdn.exemplo.com/lib.js";\n' + t), /absoluto ou externo/],
  ["manifest com id (mudaria a identidade do app instalado)", false, (d) => editar(d, "manifest.webmanifest", (t) => t.replace('"name"', '"id": "./",\n  "name"')), /não use “id”/],
  ["service worker acessando o IndexedDB", false, (d) => editar(d, "sw.js", (t) => t + "\nindexedDB.open('x');\n"), /NÃO pode acessar o IndexedDB/],
  ["service worker apagando caches de outras versões/apps", false, (d) => editar(d, "sw.js", (t) => t + "\nself.addEventListener('activate', async () => { for (const k of await caches.keys()) await caches.delete(k); });\n"), /só pode apagar o cache da PRÓPRIA instalação|não deve percorrer os caches/],
  ["service worker assumindo sem pedido da página", false, (d) => editar(d, "sw.js", (t) => t.replace("self.addEventListener(\"activate\"", "self.skipWaiting();\nself.addEventListener(\"activate\"")), /skipWaiting fora do pedido/],
  ["migração destrutiva", false, (d) => editar(d, "js/data/migracoes.js", (t) => t.replace("estrutura(db) {", "estrutura(db) {\n      db.deleteObjectStore(\"x\");")), /destrutiva/],
  ["banco em versao.js diferente das migrações", false, (d) => editar(d, "js/versao.js", (t) => t.replace('"banco": 1', '"banco": 2')), /banco=2/],
  ["versão fora do padrão MAJOR.MINOR.PATCH", false, (d) => editar(d, "js/versao.js", (t) => t.replace(/"versao": "[^"]+"/, '"versao": "1.0"')), /MAJOR\.MINOR\.PATCH/],
  ["script embutido no index.html", false, (d) => editar(d, "index.html", (t) => t.replace("</body>", "<script>alert(1)</script>\n</body>")), /script embutido/],
  ["CSP afrouxada", false, (d) => editar(d, "index.html", (t) => t.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")), /unsafe-inline/],
  ["short_name longo demais para o Android", false, (d) => editar(d, "manifest.webmanifest", (t) => t.replace('"short_name": "Financeiro"', '"short_name": "Financeiro Gestão Pessoal"')), /short_name/],
];
for (const [nome, verificar, quebrar, esperado] of CASOS) {
  test(`reprova: ${nome}`, async () => {
    const d = copia();
    try {
      quebrar(d);
      const r = await construir({ raiz: d, verificar });
      assert.ok(r.erros.some((e) => esperado.test(e)), `erros: ${r.erros.join(" | ") || "(nenhum)"}`);
    } finally { rmSync(d, { recursive: true, force: true }); }
  });
}
