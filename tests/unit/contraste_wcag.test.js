// 11.10.7 (B6): conversão HEX → RGB, luminância relativa e razão de contraste (WCAG 2.x), com valores de referência
// conhecidos. Sem arredondamento: 4,496:1 é menor que 4,5:1.
import { test } from "node:test";
import assert from "node:assert/strict";
import { hexParaRgb, rgbParaHex, luminancia, contraste, misturar, clarear } from "../../js/ui/cores.js";

const perto = (a, b, eps = 1e-4) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

test("hexParaRgb: #rrggbb, #rgb, sem #, maiúsculas; inválidas → null", () => {
  assert.deepEqual(hexParaRgb("#a85e70"), [168, 94, 112]);
  assert.deepEqual(hexParaRgb("#A85E70"), [168, 94, 112]);
  assert.deepEqual(hexParaRgb("a85e70"), [168, 94, 112]);
  assert.deepEqual(hexParaRgb("#fff"), [255, 255, 255]);
  assert.deepEqual(hexParaRgb("#000000"), [0, 0, 0]);
  for (const x of ["", null, undefined, "#ggg", "#12345", "#1234567", "red", "rgb(0,0,0)", " # 123456", "#12 34 56"]) assert.equal(hexParaRgb(x), null, String(x));
});

test("rgbParaHex: arredonda, limita a 0–255 e volta ao mesmo valor", () => {
  assert.equal(rgbParaHex([168, 94, 112]), "#a85e70");
  assert.equal(rgbParaHex([167.6, 93.5, 111.49]), "#a85e6f");
  assert.equal(rgbParaHex([-3, 300, 15]), "#00ff0f");
  for (const h of ["#000000", "#ffffff", "#1e3a8a", "#7cfc00"]) assert.equal(rgbParaHex(hexParaRgb(h)), h);
});

test("luminância relativa: extremos, canais puros e a cor padrão", () => {
  perto(luminancia("#ffffff"), 1); perto(luminancia("#000000"), 0);
  perto(luminancia("#ff0000"), 0.2126); perto(luminancia("#00ff00"), 0.7152); perto(luminancia("#0000ff"), 0.0722);
  perto(luminancia("#808080"), 0.21586, 1e-5);
  perto(luminancia("#a85e70"), 0.175001, 1e-5);
  // trecho linear (canal ≤ 10/255) e o primeiro valor do trecho em potência
  perto(luminancia([10, 10, 10]), 10 / 255 / 12.92, 1e-9);
  perto(luminancia([11, 11, 11]), ((11 / 255 + 0.055) / 1.055) ** 2.4, 1e-9);
  assert.deepEqual(luminancia("#a85e70"), luminancia([168, 94, 112]));
});

test("razão de contraste: referências WCAG e simetria", () => {
  perto(contraste("#000000", "#ffffff"), 21); perto(contraste("#ffffff", "#ffffff"), 1);
  assert.equal(contraste("#a85e70", "#ffffff"), contraste("#ffffff", "#a85e70"));
  // limites conhecidos de cinza sobre branco: #767676 passa (4,54:1), #777777 reprova (4,48:1)
  assert.ok(contraste("#767676", "#ffffff") >= 4.5); assert.ok(contraste("#777777", "#ffffff") < 4.5);
  perto(contraste("#767676", "#ffffff"), 4.5422, 1e-3); perto(contraste("#777777", "#ffffff"), 4.4784, 1e-3);
  // cor padrão: --paper (#fffaf4) dá 4,496:1 (abaixo de 4,5 sem arredondar); branco dá 4,67:1
  perto(contraste("#fffaf4", "#a85e70"), 4.4961, 1e-3); assert.ok(contraste("#fffaf4", "#a85e70") < 4.5);
  perto(contraste("#ffffff", "#a85e70"), 4.6666, 1e-3);
  // preto e branco: sobre qualquer cor, o maior dos dois é ≥ √21 ≈ 4,58
  for (let v = 0; v <= 255; v += 5) { const c = [v, 255 - v, (v * 7) % 256]; assert.ok(Math.max(contraste(c, "#000000"), contraste(c, "#ffffff")) >= Math.sqrt(21) - 1e-9); }
});

test("misturar (= color-mix in srgb) e clarear (= filter: brightness)", () => {
  assert.deepEqual(misturar("#ffffff", "#000000", 0.5), [127.5, 127.5, 127.5]);
  assert.deepEqual(misturar("#a85e70", "#302925", 1), [168, 94, 112]);
  assert.equal(rgbParaHex(misturar("#a85e70", "#302925", 0.78)), "#8e5260");
  assert.deepEqual(clarear("#a85e70", 1.04).map((v) => Math.round(v * 100) / 100), [174.72, 97.76, 116.48]);
  assert.deepEqual(clarear("#ffffff", 1.04), [255, 255, 255]);
});
