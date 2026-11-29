// Git = código; IndexedDB = dados pessoais. Nenhum backup financeiro pode entrar no repositório (que é público).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const git = (...a) => { try { return execFileSync("git", a, { cwd: APP, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch (_) { return null; } };
const raizGit = git("rev-parse", "--show-toplevel");

test(".gitignore bloqueia backups (.financeirobackup) e as saídas de teste", () => {
  const gi = readFileSync(path.join(APP, ".gitignore"), "utf8");
  for (const p of ["*.financeirobackup", "tests/e2e/saida/", "node_modules/"]) assert.ok(gi.includes(p), `falta ${p} em .gitignore`);
  if (raizGit) {
    const raiz = path.join(raizGit.trim(), ".gitignore");
    if (existsSync(raiz) && raizGit.trim() !== APP) assert.ok(readFileSync(raiz, "utf8").includes("*.financeirobackup"), ".gitignore da raiz também bloqueia backups");
    assert.notEqual(git("check-ignore", "-q", path.join(APP, "meu-backup.financeirobackup")), null, "um backup salvo por engano dentro do projeto é ignorado");
  }
});

test("nenhum arquivo de backup está versionado", { skip: !raizGit && "fora de um repositório git" }, () => {
  const versionados = git("ls-files").split("\n").filter((f) => /\.financeirobackup$/i.test(f));
  assert.deepEqual(versionados, []);
});
