#!/usr/bin/env node
// Gera os ícones PNG a partir dos SVGs de assets/icons (Chromium via Playwright, se disponível).
//   node tools/gerar_icones.mjs
// Saída: icon-192.png, icon-512.png, maskable-512.png, apple-touch-icon.png (180, fundo opaco).
// Depois de gerar, rode o build (node tools/construir.mjs) para atualizar os hashes.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PASTA = path.join(RAIZ, "assets/icons");
let pw;
try { pw = createRequire(import.meta.url)("playwright"); } catch (_) { console.error("Playwright não disponível: instale-o para gerar os ícones (os PNGs já versionados continuam válidos)."); process.exit(2); }

const ALVOS = [
  { svg: "icone.svg", png: "icon-192.png", lado: 192, fundo: "transparent" },
  { svg: "icone.svg", png: "icon-512.png", lado: 512, fundo: "transparent" },
  { svg: "icone-maskable.svg", png: "maskable-512.png", lado: 512, fundo: "#1b64be" },
  { svg: "icone-maskable.svg", png: "apple-touch-icon.png", lado: 180, fundo: "#1b64be" },
];

const nav = await pw.chromium.launch();
try {
  for (const a of ALVOS) {
    const pagina = await nav.newPage({ viewport: { width: a.lado, height: a.lado }, deviceScaleFactor: 1 });
    const svg = readFileSync(path.join(PASTA, a.svg), "utf8");
    await pagina.setContent(`<!doctype html><html><body style="margin:0;background:${a.fundo}">${svg.replace("<svg ", `<svg width="${a.lado}" height="${a.lado}" `)}</body></html>`);
    await pagina.screenshot({ path: path.join(PASTA, a.png), omitBackground: a.fundo === "transparent", clip: { x: 0, y: 0, width: a.lado, height: a.lado } });
    await pagina.close();
    console.log("gerado", a.png, `${a.lado}x${a.lado}`);
  }
} finally { await nav.close(); }
