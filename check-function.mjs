// Run from the template root, or opt in to checking the current app with --here.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { hash } from "node:crypto";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";

// Match the two SHA-256 digests as a pair before importing either file.
// The first six releases below share the same JSON checker.
const originalChecker = "de287e71ac09f3e6176ba733eff519a80a939071dd4144ecf9399ef14d617088";
const runtimeChecker = "7c4a1e6e89f2dd5ac862432564758d16fb3fbf56ed7903412494c3520d86c93d";
const arrayInputChecker = "c023ce765318d9c9c2699186b90c00f7050c1778442f8fca429079f33e33426d";
const sharedWorker = "de1d775545bb9ef6c71ce0a7ddcf35b6cf7b13f934777611effb589f6dbb74ca";
const fileInputWorker = "62cccddf4d0fab5eaf88b11eb1e4e7682dc17260a1cc592293ea1f8b8f8168c8";
const volumeWorkers = new Map([
  ["ae1526ce07254769ffec2e521a102a02c8041a0b0a15cf8e6c0aad1b00b6b46b", [runtimeChecker]], // 0.10.0
  ["fdad2c63866ca7fc1da8e1e9b18e506697fc80a27bcf1e501777aabbf53a1d71", [runtimeChecker]], // 0.11.0
  ["80c7b8de4743653bf03173909e88940b065060563bf868364fd062e1ab824026", [runtimeChecker]], // 0.12.0, 0.13.0, 0.14.0
  ["af8c9b4a2fd9d5f3e4cf8d85798387161618e8e96ae7b26aa801230fa2cf37de", [runtimeChecker]], // 0.15.0, 0.15.1, 0.16.0
  ["fed60a58e434c4bbc5787ea019d1718fe5b1243012f8ea3697593a775c2758a4", [runtimeChecker]], // 0.17.0 through 0.19.4
  ["a9dbfb2472b56ccf6fa05e2e4652ac8f56e11572f34376594eb98b4ecc7c41cb", [runtimeChecker]], // 0.20.0
  [sharedWorker, [runtimeChecker, arrayInputChecker]], // 0.21.0 through 0.25.0
  [fileInputWorker, [arrayInputChecker]], // 0.26.0 and 0.27.0
  ["0280fe3a08f70d73353d1c6de1e9cd8a23db6ac09d54247c0ee235ff131d64b2", [arrayInputChecker]], // 0.28.0 through 0.42.0
  ["ceb040b46792af637dc24b22d0ace0141cb804000c97f5237be3dc7b80428c48", [arrayInputChecker]], // 0.42.1 through 0.53.0
  ["a12fbf928980dc762a9aabd44c609f0a73dd3e71c42fb05d9c39cb9aaaac267a", [arrayInputChecker]], // 0.54.0 through 0.58.1
  ["67947a868936177e741ac80d643453e43fd6cc54c260ff18bd32ed8626b6234c", [arrayInputChecker]], // 0.59.0 and 0.60.0. Recovery points to the original worker folder.
  ["309aad96472344ea5bd124b3cad457e606953524bd96d59e849db4f35a4f1118", [arrayInputChecker]], // 0.61.0. Optional timing for temporary trials.
  ["91b0d3ef9c1e39852b391727897b45f067d2d9e05c3642c72449041973af288c",
    ["3decef5e558b836e20d49673e6546b3bc97dc71a08bec0b5fc677c253eb546db"]], // 0.90.1 and 0.91.0
]);
const checkersByWorker = new Map([
  ["7645ba0bd6fd4bc3be06be2979d5a6d5293ffb417e3d5e42a9b08d13657b0fed", [originalChecker]], // 0.2.0
  ["5df6a1210e60d0b71de208462bbcc47228a2d07a78ea9e7efeeefeef348c8b47", [originalChecker]], // 0.2.1
  ["047bf4f4e43b18dc12e764805a8ea0cbefa925ae8f3bfa87a4784e40a07eac36", [originalChecker]], // 0.6.0, 0.6.1, 0.7.0
  ["f892e3ceb71cbcbb3703c8ebe5cab7cbb22084caaf977cfe65bd951c92e77843", [originalChecker]], // 0.8.0
  ["055aa402f6fc02fbe713bdf355e10732fc3477ab47f5f4f1f3837d9760218178", [runtimeChecker]], // 0.8.1
  ["97dd1e9e49d8fd09319dbc22d95c4a3388e15eb0d583083299d769889e8f433a", [runtimeChecker]], // 0.9.0
  ...volumeWorkers,
]);

function read(file) {
  const stat = lstatSync(file);
  assert(stat.isFile() && stat.size <= 262144);
  return readFileSync(file);
}

async function confirm({ spec, sha256 }) {
  const lines = createInterface({ input: process.stdin, output: process.stderr });
  try {
    process.stderr.write(`Entry ${spec}\nSHA-256 ${sha256}\n`);
    process.stderr.write("This check uses a temporary queue. The sample receipt won’t be saved in first-job/.\n");
    process.stderr.write("Run this code on sample.json with your permissions and print the result? Type yes to run. ");
    for await (const line of lines) return line === "yes";
    return false;
  } finally {
    lines.close();
  }
}

async function check() {
  let step = "Use node check-function.mjs [--here] [--timeout-ms N] for your app, or --invoice or --forecast at the template root.";
  let dir;
  try {
    const options = process.argv.slice(2);
    const option = options[0];
    const here = option === "--here";
    const project = option === "--invoice" || option === "--forecast" ? option.slice(2) + "-worker" : null;
    if (here || project) options.shift();
    if (!here) assert.equal(process.cwd(), import.meta.dirname);
    let workTimeout = 30_000;
    if (options.length) {
      assert(!project && options.length === 2 && options[0] === "--timeout-ms");
      step = "Use a whole number of milliseconds from 1 to 3600000.";
      assert(/^[1-9]\d{0,6}$/.test(options[1]));
      workTimeout = Number(options[1]);
      assert(workTimeout <= 3_600_000);
    }
    step = project
      ? `Check ${project}/ and its sample.json. For a fresh setup, see README.md.`
      : "See “Test your own function” in README.md. Run from the app folder containing first-job/.";
    const root = project ? join(process.cwd(), project) : process.cwd();
    const queue = join(root, "first-job");
    assert(lstatSync(root).isDirectory() && lstatSync(queue).isDirectory());
    if (!project) {
      step = "Use a regular sample.json file up to 256 KiB beside first-job/. " +
        "--init --from doesn't create it. For a new report see “Use your function” in README.md. " +
        "If you already requested a job, stop and find the original input.";
    }
    const sample = join(root, "sample.json");
    const input = read(sample);
    step = "Check first-job/job.json in the original project.";
    const job = JSON.parse(read(join(queue, "job.json")));

    // The worker resolves the entry from its parent. A sibling gives it the
    // same app code and a fresh database, even if the real queue has a backlog.
    dir = mkdtempSync(join(root, ".worker-check-"));
    step = "Use the unmodified worker and JSON checker from the same release. This check supports 0.2.0, 0.2.1, 0.6.0 through 0.61.0, 0.90.1 and 0.91.0.";
    const worker = read(join(queue, "worker.mjs"));
    const checker = read(join(queue, "check-job-input.mjs"));
    const workerHash = hash("sha256", worker);
    assert(checkersByWorker.get(workerHash)?.includes(hash("sha256", checker)));
    writeFileSync(join(dir, "worker.mjs"), worker);
    writeFileSync(join(dir, "check-job-input.mjs"), checker);
    const { describeJob } = await import(pathToFileURL(join(dir, "worker.mjs")));
    step = "Review job.json, the export path and the entry digest.";
    const expected = describeJob(root, job.spec);
    const separate = volumeWorkers.has(workerHash) && job.state === "separate";
    if (separate) Object.assign(expected, { state: "separate", queue: "first-job" });
    assert.deepEqual(job, expected);
    if (project) {
      assert.equal(job.spec, option === "--forecast" ? "./forecast.ts#forecast" : "./report.mts#buildReport");
      process.stderr.write(`Project ${project}/\n`);
    }
    if (here) process.stderr.write(`App ${JSON.stringify(root)}\n`);
    if (!await confirm(job)) {
      console.error("Cancelled before running the function.");
      process.exitCode = 2;
      return;
    }
    // The editor can save a new sample while the confirmation prompt is open.
    step = "sample.json changed or is unavailable. Review the saved file and run the check again.";
    assert(input.equals(read(sample)));

    step = "Could not prepare the temporary test queue.";
    // A separate queue is bound to its folder name. Prepare only the disposable copy.
    if (separate) {
      mkdirSync(join(dir, "state"), { mode: 0o700 });
      job.queue = basename(dir);
    }
    writeFileSync(join(dir, "job.json"), JSON.stringify(job));

    const id = "sample";
    function run(action, timeout = 30_000) {
      step = `Could not verify ${action}. Check the input, plain Node imports and unexpected output.`;
      const args = ["worker.mjs", action];
      if (action !== "work-next" && action !== "prepare-state") args.push(id);
      const child = spawnSync(process.execPath, args, {
        cwd: dir, env: {}, timeout, encoding: "utf8",
        input: action === "request" ? input : undefined,
      });
      if (child.error?.code === "ETIMEDOUT") {
        step = `The temporary ${action} step exceeded ${timeout} ms. Check for running processes before trying again.`;
        throw child.error;
      }
      assert.equal(child.status, 0);
      assert.equal(child.stderr, "");
      const value = JSON.parse(child.stdout);
      assert.equal(child.stdout, JSON.stringify(value) + "\n");
      return value;
    }

    if (separate) assert.deepEqual(run("prepare-state"), { status: "prepared" });
    const pending = run("request");
    assert.deepEqual(pending, { id, status: "pending" });
    assert.deepEqual(run("status"), pending);
    const receipt = run("work-next", workTimeout);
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
