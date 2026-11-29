// Construção de DOM SEGURA. Todo texto entra como nó de texto (equivale a textContent), nunca como HTML: uma
// descrição como "<img src=x onerror=...>" aparece escrita na tela e não executa nada. O aplicativo não usa
// innerHTML, outerHTML, insertAdjacentHTML nem document.write (tests/unit/seguranca.test.js confere).

function aplicar(el, props) {
  let valorDepois;
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.setAttribute("class", Array.isArray(v) ? v.filter(Boolean).join(" ") : String(v));
    else if (k === "dataset") for (const [dk, dv] of Object.entries(v)) { if (dv != null) el.dataset[dk] = String(dv); }
    else if (k === "style") for (const [p, sv] of Object.entries(v)) el.style.setProperty(p, String(sv));
    else if (k.startsWith("on")) {
      if (typeof v !== "function") throw new TypeError(`Evento ${k} precisa ser uma função`);
      el.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (k === "value") valorDepois = v; // aplicado depois dos filhos (select precisa das opções antes)
    else if (k === "checked" || k === "selected" || k === "disabled" || k === "multiple" || k === "required") {
      if (v) el.setAttribute(k, "");
      if (k === "checked") el.checked = !!v;
    } else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, String(v));
  }
  return valorDepois;
}

function anexar(el, filhos) {
  for (const f of filhos.flat(Infinity)) {
    if (f == null || f === false || f === true) continue;
    el.append(f instanceof Node ? f : document.createTextNode(String(f)));
  }
}

/** h("div", { class: "x", onClick: fn }, "texto", outroNo, [lista]) */
export function h(tag, props = null, ...filhos) {
  const el = document.createElement(tag);
  const valor = aplicar(el, props);
  anexar(el, filhos);
  if (valor !== undefined) el.value = String(valor);
  return el;
}

const SVG = "http://www.w3.org/2000/svg";
/** Elemento SVG (gráficos e ícones). */
export function s(tag, attrs = null, ...filhos) {
  const el = document.createElementNS(SVG, tag);
  aplicar(el, attrs);
  anexar(el, filhos);
  return el;
}

export const limpar = (el) => el.replaceChildren();
export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];
/** Texto de um nó (para testes e leitores de tela). */
export const texto = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
