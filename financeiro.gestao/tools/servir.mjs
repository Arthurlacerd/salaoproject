#!/usr/bin/env node
// Servidor estático LOCAL para usar/desenvolver o app no computador (sem dependências).
//   node tools/servir.mjs                  → http://localhost:8080/
//   node tools/servir.mjs --porta 9000     → outra porta
// "localhost" conta como contexto seguro: o service worker (offline) e o IndexedDB funcionam.
// Escuta só em 127.0.0.1 (o app não fica exposto na rede). Os dados ficam no navegador, não neste servidor.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TIPOS = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", webmanifest: "application/manifest+json", json: "application/json", png: "image/png", svg: "image/svg+xml", md: "text/plain; charset=utf-8" };
const PERMITIDOS = /^(index\.html|manifest\.webmanifest|sw\.js|(css|js|assets)\/[\w./-]+)$/; // só arquivos do app

const i = process.argv.indexOf("--porta");
const porta = i >= 0 ? Number(process.argv[i + 1]) : 8080;

createServer(async (req, res) => {
  try {
    let rel = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/+/, "");
    if (rel === "") rel = "index.html";
    const arq = path.resolve(RAIZ, rel);
    if (!PERMITIDOS.test(rel) || rel.includes("..") || !arq.startsWith(RAIZ + path.sep) || !(await stat(arq)).isFile()) throw Object.assign(new Error("não encontrado"), { code: 404 });
    res.writeHead(200, { "Content-Type": TIPOS[rel.split(".").pop()] || "application/octet-stream", "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff" });
    res.end(await readFile(arq));
  } catch (_) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("404");
  }
}).listen(porta, "127.0.0.1", () => console.log(`FINANCEIRO.GESTÃO em http://localhost:${porta}/  (Ctrl+C para parar)`));
