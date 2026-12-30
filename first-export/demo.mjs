// A manual smoke test. Only the synthetic demo ID is eligible for pickup.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

const id = "demo-november";
const month = "2026-11";

function worker(command) {
  const args = ["worker.mjs", command, id];
  if (command === "request") args.push(month);
  // Each process starts in this folder, even when called from the app root.
  const bytes = execFileSync(process.execPath, args, {
    cwd: import.meta.dirname,
    maxBuffer: 4 * 1024 * 1024,
    timeout: 15_000,
    stdio: ["ignore", "pipe", "pipe"],
  });
  return command === "csv" ? bytes : JSON.parse(bytes);
}

function demo(mode) {
  // A resume must never create a replacement for a missing request.
  const read = mode === "--finish" || mode === "--status";
  const saved = worker(read ? "status" : "request");
  assert.equal(saved.id, id);
  assert.equal(saved.month, month);
  if (mode === "--request-only" || mode === "--status") return saved;

  const receipt = worker("work");
  assert.deepEqual(worker("status"), receipt);
  if (saved.status === "succeeded") assert.deepEqual(receipt, saved);

  const csv = worker("csv");
  assert.deepEqual(receipt, {
    id, month, status: "succeeded", rows: 100_000, bytes: 2_377_880,
    sha256: "0521686ea4ff8ff6890666933705c377ba11b5cbc4a9bc39f91a015d6b43b10e",
  });
  assert.equal(csv.length, receipt.bytes);
  assert.equal(createHash("sha256").update(csv).digest("hex"), receipt.sha256);
  return receipt;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length && !["--request-only", "--status", "--finish"].includes(args[0]))) {
    console.error("Usage: node first-export/demo.mjs [--request-only | --status | --finish]");
    process.exitCode = 2;
  } else {
    try {
      console.log(JSON.stringify(demo(args[0])));
    } catch {
      console.error("Could not confirm the November demo. Check the worker, saved request and local disk.");
      process.exitCode = 1;
    }
  }
}
