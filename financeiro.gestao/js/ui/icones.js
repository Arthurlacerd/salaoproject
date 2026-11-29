// Ícones de traço (24×24, cor = currentColor) desenhados para este app. Montados com DOM (sem HTML em texto).
import { s } from "./dom.js";

const D = {
  inicio: ["M3.5 11 12 4l8.5 7", "M5.5 9.5V19a1 1 0 0 0 1 1H10v-5.5h4V20h3.5a1 1 0 0 0 1-1V9.5"],
  receitas: [["circle", { cx: 12, cy: 12, r: 8.5 }], "M12 7.5v8.5", "M8.5 12.5 12 16l3.5-3.5"],
  despesas: [["circle", { cx: 12, cy: 12, r: 8.5 }], "M12 16.5V8", "M8.5 11.5 12 8l3.5 3.5"],
  orcamento: ["M20.5 13A8.5 8.5 0 1 1 11 3.5V13z", "M14.5 3.7a8.5 8.5 0 0 1 5.8 5.8h-5.8z"],
  metas: [["circle", { cx: 12, cy: 12, r: 8.5 }], ["circle", { cx: 12, cy: 12, r: 4.8 }], ["circle", { cx: 12, cy: 12, r: 1.2, fill: "currentColor" }]],
  relatorios: ["M4 20h16", "M7 16.5V11", "M12 16.5V6.5", "M17 16.5v-8"],
  configuracoes: ["M4 7h9", "M17 7h3", ["circle", { cx: 15, cy: 7, r: 2 }], "M4 17h3", "M11 17h9", ["circle", { cx: 9, cy: 17, r: 2 }]],
  mais: ["M12 5v14", "M5 12h14"],
  esquerda: ["M14.5 6 8.5 12l6 6"],
  direita: ["M9.5 6l6 6-6 6"],
  fechar: ["M6.5 6.5l11 11", "M17.5 6.5l-11 11"],
  baixar: ["M12 4v11", "M7.5 10.5 12 15l4.5-4.5", "M5 20h14"],
  enviar: ["M12 15V4", "M7.5 8.5 12 4l4.5 4.5", "M5 20h14"],
  alerta: ["M10.3 4.6 2.9 17.5A2 2 0 0 0 4.6 20.5h14.8a2 2 0 0 0 1.7-3L13.7 4.6a2 2 0 0 0-3.4 0z", "M12 9.5v4.5", "M12 17.2h.01"],
  lixeira: ["M4.5 7h15", "M9.5 7V4.5h5V7", "M6.5 7l1 13h9l1-13"],
  editar: ["M4.5 19.5 5.3 15.6 15.8 5.1a2 2 0 0 1 2.8 0l.3.3a2 2 0 0 1 0 2.8L8.4 18.7z", "M13.8 7.1l3.1 3.1"],
  historico: [["circle", { cx: 12, cy: 12, r: 8.5 }], "M12 7.5V12l3 2"],
  escudo: ["M12 3.5 5 6.5v5c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9v-5z", "M9 12l2 2 4-4"],
  copiar: [["rect", { x: 8.5, y: 8.5, width: 11, height: 11, rx: 2 }], "M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"],
  info: [["circle", { cx: 12, cy: 12, r: 8.5 }], "M12 11v5", "M12 8h.01"],
  atualizar: ["M19.5 11A7.5 7.5 0 0 0 6.2 7.3L4.5 9", "M4.5 4.5V9H9", "M4.5 13a7.5 7.5 0 0 0 13.3 3.7l1.7-1.7", "M19.5 19.5V15H15"],
  categorias: ["M3.5 11.6V5a1.5 1.5 0 0 1 1.5-1.5h6.6l8.9 8.9-8.1 8.1z", ["circle", { cx: 8, cy: 8, r: 1.3 }]],
  cofre: [["rect", { x: 3.5, y: 6, width: 17, height: 13, rx: 2.5 }], ["circle", { cx: 12, cy: 12.5, r: 3 }], "M12 9.5v.01", "M7 19v1.5", "M17 19v1.5"],
  semRede: ["M3 3l18 18", "M8.5 16.5a5 5 0 0 1 7 0", "M5 13a9.8 9.8 0 0 1 4.2-2.4", "M19 13a9.8 9.8 0 0 0-2.5-1.8", "M2 9.5a14 14 0 0 1 4-2.6", "M22 9.5a14 14 0 0 0-9.3-3.4", "M12 20h.01"],
  check: ["M5 12.5l4.5 4.5L19 7.5"],
  setaDireita: ["M5 12h14", "M13 6l6 6-6 6"],
};

/** <svg> de um ícone. Decorativo por padrão (aria-hidden); passe `titulo` para torná-lo legível. */
export function icone(nome, { tamanho = 20, classe = "", titulo = null } = {}) {
  const partes = D[nome] || D.info;
  const svg = s("svg", { viewBox: "0 0 24 24", width: tamanho, height: tamanho, fill: "none", stroke: "currentColor", "stroke-width": 1.9, "stroke-linecap": "round", "stroke-linejoin": "round", class: ["icone", classe], "aria-hidden": titulo ? null : "true", role: titulo ? "img" : null, focusable: "false" },
    titulo ? s("title", null, titulo) : null,
    partes.map((p) => (typeof p === "string" ? s("path", { d: p }) : s(p[0], p[1]))));
  return svg;
}
