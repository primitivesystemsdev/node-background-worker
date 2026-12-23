// Manual check in a trusted project. Run from the template root.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { hash } from "node:crypto";
import { lstatSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";

// Runner SHA-256 values for 0.2.0, 0.2.1 and the identical 0.6.0, 0.6.1 and 0.7.0 runners.
// All five releases use the same JSON checker.
const runner = {
  "worker.mjs": [
    "7645ba0bd6fd4bc3be06be2979d5a6d5293ffb417e3d5e42a9b08d13657b0fed",
    "5df6a1210e60d0b71de208462bbcc47228a2d07a78ea9e7efeeefeef348c8b47",
    "047bf4f4e43b18dc12e764805a8ea0cbefa925ae8f3bfa87a4784e40a07eac36",
  ],
  "check-job-input.mjs": ["de287e71ac09f3e6176ba733eff519a80a939071dd4144ecf9399ef14d617088"],
};

function read(file) {
  const stat = lstatSync(file);
  assert(stat.isFile() && stat.size <= 262144);
  return readFileSync(file);
}

async function confirm({ spec, sha256 }) {
  const lines = createInterface({ input: process.stdin, output: process.stderr });
  try {
    process.stderr.write(`Entry ${spec}\nSHA-256 ${sha256}\n`);
    process.stderr.write("Run this code on sample.json with your permissions and print the result? Type yes to run. ");
    for await (const line of lines) return line === "yes";
    return false;
  } finally {
    lines.close();
  }
}

async function check() {
  let step = "Run node check-function.mjs [--invoice] from the project root.";
  let dir;
  try {
    const invoice = process.argv.length === 3 && process.argv[2] === "--invoice";
    assert(process.argv.length === 2 || invoice);
    assert.equal(process.cwd(), import.meta.dirname);
    step = invoice
      ? "Check invoice-worker/ and its sample.json. For a fresh setup, see first-worker@0.7.0 in README.md."
      : "See “Test your own function” in README.md. Use sample.json and first-job/ from --init --from.";
    const root = invoice ? join(process.cwd(), "invoice-worker") : process.cwd();
    const queue = join(root, "first-job");
    assert(lstatSync(root).isDirectory() && lstatSync(queue).isDirectory());
    const input = read(join(root, "sample.json"));
    const job = JSON.parse(read(join(queue, "job.json")));

    // The worker resolves the entry from its parent. A sibling gives it the
    // same app code and a fresh database, even if the real queue has a backlog.
    dir = mkdtempSync(join(root, ".worker-check-"));
    step = "Use the unmodified worker and JSON checker from first-worker 0.2.0, 0.2.1, 0.6.0, 0.6.1 or 0.7.0.";
    for (const [file, digests] of Object.entries(runner)) {
      const bytes = read(join(queue, file));
      assert(digests.includes(hash("sha256", bytes)));
      writeFileSync(join(dir, file), bytes);
    }
    const { describeJob } = await import(pathToFileURL(join(dir, "worker.mjs")));
    step = "Review job.json, the export path and the entry digest.";
    assert.deepEqual(job, describeJob(root, job.spec));
    if (invoice) {
      assert.equal(job.spec, "./report.mts#buildReport");
      process.stderr.write("Project invoice-worker/\n");
    }
    if (!await confirm(job)) {
      console.error("Cancelled before running the function.");
      process.exitCode = 2;
      return;
    }
    writeFileSync(join(dir, "job.json"), JSON.stringify(job));

    const id = "sample";
    function run(action) {
      step = `Could not verify ${action}. Check the input, plain Node imports and unexpected output.`;
      const args = ["worker.mjs", action];
      if (action !== "work-next") args.push(id);
      const child = spawnSync(process.execPath, args, {
        cwd: dir, env: {}, timeout: 30_000, encoding: "utf8",
        input: action === "request" ? input : undefined,
      });
      assert.equal(child.status, 0);
      assert.equal(child.stderr, "");
      const value = JSON.parse(child.stdout);
      assert.equal(child.stdout, JSON.stringify(value) + "\n");
      return value;
    }

    const pending = run("request");
    assert.deepEqual(pending, { id, status: "pending" });
    assert.deepEqual(run("status"), pending);
    const receipt = run("work-next");
    const result = run("result");
    const json = JSON.stringify(result);
    assert.deepEqual(receipt, {
      id, status: "succeeded", bytes: Buffer.byteLength(json), sha256: hash("sha256", json),
    });
    assert.deepEqual(run("request"), receipt);
    assert.deepEqual(run("work-next"), { status: "idle" });
    console.log(JSON.stringify({ receipt, result }));
  } catch {
    console.error(step);
    process.exitCode = 1;
  } finally {
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
}

if (import.meta.main) await check();
