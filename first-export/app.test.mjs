import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { hash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

function install(t) {
  const root = mkdtempSync(join(tmpdir(), "csv-app-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "first-export"));
  for (const name of ["worker.mjs", "demo.mjs", "app.mjs"]) {
    copyFileSync(new URL(name, import.meta.url), join(root, "first-export", name));
  }
  function run(...args) {
    return spawnSync(process.execPath, args, {
      cwd: root, env: {}, encoding: "utf8", timeout: 20_000, maxBuffer: 4 * 1024 * 1024,
    });
  }
  return { root, run };
}

test("app requests, the demo and a separate CLI worker share one queue", t => {
  const { root, run } = install(t);
  const app = (...args) => run("first-export/app.mjs", ...args);
  function reply(child) {
    assert.equal(child.status, 0, child.stderr);
    return JSON.parse(child.stdout);
  }
  const demo = reply(run("first-export/demo.mjs", "--request-only"));
  assert.deepEqual(reply(app("status", demo.id)), demo);
  const call = expression => run("--input-type=module", "--eval",
    `import { requestCsv, csvStatus } from "./first-export/app.mjs";
     console.log(JSON.stringify(await ${expression}));`);
  const request = 'requestCsv("weekly", "2026-11")';
  assert.equal(reply(call(request)).status, "pending");
  assert.equal(reply(call('csvStatus("weekly")')).status, "pending");
  assert.equal(app("request", "weekly", "2026-12").status, 1);
  const saved = reply(app("work", "weekly"));
  assert.equal(saved.rows, 100_000);
  assert.deepEqual(reply(call(request)), saved);
  assert.deepEqual(reply(call('csvStatus("weekly")')), saved);
  const csv = app("csv", "weekly");
  assert.equal(csv.status, 0, csv.stderr);
  assert.equal(hash("sha256", csv.stdout), saved.sha256);
  assert.deepEqual(reply(app("status", demo.id)), demo);
  assert.deepEqual(readdirSync(root), ["first-export"]);
});

test("an existing root database blocks pickup and new requests", t => {
  const { root, run } = install(t);
  const created = run("first-export/worker.mjs", "request", "older", "2026-10");
  assert.equal(created.status, 0, created.stderr);
  const before = readFileSync(join(root, "first-export.sqlite"));
  for (const args of [["work", "older"], ["request", "new", "2026-11"]]) {
    const result = run("first-export/app.mjs", ...args);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /app root/);
    assert.equal(result.stdout, "");
  }
  assert.deepEqual(readFileSync(join(root, "first-export.sqlite")), before);
  assert.equal(readdirSync(join(root, "first-export")).some(name => name.includes(".sqlite")), false);
});
