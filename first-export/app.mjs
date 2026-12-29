// For a trusted single-user Node app started in the project root.
// Only the terminal command below can start a calculation.
import { execFile } from "node:child_process";
import { hash } from "node:crypto";
import { existsSync } from "node:fs";
import { basename, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";

const execute = promisify(execFile);

async function worker(args) {
  if (!args.every(value => typeof value === "string")) throw Error("Use strings for ID and month.");
  const cwd = resolve("first-export");
  // A bundled route can live elsewhere. Direct imports of app.mjs must
  // use the same queue as the terminal in the original checkout.
  const direct = import.meta.main || basename(import.meta.filename ?? "") === "app.mjs";
  if (direct && cwd !== import.meta.dirname) {
    throw Error("Start Node in the original app root containing first-export/app.mjs. Check status there before retrying.");
  }
  // A partial restore can leave a journal in either location. Check for
  // the database last so a new writer can create it before its journal.
  for (const database of ["first-export.sqlite", resolve(cwd, "first-export.sqlite")]) {
    if (["-journal", "-wal", "-shm"].some(suffix => existsSync(database + suffix)) && !existsSync(database)) {
      throw Error("Found SQLite files without first-export.sqlite. Keep the files together and find the original queue.");
    }
  }
  if (existsSync("first-export.sqlite")) {
    throw Error("Found first-export.sqlite in the app root. Check both queues before continuing.");
  }
  // Only request creates the database. A new installation can wait for it.
  if (args[0] === "work-next" && !existsSync(resolve(cwd, "first-export.sqlite"))) {
    if (!existsSync(resolve(cwd, "worker.mjs"))) throw Error("Missing first-export/worker.mjs.");
    return '{"status":"idle"}\n';
  }
  const save = args[0] === "save"; // Only the terminal can save, check or pipe the file.
  const check = save && args[1] === "--check";
  const pipe = save && args[1] === "--stdout";
  try {
    const command = save ? ["save-csv.mjs", ...args.slice(1)] : ["worker.mjs", ...args];
    const { stdout } = await execute(process.execPath, command, {
      cwd, env: {}, timeout: 15_000, maxBuffer: 4 * 1024 * 1024,
      encoding: pipe ? "buffer" : "utf8",
    });
    return stdout;
  } catch (error) {
    if (pipe) {
      if (error.code === 2) {
        throw Object.assign(Error("Use save --stdout ID YYYY-MM with a matching save-csv.mjs."), { exitCode: 2 });
      }
      throw Error("CSV unavailable. Check the saved ID, month and status, the receipt and the 4 MiB limit.");
    }
    if (save && error.code === 2) {
      throw Object.assign(Error("Check the ID, YYYY-MM month and filename. Run node first-export/save-csv.mjs --help for naming rules."), { exitCode: 2 });
    }
    if (args[0] === "work-checked" && error.code === 2) {
      throw Object.assign(Error("Use work-checked ID YYYY-MM with a worker that supports it."), { exitCode: 2 });
    }
    if (error.code === 2) throw Error("Check the request ID and YYYY-MM month.");
    if (error.stderr?.startsWith("Failed: No first-export.sqlite ") ||
        error.stderr?.startsWith("Failed: No export has this ID.") ||
        error.stderr?.startsWith("Failed: No export has the ID ")) {
      throw Error("Cannot find this export here. Check the ID and first-export/first-export.sqlite in the original checkout.");
    }
    // Keep the helper's diagnostics out of check output.
    if (check) throw Error("File not verified. Check the ID, month, saved status and file in first-export/ before saving again.");
    if (error.stderr?.startsWith("Failed: ")) throw Error(error.stderr.trim());
    if (save) throw Error("Save not confirmed. Check first-export/save-csv.mjs and the output file in first-export/ before retrying.");
    throw Error("Check first-export/worker.mjs and the saved status before retrying.");
  }
}

/**
 * @typedef {{id: string, month: string} & ({status: "pending"} |
 *   {status: "succeeded", rows: number, bytes: number, sha256: string})} Receipt
 */

/** @param {string} id @param {string} month @returns {Promise<Receipt>} */
export async function requestCsv(id, month) {
  return JSON.parse(await worker(["request", id, month]));
}

/** @param {string} id @returns {Promise<Receipt>} */
export async function csvStatus(id) {
  return JSON.parse(await worker(["status", id]));
}

/** Return a pending receipt or the checked download for an authorized ID.
 * @param {string} id
 * @param {{ month: string }} [approved] Month saved by the app when it approved the export.
 * @returns {Promise<Response>}
 */
export async function csvResponse(id, approved) {
  const month = approved?.month;
  const receipt = await csvStatus(id);
  const headers = new Headers({ "Cache-Control": "private, no-store" });
  if (approved !== undefined && receipt.month !== month) {
    return Response.json({ error: "month_conflict" }, { status: 409, headers });
  }
  if (receipt.status === "pending") return Response.json(receipt, { status: 202, headers });

  const csv = await worker(["csv", id]);
  if (Buffer.byteLength(csv) !== receipt.bytes || hash("sha256", csv) !== receipt.sha256) {
    throw Error("CSV does not match its saved receipt.");
  }
  headers.set("Content-Type", "text/csv; charset=utf-8");
  headers.set("Content-Disposition", 'attachment; filename="export.csv"');
  return new Response(csv, { headers });
}

// One local pickup at a time. Stop between calls so an active one keeps its deadline.
async function serve() {
  const stop = new AbortController();
  for (const name of ["SIGTERM", "SIGINT"]) process.on(name, () => stop.abort());
  process.stdout.on("error", () => stop.abort());

  let delay = 1_000;
  while (!stop.signal.aborted) {
    const output = await worker(["work-next"]);
    const { status } = JSON.parse(output);
    if (status === "succeeded") {
      process.stdout.write(output);
      delay = 1_000;
      continue;
    }
    if (status !== "idle") throw Error("Unexpected pickup response. Check the saved status.");
    if (delay === 1_000) process.stdout.write(output); // Only announce the transition to idle.
    try {
      await sleep(delay, undefined, { signal: stop.signal });
    } catch (error) {
      if (!stop.signal.aborted) throw error;
    }
    delay = Math.min(8_000, delay * 2);
  }
}

if (import.meta.main) {
  process.stdout.on("error", () => {
    console.error("Output interrupted. Discard any partial output and check the saved status with the same ID.");
    process.exitCode = 1;
  });
  const args = process.argv.slice(2);
  const loop = args.length === 1 && args[0] === "serve";
  const save = args[0] === "save" && args.length === (args[1] === "--check" ? 5 : 4);
  if (!loop && !save && !["request", "status", "work", "work-checked", "csv"].includes(args[0])) {
    console.error("Use request ID YYYY-MM, status ID [YYYY-MM], work ID, work-checked ID YYYY-MM, serve, csv ID, save ID YYYY-MM OUTPUT.csv (new file in first-export/), save --check ID YYYY-MM FILE.csv (existing file in first-export/) or save --stdout ID YYYY-MM.");
    process.exitCode = 2;
  } else {
    const month = args[0] === "status" && args.length === 3 ? args.pop() : undefined;
    const task = loop ? serve() : worker(args).then(stdout => {
      if (month !== undefined && JSON.parse(stdout).month !== month) {
        throw Error("Saved month differs. Check the original checkout and request before pickup.");
      }
      process.stdout.write(stdout);
    });
    task.catch(error => {
      console.error(error.message);
      process.exitCode = error.exitCode ?? 1;
    });
  }
}
