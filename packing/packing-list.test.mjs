// No queue or data in the checkout is used. Run from the template root with
// node --test packing/packing-list.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("two handoffs for the same month keep separate packing lists", { skip: process.platform === "win32" }, t => {
  const cwd = mkdtempSync(join(tmpdir(), "private reports "));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const dir = join(cwd, "first-export");
  mkdirSync(dir);
  const packing = join(cwd, "packing");
  mkdirSync(packing);
  copyFileSync(join(import.meta.dirname, "packing-list.mjs"), join(packing, "packing-list.mjs"));
  const sourceDir = join(import.meta.dirname, "../first-export");
  for (const name of ["app.mjs", "save-csv.mjs"]) {
    copyFileSync(join(sourceDir, name), join(dir, name));
  }

  // Change the calculation in this temporary copy, as in the packing list guide.
  const source = readFileSync(join(sourceDir, "worker.mjs"), "utf8");
  const start = source.indexOf("export function buildExport(");
  const end = source.indexOf("\n}", start) + 2;
  function run(args, input, status = 0) {
    const child = spawnSync(process.execPath, args, { cwd, input, env: {}, encoding: "utf8", timeout: 8_000 });
    assert.equal(child.status, status, child.stderr);
    if (status) assert.equal(child.stdout, "");
    return child.stdout.trim();
  }
  const stage = "packing/packing-list.mjs";
  const app = "first-export/app.mjs";
  const call = (...args) => JSON.parse(run([app, ...args]));
  const month = "2027-02";
  const first = JSON.stringify({ month, orders: [{ order: "A", units: 1, cents: 150 }] });
  const second = JSON.stringify({ month, orders: [{ order: "B", units: 2, cents: 150 }] });
  const entry = join(dir, "worker.mjs");
  writeFileSync(entry, source);
  const selection = `import { packingList as buildExport } from "../packing/packing-list.mjs";
export { buildExport };`;
  if (!source.includes(selection)) {
    assert(start > 0 && end > start);
    run([stage], first, 1);
    const worker = source.slice(0, start) + selection + source.slice(end);
    writeFileSync(entry, worker.replace("buildExport(saved.month)", "buildExport(saved.month, saved.id)"));
  }
  const inputs = join(packing, ".packing-inputs");
  symlinkSync(cwd, inputs);
  run([stage], first, 1);
  rmSync(inputs);
  run([stage], JSON.stringify({ month, orders: [] }), 1);
  const a = run([stage], first);
  assert.equal(run([stage], first), a);
  assert.equal(call("request", a, month).status, "pending");
  const b = run([stage], second);
  assert.notEqual(a, b);
  assert.equal(call("request", b, month).status, "pending");

  const path = join(packing, ".packing-inputs", b + ".json");
  writeFileSync(path, first);
  run([app, "work-checked", b, month], undefined, 1);
  run([stage], second, 1);
  assert.equal(readFileSync(path, "utf8"), first);
  assert.equal(call("status", b, month).status, "pending");
  writeFileSync(path, second);
  const done = call("work-checked", b, month);
  assert.equal(done.rows, 1);
  assert.equal(call("status", a, month).status, "pending");
  rmSync(path);
  assert.deepEqual(call("work-checked", b, month), done);
  assert.equal(call("work-checked", a, month).rows, 1);

  for (const [id, name, row] of [[a, "a.csv", "A,1,150"], [b, "b.csv", "B,2,300"]]) {
    assert.equal(call("save", id, month, name).status, "saved");
    assert.equal(call("save", "--check", id, month, name).status, "verified");
    assert.equal(readFileSync(join(dir, name), "utf8"), "order,units,total_cents\n" + row + "\n");
  }
  run([app, "save", "--check", a, month, "b.csv"], undefined, 1);
  run([app, "save", "--check", b, month, "a.csv"], undefined, 1);
});
