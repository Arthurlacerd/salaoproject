// 11.10.7 (Fase 1 da auditoria UX/UI, bloco B6): contraste garantido para qualquer cor principal.
// Funções puras (sem DOM): convertem cores, calculam luminância relativa e razão de contraste pela fórmula da WCAG 2.x
// e derivam, para a cor principal e o tema, as cores de exibição:
//   --accent-ink       texto sobre a cor principal (≥ 4,5:1)
//   --accent-dark-ink  texto sobre --accent-dark (fundo do item ativo no tema escuro) (≥ 4,5:1)
//   --accent-strong    indicador ativo, foco e borda de destaque: a própria cor quando ela já tem ≥ 3:1 contra as
//                      superfícies do tema; senão, o tom mais próximo dela que atinge 3:1
//   --accent-text      texto na cor da marca sobre as superfícies (era --accent-dark): ≥ 4,5:1, mesmo método
//   --accent-fill-border  (escuro) borda do chip ativo, só quando a cor sozinha não se destaca da superfície
//   --accent-hover     filtro de :hover dos botões sobre a cor: brightness(1.04) só se o texto continuar ≥ 4,5:1
// A cor escolhida (cor_principal) nunca é alterada nem gravada de novo: o ajuste existe só na exibição.
// Usado por js/ui/shell.js (aplica os tokens no <html>) e js/ui/views.js (prévia e aviso em Configurações).

export const COR_PADRAO = "#a85e70";
export const MINIMO_TEXTO = 4.5;     // WCAG 2.2, 1.4.3 (texto normal)
export const MINIMO_INDICADOR = 3;   // WCAG 2.2, 1.4.11 (componentes e estados)
export const BRILHO_HOVER = 1.04;    // .button:hover e .act-primary:hover (filter: brightness)

/** "#rgb" ou "#rrggbb" (com ou sem #) → [r, g, b] de 0 a 255; null se não for uma cor hexadecimal válida. */
export function hexParaRgb(hex) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex ?? "").trim()); if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}
/** [r, g, b] (0 a 255, aceita frações) → "#rrggbb" (arredondado e limitado a 0–255). */
export function rgbParaHex(rgb) {
  return "#" + rgb.map((v) => Math.min(255, Math.max(0, Math.round(v))).toString(16).padStart(2, "0")).join("");
}
const rgb = (c) => (Array.isArray(c) ? c : hexParaRgb(c));
/** Canal sRGB (0 a 255) → valor linear (WCAG 2.x). O limiar 0,04045 e o 0,03928 do texto da WCAG dão o mesmo
 *  resultado para canais de 8 bits (nenhum valor inteiro de 0 a 255 fica entre os dois). */
const linear = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
/** Luminância relativa (WCAG 2.x): 0 (preto) a 1 (branco). Aceita "#hex" ou [r, g, b]. */
export function luminancia(cor) {
  const [r, g, b] = rgb(cor); return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}
/** Razão de contraste (WCAG 2.x), de 1 a 21, sem arredondamento. */
export function contraste(a, b) {
  const x = luminancia(a), y = luminancia(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** Mistura no espaço sRGB, como color-mix(in srgb, a p, b): p é a fração de a (0 a 1). Devolve [r, g, b] sem arredondar. */
export function misturar(a, b, p) {
  const A = rgb(a), B = rgb(b); return A.map((v, i) => v * p + B[i] * (1 - p));
}

/** Efeito de filter: brightness(f) numa cor (multiplica cada canal sRGB e limita a 255). */
export function clarear(cor, f) { return rgb(cor).map((v) => Math.min(255, v * f)); }

/** Primeira cor de texto da lista com contraste ≥ mínimo sobre o fundo. Preto ou branco sempre atingem ao menos
 *  4,58:1 sobre qualquer cor (√21), então uma lista que termine com os dois nunca fica sem resposta. */
export function corDoTexto(fundo, candidatas, minimo = MINIMO_TEXTO) {
  for (const c of candidatas) if (contraste(c, fundo) >= minimo) return c;
  return contraste("#000000", fundo) >= contraste("#ffffff", fundo) ? "#000000" : "#ffffff";
}

/** Indicador: a própria base, se já tiver ≥ mínimo contra todas as superfícies; senão, a base misturada com o
 *  menor passo possível em direção a `alvo` (preto no tema claro, branco no escuro) até atingir o mínimo.
 *  A busca é binária sobre a fração de mistura e o resultado é conferido depois do arredondamento para #rrggbb. */
export function corDeDestaque(base, superficies, alvo, minimo = MINIMO_INDICADOR) {
  const ok = (c) => superficies.every((s) => contraste(c, s) >= minimo);
  if (ok(base)) return { cor: base, ajustada: false };
  let lo = 0, hi = 1; // fração de `alvo` na mistura
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (ok(misturar(alvo, base, m))) hi = m; else lo = m; }
  let t = hi, cor = rgbParaHex(misturar(alvo, base, t));
  while (!ok(cor) && t < 1) { t = Math.min(1, t + 1 / 512); cor = rgbParaHex(misturar(alvo, base, t)); }
  return { cor, ajustada: true };
}

/** Valores dos temas que entram no cálculo (os mesmos de css/ds11.css e css/style.css; um teste confere). */
export const TEMAS = {
  claro: {
    textoClaro: ["#fffaf4", "#ffffff"],   // --color-on-primary (--paper) e branco
    textoEscuro: ["#2b1119", "#000000"],  // --ink (texto do tema) e preto
    escurecer: "#302925",                 // --accent-dark = color-mix(--accent 78%, #302925)
    creme: "#f7ecdd",                     // --color-background = color-mix(--bg 45%, --cream)
    superficies: (fundo) => ["#ffffff", "#fffaf4", rgbParaHex(misturar(fundo, "#f7ecdd", 0.45))], // --color-surface, --paper, --color-background
    alvoIndicador: "#000000",
    previa: { superficie: "#ffffff", texto: "#2b1119", borda: "#2b1119" }, // --color-surface, --color-text, --color-border
  },
  escuro: {
    textoClaro: ["#fff9f7", "#ffffff"],   // --color-on-primary do escuro e branco
    textoEscuro: ["#171312", "#000000"],  // --color-background do escuro e preto
    escurecer: "#302925",
    superficies: () => ["#251f1e", "#171312", "#302827"], // --color-surface, --color-background, --color-surface-alt
    alvoIndicador: "#ffffff",
    previa: { superficie: "#251f1e", texto: "#f4edeb", borda: "#514544" },
  },
};

/**
 * Cores de exibição derivadas da cor principal para um tema. Não altera `cor`.
 * @param {string} cor   cor_principal gravada (#rrggbb); inválida → cor padrão
 * @param {"claro"|"escuro"} tema
 * @param {string} [fundo] cor_fundo (#rrggbb), usada na superfície de fundo do tema claro
 */
export function derivarCores(cor, tema = "claro", fundo = "#f7efe4") {
  const T = TEMAS[tema === "escuro" ? "escuro" : "claro"], HEX6 = /^#[0-9a-f]{6}$/i;
  const original = HEX6.test(cor ?? "") ? cor : COR_PADRAO, fundoOk = HEX6.test(fundo ?? "") ? fundo : "#f7efe4"; // mesmo formato que a configuração aceita
  const accentDark = misturar(original, T.escurecer, 0.78);
  const candidatas = [...T.textoClaro, ...T.textoEscuro];
  const ink = corDoTexto(original, candidatas), darkInk = corDoTexto(accentDark, candidatas);
  // + no claro, o fundo da opção de tema marcada em Configurações (color-mix(--accent 9%, --color-surface)), onde a borda
  //   é --accent-strong; no escuro essa borda usa --color-active-border (clara, ≥ 3:1 sobre o fundo de 18%)
  const superficies = tema === "escuro" ? T.superficies(fundoOk) : [...T.superficies(fundoOk), rgbParaHex(misturar(original, "#ffffff", 0.09))];
  const destaque = corDeDestaque(original, superficies, T.alvoIndicador);
  // texto da marca (--accent-text) só existe no claro: no escuro, a Auditoria usa --color-text-soft (B1)
  const textoMarca = tema === "escuro" ? { cor: rgbParaHex(accentDark), ajustada: false } : corDeDestaque(rgbParaHex(accentDark), superficies, T.alvoIndicador, MINIMO_TEXTO);
  // :hover — o filtro clareia fundo e texto juntos; só fica se o par continuar ≥ 4,5:1
  const hoverOk = contraste(clarear(ink, BRILHO_HOVER), clarear(original, BRILHO_HOVER)) >= MINIMO_TEXTO;
  const claro = (c) => T.textoClaro.includes(c);
  return {
    tema: tema === "escuro" ? "escuro" : "claro", original, superficies,
    accentDark: rgbParaHex(accentDark),
    accentInk: ink, accentDarkInk: darkInk, accentStrong: destaque.cor,
    // tokens aplicados no <html> (shell.js) e na prévia (views.js); sem ajuste, --accent-strong é a própria cor
    css: {
      "--accent-ink": ink,
      "--accent-dark-ink": darkInk,
      "--accent-strong": destaque.cor,
      "--accent-text": textoMarca.ajustada ? textoMarca.cor : "var(--accent-dark)",
      "--accent-hover": hoverOk ? `brightness(${BRILHO_HOVER})` : "none",
      // borda do chip ativo no escuro: a de sempre (do tema) quando o preenchimento já se destaca; senão, o indicador
      "--accent-fill-border": tema === "escuro" && destaque.ajustada ? destaque.cor : null,
    },
    accentText: textoMarca.cor,
    // cores da prévia em Configurações (botão principal e item ativo do menu, como o tema escolhido os desenha)
    previa: {
      ...T.previa, botao: original, botaoTexto: ink,
      menu: tema === "escuro" ? rgbParaHex(accentDark) : original, menuTexto: tema === "escuro" ? darkInk : ink,
      menuBorda: tema === "escuro" ? rgbParaHex(misturar(destaque.cor, "#ffffff", 0.45)) : T.previa.borda, // B1: borda clara no escuro
      foco: destaque.cor,
    },
    razoes: { texto: contraste(ink, original), textoAtivo: contraste(darkInk, accentDark), indicador: Math.min(...superficies.map((s) => contraste(destaque.cor, s))),
      textoMarca: Math.min(...superficies.map((s) => contraste(textoMarca.cor, s))), hover: contraste(clarear(ink, BRILHO_HOVER), clarear(original, BRILHO_HOVER)) },
    ajustes: {
      texto: !claro(ink),            // texto sobre a cor passou de claro para escuro
      textoAtivo: !claro(darkInk),   // idem sobre o fundo do item ativo (escuro)
      indicador: destaque.ajustada,  // indicadores usam um tom derivado da cor
      textoMarca: textoMarca.ajustada,
    },
    // o aviso das Configurações: só mudanças visíveis (texto claro → escuro, indicador ou texto da marca em outro tom)
    ajustada: !claro(ink) || (tema === "escuro" && !claro(darkInk)) || destaque.ajustada || textoMarca.ajustada,
  };
}
