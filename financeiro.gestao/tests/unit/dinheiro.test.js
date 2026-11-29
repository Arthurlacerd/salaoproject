// Valores monetários: centavos inteiros, conversão do texto digitado e formatação.
import { test } from "node:test";
import assert from "node:assert/strict";
import { paraCentavos, paraTexto, formatar, formatarComSinal, somar, percentual, dividirParaCima, ehCentavos, MAX_CENTAVOS } from "../../js/nucleo/dinheiro.js";

const sp = (s) => s.replace(/[  ]/g, " "); // Intl usa espaço não separável entre "R$" e o número

test("R$ 10,50 = 1050 centavos (exemplo do prompt) e formatos aceitos", () => {
  const casos = {
    "10,50": 1050, "2000": 200000, "2.000": 200000, "2.000,00": 200000, "R$ 2.000,00": 200000, "r$1.234,56": 123456,
    "290": 29000, "300,00": 30000, "0,10": 10, "0,5": 50, "10.50": 1050, "10.5": 1050, "1 234,56": 123456,
    "1.234.567,89": 123456789, "007": 700, "999.999.999,99": MAX_CENTAVOS, " 15 ": 1500, "R$ 15,00": 1500,
  };
  for (const [t, c] of Object.entries(casos)) assert.equal(paraCentavos(t), c, `"${t}"`);
});

test("textos inválidos ou ambíguos são recusados (NaN), nunca adivinhados", () => {
  for (const t of ["", "  ", "abc", "-5", "-5,00", "1e3", "12,345", "1,234.56", "1.234.56", "10,", ",50", "1.5.0", "R$", "1..0", "0x10",
    "1.000.000.000,00", "9999999999", "Infinity", "NaN", "1 2,5", "10,505", null, undefined]) {
    assert.ok(Number.isNaN(paraCentavos(t)), `deveria recusar ${JSON.stringify(t)}`);
  }
});

test("ponto flutuante nunca entra: 0.1 + 0.2 é recusado; somas de centavos são exatas", () => {
  assert.ok(Number.isNaN(paraCentavos(0.1 + 0.2))); // 0.30000000000000004
  assert.equal(somar([10, 20]), 30); // R$ 0,10 + R$ 0,20 = R$ 0,30 exatos
  assert.equal(somar(Array(1000).fill(1)), 1000);
  assert.equal(somar([]), 0);
  assert.throws(() => somar([10, 0.5]), /inválido/);
  assert.throws(() => somar([10, NaN]), /inválido/);
  assert.throws(() => somar(["10"]), /inválido/);
});

test("formatação pt-BR e ida-e-volta exata em 20.000 valores aleatórios", () => {
  assert.equal(sp(formatar(170000)), "R$ 1.700,00");
  assert.equal(sp(formatar(1050)), "R$ 10,50");
  assert.equal(sp(formatar(1)), "R$ 0,01");
  assert.equal(sp(formatar(0)), "R$ 0,00");
  assert.equal(sp(formatar(MAX_CENTAVOS)), "R$ 999.999.999,99");
  assert.equal(sp(formatarComSinal(1000)), "+R$ 10,00");
  assert.equal(sp(formatarComSinal(-1000)), "−R$ 10,00");
  assert.equal(formatar(1.5), "—");
  let semente = 42; const aleatorio = () => (semente = (semente * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 20000; i++) {
    const c = Math.floor(aleatorio() * (i % 2 ? MAX_CENTAVOS : 1000000));
    assert.equal(paraCentavos(sp(formatar(c))), c, `formatar/ler ${c}`);
    assert.equal(paraCentavos(paraTexto(c)), c, `paraTexto/ler ${c}`);
  }
});

test("percentual com 1 casa, por conta inteira", () => {
  assert.equal(percentual(30000, 29000), 103.4);
  assert.equal(percentual(25000, 29000), 86.2);
  assert.equal(percentual(12000, 15000), 80);
  assert.equal(percentual(0, 29000), 0);
  assert.equal(percentual(10, 0), null);
});

test("divisão para cima e limites de centavos", () => {
  assert.equal(dividirParaCima(420000, 6), 70000);
  assert.equal(dividirParaCima(420001, 6), 70001);
  assert.equal(dividirParaCima(1, 12), 1);
  assert.equal(dividirParaCima(0, 3), 0);
  assert.ok(ehCentavos(0) && !ehCentavos(0, { zero: false }) && !ehCentavos(-1) && ehCentavos(-1, { negativo: true }));
  assert.ok(!ehCentavos(MAX_CENTAVOS + 1) && !ehCentavos(1.5) && !ehCentavos("10"));
});
