// For a trusted single-user Node app started in the project root.
// Only the terminal command below can start a calculation.
import { execFile } from "node:child_process";
import { hash } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { promisify } from "node:util";

const execute = promisify(execFile);

async function worker(args) {
  if (!args.every(value => typeof value === "string")) throw Error("Use strings for ID and month.");
  const cwd = resolve("first-export");
  if (import.meta.main && cwd !== import.meta.dirname) {
    throw Error("Run node first-export/app.mjs from the app root.");
  }
  if (existsSync("first-export.sqlite")) {
    throw Error("Found first-export.sqlite in the app root. Check both queues before continuing.");
  }
  try {
    const { stdout } = await execute(process.execPath, ["worker.mjs", ...args], {
      cwd, env: {}, timeout: 15_000, maxBuffer: 4 * 1024 * 1024,
    });
    return stdout;
  } catch (error) {
    if (error.code === 2) throw Error("Check the request ID and YYYY-MM month.");
    if (error.stderr?.startsWith("Failed: ")) throw Error(error.stderr.trim());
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
 * @returns {Promise<Response>}
 */
export async function csvResponse(id) {
  const receipt = await csvStatus(id);
  const headers = new Headers({ "Cache-Control": "private, no-store" });
  if (receipt.status === "pending") return Response.json(receipt, { status: 202, headers });

  const csv = await worker(["csv", id]);
  if (Buffer.byteLength(csv) !== receipt.bytes || hash("sha256", csv) !== receipt.sha256) {
    throw Error("CSV does not match its saved receipt.");
  }
  headers.set("Content-Type", "text/csv; charset=utf-8");
  headers.set("Content-Disposition", 'attachment; filename="export.csv"');
  return new Response(csv, { headers });
}

if (import.meta.main) {
  process.stdout.on("error", () => {
    console.error("Output interrupted. Check the saved status with the same ID.");
    process.exitCode = 1;
  });
  const args = process.argv.slice(2);
  if (!["request", "status", "work", "csv"].includes(args[0])) {
    console.error("Use request ID YYYY-MM, status ID, work ID or csv ID.");
    process.exitCode = 2;
  } else {
    worker(args).then(stdout => process.stdout.write(stdout)).catch(error => {
      console.error(error.message);
      process.exitCode = 1;
    });
  }
}
