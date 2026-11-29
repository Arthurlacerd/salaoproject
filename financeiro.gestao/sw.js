// Service worker do FINANCEIRO.GESTÃO — guarda os ARQUIVOS do aplicativo para abrir offline. Nunca toca nos dados.
//
// Regras (conferidas pelo build e pelos testes):
//  1. Cache por versão: "financeiro-gestao-v<versão>". A versão em uso nunca é alterada enquanto outra se instala.
//  2. Instalação tudo-ou-nada: cada arquivo é baixado e conferido pelo SHA-256 gerado no build (js/versao.js). Um
//     único arquivo divergente (publicação pela metade, CDN desatualizada) faz a versão nova ser recusada inteira.
//  3. Nunca atualiza sozinho: a versão nova fica aguardando até a página pedir ("pular-espera"), o que ela só faz
//     depois de gravar uma cópia de segurança dos dados.
//  4. Nunca apaga versões antigas por conta própria (o usuário pode removê-las em Diagnóstico).
//  5. NUNCA acessa o IndexedDB nem o localStorage. Os dados financeiros não passam por aqui.
//  6. Mesma origem que outro app (Salão.gestão): só responde pedidos DENTRO da pasta deste app e só mexe nos caches
//     com o prefixo deste app.
importScripts("js/versao.js");
const V = self.FINANCEIRO_VERSAO;
const PREFIXO = "financeiro-gestao-v", CACHE = PREFIXO + V.versao, META = "financeiro-gestao-meta";
const ARQUIVOS = [...new Set(["index.html", ...V.arquivos])];
const RAIZ = new URL("./", self.location).pathname; // pasta do app (ex.: /salaoproject/financeiro.gestao/)

const hex = (buf) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (buf) => hex(await crypto.subtle.digest("SHA-256", buf));
function lerVersao(txt) { const m = txt.match(/FINANCEIRO_VERSAO\s*=\s*(\{[\s\S]*\})\s*;?\s*$/); if (!m) throw new Error("versao.js ilegível"); return JSON.parse(m[1]); }
// cópia sem a marca de "redirecionada" (o Chrome recusa responder uma navegação com resposta redirecionada)
const limpa = async (r) => new Response(await r.blob(), { status: r.status, statusText: r.statusText, headers: r.headers });
// entregue com "no-cache": evita que o cache de memória do navegador misture arquivos de versões diferentes
const semReuso = (r) => { const h = new Headers(r.headers); h.set("Cache-Control", "no-cache"); return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h }); };

async function conferir(u, bytes) {
  if (u === "js/versao.js") { // não pode conter o próprio hash: tem de ser idêntico ao que este service worker carregou
    let v; try { v = lerVersao(new TextDecoder().decode(bytes)); } catch (_) { throw new Error("versao.js recebido está ilegível"); }
    if (JSON.stringify(v) !== JSON.stringify(V)) throw new Error(`versao.js recebido (${v.versao}) não confere com o service worker (${V.versao}): publicação em andamento ou cache desatualizado`);
    return;
  }
  const esperado = V.integridade && V.integridade[u];
  if (!esperado) throw new Error(`Sem hash de integridade para ${u}: rode tools/construir.mjs antes de publicar`);
  if ((await sha256(bytes)) !== esperado) throw new Error(`${u} não confere com a versão ${V.versao} (hash diferente): publicação em andamento ou cache desatualizado`);
}

async function baixarValidado(u) {
  const r = await fetch(new Request(u, { cache: "reload" }));
  if (!r.ok) throw new Error(`Falha ao baixar ${u} (HTTP ${r.status})`);
  if (r.redirected) {
    const destino = new URL(r.url).pathname, pedido = new URL(u, self.location).pathname;
    if (!(destino === pedido || (u === "index.html" && destino === RAIZ))) throw new Error(`O servidor redirecionou ${u} para ${destino}; o arquivo do aplicativo não foi entregue`);
  }
  const ok = r.redirected ? await limpa(r) : r;
  const bytes = await ok.clone().arrayBuffer();
  await conferir(u, bytes);
  if (u === "index.html" && !new TextDecoder().decode(bytes).includes('content="financeiro.gestao"')) throw new Error("index.html recebido não é o do FINANCEIRO.GESTÃO");
  if (u === "manifest.webmanifest") { try { JSON.parse(new TextDecoder().decode(bytes)); } catch (_) { throw new Error("manifest.webmanifest não é um JSON válido"); } }
  return ok;
}

const textoMeta = async (k) => { const r = await (await caches.open(META)).match(k); return r ? r.text() : null; };

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const meta = await caches.open(META);
    try {
      const prontos = [];
      for (const u of ARQUIVOS) prontos.push([u, await baixarValidado(u)]); // 1º tudo em memória e conferido
      if ((await caches.has(CACHE)) && (await textoMeta("instalando")) !== V.versao) {
        // esta versão já está instalada (e pode estar em uso): nunca é sobrescrita; só é aceita se idêntica
        const c = await caches.open(CACHE);
        for (const [u] of prontos) {
          const r = await c.match(u);
          if (!r) throw new Error(`A versão ${V.versao} já instalada está incompleta (${u}); publique com um número de versão novo`);
          await conferir(u, await r.arrayBuffer()).catch(() => { throw new Error(`A versão ${V.versao} já está instalada com conteúdo diferente (${u}): publique com um número de versão novo`); });
        }
      } else {
        await meta.put("instalando", new Response(V.versao)); // marca: este cache é desta instalação
        await caches.delete(CACHE); // resto de uma tentativa interrompida DESTA mesma instalação
        const c = await caches.open(CACHE);
        for (const [u, r] of prontos) await c.put(u, r);
        if ((await c.keys()).length < ARQUIVOS.length) throw new Error("Cache incompleto");
        await meta.delete("instalando");
      }
      await meta.delete("erro-instalacao");
    } catch (err) { // a versão atual continua funcionando; o motivo fica para o Diagnóstico
      if ((await textoMeta("instalando")) === V.versao) { await caches.delete(CACHE); await meta.delete("instalando"); }
      await meta.put("erro-instalacao", new Response(JSON.stringify({ versao: V.versao, quando: new Date().toISOString(), erro: String((err && err.message) || err) }), { headers: { "Content-Type": "application/json" } }));
      throw err;
    }
  })());
});

self.addEventListener("activate", (e) => {
  // Nenhum cache é apagado aqui: versões anteriores ficam guardadas até o usuário decidir (Diagnóstico).
  e.waitUntil(self.clients.claim());
});

self.addEventListener("message", (e) => {
  const d = e.data, responder = (x) => e.ports[0] && e.ports[0].postMessage(x);
  if (d === "pular-espera") { self.skipWaiting(); return; } // só a pedido da página (depois da cópia de segurança)
  if (d && d.tipo === "estado") {
    e.waitUntil((async () => {
      const r = (await caches.has(META)) ? await (await caches.open(META)).match("erro-instalacao") : null;
      responder({ versao: V.versao, banco: V.banco, schema: V.schema, erroInstalacao: r ? await r.json() : null });
    })());
  }
});

self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  if (u.origin !== location.origin || !u.pathname.startsWith(RAIZ)) return; // fora da pasta deste app: não é conosco
  if (r.cache === "no-store") return; // verificação de atualização e diagnóstico vão sempre à rede
  e.respondWith((async () => {
    const c = (await caches.has(CACHE)) ? await caches.open(CACHE) : null; // nunca cria cache vazio
    let hit = c && ((await c.match(r, { ignoreSearch: true })) || (r.mode === "navigate" ? await c.match("index.html") : null));
    if (hit && hit.redirected) hit = await limpa(hit);
    return hit ? semReuso(hit) : fetch(r);
  })());
});
