import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

test("a restart finishes only the saved demo and verifies the actual CSV", (t) => {
  const root = mkdtempSync(join(tmpdir(), "local-export-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const folder = join(root, "first-export");
  mkdirSync(folder);
  for (const file of ["worker.mjs", "demo.mjs"]) {
    copyFileSync(new URL(file, import.meta.url), join(folder, file));
  }
  function call(cwd, code, ...args) {
    const result = spawnSync(process.execPath, args, { cwd, encoding: "utf8", timeout: 20_000 });
    assert.equal(result.status, code, result.stderr);
    if (!code) return JSON.parse(result.stdout);
  }
  const demo = (code, ...args) => call(root, code, "first-export/demo.mjs", ...args);
  const worker = (...args) => call(folder, 0, "worker.mjs", ...args);

  demo(1, "--finish");
  demo(2, "--unknown");
  assert.deepEqual(readdirSync(folder).sort(), ["demo.mjs", "worker.mjs"]);
  worker("request", "earlier", "2026-10");
  assert.equal(demo(0, "--request-only").status, "pending");
  const receipt = demo(0, "--finish");
  assert.equal(receipt.rows, 100_000);
  assert.equal(receipt.status, "succeeded");
  assert.deepEqual(demo(0), receipt);
  assert.equal(worker("status", "earlier").status, "pending");
  assert.deepEqual(readdirSync(root), ["first-export"]);

  const db = new DatabaseSync(join(folder, "first-export.sqlite"));
  try {
    db.exec("UPDATE exports SET csv = 'X' || substr(csv, 2) WHERE id = 'demo-november'");
  } finally {
    db.close();
  }
  demo(1, "--finish");
});
