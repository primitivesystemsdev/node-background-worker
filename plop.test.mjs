import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import registerWorker from "./plop.mjs";

test("the Plop action needs a new folder and an explicit yes", t => {
  const root = mkdtempSync(join(tmpdir(), "plop worker "));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  let generator;
  const plop = {
    getDestBasePath: () => root,
    getGeneratorList: () => generator ? [generator] : [],
    setGenerator: (name, config) => { generator = { name, ...config }; },
  };
  registerWorker(plop);
  assert.throws(() => registerWorker(plop), /already registered/);
  assert.equal(generator.name, "first-csv-worker");
  assert.equal(generator.prompts[0].default, false);
  const [generate] = generator.actions;
  for (const create of [undefined, false, "no"]) generate({ create });
  assert.deepEqual(readdirSync(root), []);

  generate({ create: true });
  const folder = join(root, "first-export");
  for (const file of ["worker.mjs", "save-csv.mjs", "save-csv.test.mjs"]) {
    assert.deepEqual(readFileSync(join(folder, file)), readFileSync(new URL(`./first-export/${file}`, import.meta.url)));
  }
  assert.match(readFileSync(join(folder, ".gitignore"), "utf8"), /^first-export\.sqlite\*$/m);
  const queue = join(folder, "first-export.sqlite");
  writeFileSync(queue, "existing", { flag: "wx" });
  assert.throws(() => generate({ create: true }), /already exists/);
  assert.equal(readFileSync(queue, "utf8"), "existing");
});
