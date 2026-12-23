// Optional, after generating first-job and installing csv-parse in inventory.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { hash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const header = "sku,onHand,target,packSize\n";
const input = header + "BOLT-8,3,15,5\nNUT-8,15,15,5\n";
const digest = bytes => hash("sha256", bytes);

function fixture(t) {
  // Resolve the optional parser from inventory. Never copy or open an existing queue.
  const cwd = mkdtempSync(join(import.meta.dirname, ".csv-check-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, "first-job"));
  for (const name of ["request-csv.mjs", "stock.mjs", "first-job/job.json",
    "first-job/worker.mjs", "first-job/check-job-input.mjs"]) {
    copyFileSync(join(import.meta.dirname, name), join(cwd, name));
  }
  function run(args, input, error) {
    const child = spawnSync(process.execPath, args, { cwd, input, env: {}, timeout: 25_000, encoding: "utf8" });
    assert.ifError(child.error);
    if (!error) {
      assert.equal(child.status, 0, child.stderr);
      return JSON.parse(child.stdout);
    }
    assert.equal(child.status, 1);
    assert.equal(child.stdout, "");
    assert.match(child.stderr, error);
    assert.doesNotMatch(child.stderr, /PRIVATE/);
  }
  const request = (csv, error) => run(["request-csv.mjs", "shelf"], csv, error);
  return { cwd, request, run };
}

test("reopen, verify the order bytes and recover the same job after columns move", t => {
  const { cwd, request, run } = fixture(t);
  assert.deepEqual(request(input), { id: "shelf", status: "pending" });
  const worker = ["first-job/worker.mjs", "work-next"];
  const receipt = run([...worker, "--id", "shelf"]);
  // 12 short. Order three packs of five. The second SKU needs no order.
  const result = '[{"sku":"BOLT-8","packSize":5,"packs":3}]';
  const expected = Buffer.from("sku,pack_size,packs,units\r\nBOLT-8,5,3,15\r\n");
  assert.deepEqual(receipt, { id: "shelf", status: "succeeded", bytes: result.length, sha256: digest(result) });
  assert.deepEqual(request('\uFEFF"target",sku,packSize,onHand\r\n15,"BOLT-8",5,03\r\n15,NUT-8,5,15'), receipt);
  request(input.replace("3,15", "4,15"), /new ID/);
  assert.deepEqual(run(worker), { status: "idle" });
  const save = ["stock.mjs", "save", "shelf", "order.csv"];
  assert.deepEqual(run(save), {
    id: "shelf", file: "order.csv", rows: 1, bytes: expected.length, sha256: digest(expected),
  });
  run(save, undefined, /left alone/);
  assert.deepEqual(readFileSync(join(cwd, "order.csv")), expected);
});

test("reject the whole file before a bad row reaches the queue", t => {
  const { cwd, request } = fixture(t);
  request("sku,target,target,packSize\nPRIVATE,1,2,3", /Duplicate CSV header/);
  request("sku,onHand,target,PRIVATE\nPRIVATE,1,2,3", /headers/);
  for (const count of ['"9,000"', "", "1e3", "0.1", "PRIVATE"]) {
    request(input + `PRIVATE,${count},3,5`, /onHand.*row 3/);
  }
  request(input + 'PRIVATE,1,"unterminated', /quoting/);
  request(input + "PRIVATE,2,3", /field count/);
  request(input + "PRIVATE,2,3,0", /row 3/);
  request(input + "PRIVATE,1000001,3,5", /row 3/);
  request(input + "NUT-8,2,3,1", /row 3/);
  request(input + '"PRIVATE,SKU",2,3,1', /row 3/);
  request(Buffer.from([0xff]), /UTF-8/);
  request(Buffer.alloc(262145, 65), /256 KiB/);
  assert.equal(existsSync(join(cwd, "first-job/requests.sqlite")), false);
});

test("accept a full batch and reject one extra row", t => {
  const { request } = fixture(t);
  const batch = header + Array.from({ length: 2_000 }, (_, i) => `SKU${i},0,1000000,1\n`).join("");
  request(batch + "LAST,1,2,3\n", /2,000/);
  assert.equal(request(batch).status, "pending");
});
