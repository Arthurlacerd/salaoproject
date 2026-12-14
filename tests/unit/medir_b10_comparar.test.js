// 11.14.0 (B10): a comparação visual de tools/visual/medir_b10.mjs usa IDENTIDADE ESTRUTURAL (caminho: tag, id, classes e posição entre irmãos equivalentes), não só a posição no DOM:
// elementos diferentes nunca têm o estilo comparado entre si, e qualquer diferença de estrutura é falha. Teste estático da função `comparar` com impressões sintéticas (sem navegador).
import { test } from "node:test";
import assert from "node:assert/strict";
import { comparar, PROPS } from "../../tools/visual/medir_b10.mjs";

const val = (x = "0") => PROPS.map(() => x);
const imp = (itens) => ({ P: PROPS, lin: itens.map(([c, v]) => ({ c, v: v || val() })), corpo: "", rolagem: 0 });
const ARV = () => [["body[0]"], ["body[0] > div.shell[0]"], ["body[0] > div.shell[0] > a.nav-link[0]"], ["body[0] > div.shell[0] > a.nav-link[1]"], ["body[0] > nav.bottom-nav[0]"]];

test("impressões iguais: nenhuma diferença, nem de estilo nem de estrutura", () => {
  const c = comparar(imp(ARV()), imp(ARV())); assert.equal(c.mudou, 0); assert.equal(c.estrutural, 0);
});
test("mesmo número de elementos, mas estrutura trocada: falha estrutural, sem comparar estilo de elementos diferentes", () => {
  const a = imp([["body[0]"], ["body[0] > div.a[0]", val("1px")], ["body[0] > div.b[0]", val("9px")]]), b = imp([["body[0]"], ["body[0] > div.b[0]", val("9px")], ["body[0] > div.a[0]", val("1px")]]);
  // pela posição, a comparação antiga veria 2 elementos com estilo diferente; agora os irmãos trocados de lugar são falha estrutural e cada elemento só é comparado com ele mesmo
  const c = comparar(a, b); assert.equal(c.estrutural, 2, "irmãos trocados de ordem"); assert.equal(c.mudou, 0, "cada elemento é comparado com ele mesmo, não com o da mesma posição");
  const d = comparar(imp([["body[0]"], ["body[0] > div.a[0]", val("1px")]]), imp([["body[0]"], ["body[0] > section.a[0]", val("1px")]]));
  assert.equal(d.estrutural, 2, "tag diferente na mesma posição"); assert.equal(d.mudou, 0, "estilos de elementos diferentes não são comparados");
});
test("classe, id e posição entre equivalentes diferentes são falha estrutural", () => {
  const base = [["body[0]"], ["body[0] > div.card[0]"], ["body[0] > div.card[1]"]];
  assert.equal(comparar(imp(base), imp([["body[0]"], ["body[0] > div.card.novo[0]"], ["body[0] > div.card[1]"]])).estrutural, 2, "classe a mais");
  assert.equal(comparar(imp(base), imp([["body[0]"], ["body[0] > div#x.card[0]"], ["body[0] > div.card[1]"]])).estrutural, 2, "id novo");
  assert.equal(comparar(imp(base), imp([["body[0]"], ["body[0] > div.card[0]"]])).estrutural, 1, "um elemento a menos");
  assert.equal(comparar(imp(base), imp([...base, ["body[0] > div.card[2]"]])).estrutural, 1, "um elemento a mais");
  const m = comparar(imp(base), imp([["body[0]"], ["body[0] > div.card[0]"], ["body[0] > p[0] > div.card[0]"]])); assert.equal(m.estrutural, 2, "mesmo elemento em outro lugar da árvore"); assert.match(m.motivo, /estrutura diferente/);
});
test("toda propriedade da impressão é comparada, inclusive as ampliadas (raio, contorno, bordas dos 4 lados, decoração, filtro, tipografia)", () => {
  for (const [j, p] of PROPS.entries()) { const v = val(); v[j] = "diferente"; const c = comparar(imp([["body[0]"]]), imp([["body[0]", v]])); assert.equal(c.mudou, 1, p); assert.deepEqual(Object.keys(c.porProp), [p]); }
  for (const exigida of ["boxShadow", "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "borderTopColor", "fontSize", "fontWeight", "color", "backgroundColor", "transform", "display", "textTransform", "opacity", "outlineStyle", // as da primeira versão
    "borderTopLeftRadius", "borderTopRightRadius", "borderBottomRightRadius", "borderBottomLeftRadius", "outlineWidth", "outlineColor", "borderRightColor", "borderBottomColor", "borderLeftColor",
    "textDecorationLine", "filter", "fontFamily", "fontStyle", "lineHeight", "letterSpacing"]) assert.ok(PROPS.includes(exigida), `propriedade ausente: ${exigida}`);
  assert.equal(new Set(PROPS).size, PROPS.length, "sem repetição");
});
