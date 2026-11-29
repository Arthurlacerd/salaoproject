// Datas e troca de mês (inclusive mês financeiro que começa em outro dia e virada de ano).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dataValida, mesFinanceiro, intervaloMes, somarMeses, lerChaveMes, chaveMes, rotuloMes, diasNoMes, hojeISO, dataBR, diferencaMeses, instanteValido } from "../../js/nucleo/datas.js";

test("datas válidas e inválidas", () => {
  for (const d of ["2026-11-29", "2024-02-29", "2000-02-29", "1970-01-01", "2099-12-31"]) assert.ok(dataValida(d), d);
  for (const d of ["2026-02-29", "2100-02-29", "1900-02-29", "2026-04-31", "2026-13-01", "2026-00-10", "2026-11-00", "29/11/2026", "2026-1-5", "12026-11-29", "1969-12-31", "2100-01-01", "", null, 20261129, "2026-11-29T00:00"]) {
    assert.ok(!dataValida(d), String(d));
  }
  assert.equal(diasNoMes(2026, 2), 28); assert.equal(diasNoMes(2028, 2), 29); assert.equal(diasNoMes(2026, 11), 30);
});

test("mês do calendário (início no dia 1) e troca de mês", () => {
  assert.deepEqual(mesFinanceiro("2026-11-30"), { ano: 2026, mes: 11 });
  assert.deepEqual(mesFinanceiro("2026-12-01"), { ano: 2026, mes: 12 });
  assert.deepEqual(intervaloMes({ ano: 2026, mes: 11 }), { inicio: "2026-11-01", fim: "2026-11-30" });
  assert.deepEqual(intervaloMes({ ano: 2028, mes: 2 }), { inicio: "2028-02-01", fim: "2028-02-29" });
  assert.deepEqual(somarMeses({ ano: 2026, mes: 11 }, 1), { ano: 2026, mes: 12 });
  assert.deepEqual(somarMeses({ ano: 2026, mes: 12 }, 1), { ano: 2027, mes: 1 });
  assert.deepEqual(somarMeses({ ano: 2027, mes: 1 }, -1), { ano: 2026, mes: 12 });
  assert.deepEqual(somarMeses({ ano: 2026, mes: 11 }, -23), { ano: 2024, mes: 12 });
  assert.equal(diferencaMeses({ ano: 2027, mes: 5 }, { ano: 2026, mes: 11 }), 6);
});

test("mês financeiro com início no dia 5: 04/11 é de outubro; 05/11 a 04/12 é novembro; virada de ano", () => {
  assert.deepEqual(mesFinanceiro("2026-11-04", 5), { ano: 2026, mes: 10 });
  assert.deepEqual(mesFinanceiro("2026-11-05", 5), { ano: 2026, mes: 11 });
  assert.deepEqual(mesFinanceiro("2026-12-04", 5), { ano: 2026, mes: 11 });
  assert.deepEqual(mesFinanceiro("2027-01-03", 5), { ano: 2026, mes: 12 });
  assert.deepEqual(intervaloMes({ ano: 2026, mes: 11 }, 5), { inicio: "2026-11-05", fim: "2026-12-04" });
  assert.deepEqual(intervaloMes({ ano: 2026, mes: 12 }, 5), { inicio: "2026-12-05", fim: "2027-01-04" });
  assert.deepEqual(intervaloMes({ ano: 2027, mes: 1 }, 28), { inicio: "2027-01-28", fim: "2027-02-27" });
  // todo dia do ano pertence a exatamente um mês financeiro, para qualquer dia de início
  for (const inicio of [1, 5, 15, 28]) {
    for (let m = 1; m <= 12; m++) {
      for (let d = 1; d <= diasNoMes(2026, m); d++) {
        const data = `2026-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`, mf = mesFinanceiro(data, inicio), i = intervaloMes(mf, inicio);
        assert.ok(data >= i.inicio && data <= i.fim, `${data} (início ${inicio}) fora de ${i.inicio}..${i.fim}`);
      }
    }
  }
  assert.throws(() => mesFinanceiro("2026-11-04", 29), /início/);
  assert.throws(() => mesFinanceiro("2026-11-31", 1), /inválida/);
});

test("chave de mês na URL: só AAAA-MM válido; texto adulterado vira null", () => {
  assert.deepEqual(lerChaveMes("2026-11"), { ano: 2026, mes: 11 });
  assert.equal(chaveMes({ ano: 2026, mes: 1 }), "2026-01");
  for (const s of ["2026-13", "2026-1", "2026-00", "<img src=x>", "2026-11'", "1969-12", "2100-01", "", null]) assert.equal(lerChaveMes(s), null, String(s));
  assert.equal(rotuloMes({ ano: 2026, mes: 11 }), "Novembro/2026");
  assert.equal(dataBR("2026-11-29"), "29/11/2026");
  assert.equal(dataBR("lixo"), "—");
});

test("hoje usa o fuso do aparelho: 22h30 de 29/11 em São Paulo continua sendo 29/11 (toISOString diria 30/11)", () => {
  const modulo = new URL("../../js/nucleo/datas.js", import.meta.url).href;
  const codigo = `import { hojeISO } from ${JSON.stringify(modulo)}; const d = new Date("2026-11-30T01:30:00Z"); console.log(hojeISO(d) + " " + d.toISOString().slice(0, 10));`;
  const rodar = (tz) => execFileSync(process.execPath, ["--input-type=module", "-e", codigo], { env: { ...process.env, TZ: tz }, encoding: "utf8" }).trim();
  assert.equal(rodar("America/Sao_Paulo"), "2026-11-29 2026-11-30");
  assert.equal(rodar("Asia/Tokyo"), "2026-11-30 2026-11-30");
  assert.equal(hojeISO(new Date(2026, 10, 29, 23, 59)), "2026-11-29");
  assert.ok(fileURLToPath(modulo));
});

test("instantes ISO do histórico", () => {
  assert.ok(instanteValido("2026-11-29T21:30:00.000Z"));
  assert.ok(instanteValido(new Date().toISOString()));
  for (const s of ["2026-11-29 21:30:00", "2026-11-29T21:30:00", "ontem", "", null]) assert.ok(!instanteValido(s), String(s));
});
