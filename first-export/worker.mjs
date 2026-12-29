// Node 24.24+. One process saves an export request, a separate process does the
// work and SQLite keeps both. Synthetic data, no packages, network or account.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const file = "first-export.sqlite"; // In the directory you run this from.
const rowCount = 100_000;
const idPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;

const recovery = `Use node worker.mjs status ID in the original directory.
Stop if you can't verify the original ID and month.`;

const usage = `Usage:
  node worker.mjs request ID YYYY-MM  Save an export for this ID and month
  node worker.mjs work-checked ID YYYY-MM
                                      Finish this ID only if its month matches
  node worker.mjs work ID             Build the CSV and save it
  node worker.mjs work-next           Finish the oldest pending export
  node worker.mjs status ID           Print pending or succeeded as JSON
  node worker.mjs summary             Print pending and completed counts as JSON
  node worker.mjs csv ID              Write the CSV by ID without verifying its digest
  node worker.mjs --help              Print this help

ID is 1 to 64 letters, digits, dots, underscores or hyphens, starting with a
letter or digit. Reuse it when you retry. Data is saved in ./${file}.

Lost a reply? ${recovery}
Running work-next again can start a different export.
You can repeat work-checked with the original ID and month.

If your starter includes save-csv.mjs, check its --help for --stdout.
Use it with the original ID and month to verify the CSV before piping it.

To finish all pending exports, run work-next until it returns {"status":"idle"}.

Exit codes: 0 success, 1 failed, 2 bad arguments
`;

/**
 * The calculation, kept apart from storage so you can replace or move it.
 * The same input always returns the same CSV, which makes repeating it safe.
 * @param {string} month
 * @param {number} [rows] Number of candidate rows before filtering
 */
export function buildExport(month, rows = rowCount) {
  const lines = ["account,month,row,total_cents"];
  for (let i = 0; i < rows; i++) lines.push(`alice,${month},${i},${(17 * i) % 997}`);
  // Keep one entry per record. Count what we emitted, excluding the header.
  return { csv: lines.join("\n") + "\n", rows: lines.length - 1 };
}

// Callers that only need the CSV can keep using the string helper.
export function buildCsv(month, rows) {
  return buildExport(month, rows).csv;
}

// The worker writes all four fields together. A partial restore is neither
// a job to run nor a finished result. Check presence without loading the CSV.
const pendingResult = "sha256 IS NULL AND csv IS NULL AND rows IS NULL AND bytes IS NULL";
const completeResult = "sha256 IS NOT NULL AND csv IS NOT NULL AND rows IS NOT NULL AND bytes IS NOT NULL";

function readStatus(db, id) {
  const saved = db.prepare(`SELECT month, rows, bytes, sha256,
    ${pendingResult} AS pending, ${completeResult} AS completed
    FROM exports WHERE id = ?`).get(id);
  if (!saved) throw Error(`No export has the ID ${id} in this queue. Check the original directory and ID. Do not resubmit to recover a reply.`);
  const { month, rows, bytes, sha256 } = saved;
  if (saved.pending) return { id, month, status: "pending" };
  if (!saved.completed) throw Error("The saved export is incomplete. Keep the files and check the original queue.");
  return { id, month, status: "succeeded", rows, bytes, sha256 };
}

// Commands that take only an ID leave month undefined and accept any saved month.
function readMatchingStatus(db, id, month) {
  const saved = readStatus(db, id);
  if (month !== undefined && saved.month !== month) {
    throw Error(`${id} is already saved for ${saved.month}. Check the original ID and month. Use a new ID only for a new export.`);
  }
  return saved;
}

function saveRequest(db, id, month) {
  db.prepare("INSERT INTO exports (id, month) VALUES (?, ?) ON CONFLICT(id) DO NOTHING").run(id, month);
  readMatchingStatus(db, id, month);
}

function finishExport(db, id, month) {
  const saved = readMatchingStatus(db, id, month);
  if (saved.status === "succeeded") return;
  const { csv, rows } = buildExport(saved.month);
  const sha256 = createHash("sha256").update(csv).digest("hex");
  // Two workers can both get this far. The first commit wins and the other
  // changes nothing, so the work may repeat but only one result is saved.
  // The month check keeps this CSV out of a row that changed while we built it.
  db.prepare(
    `UPDATE exports SET rows = ?, bytes = ?, sha256 = ?, csv = ? WHERE id = ? AND month = ? AND ${pendingResult}`,
  ).run(rows, Buffer.byteLength(csv), sha256, csv, id, saved.month);
}

// Selection does not reserve the row. If two workers pick the same ID,
// finishExport still saves only one result.
function nextPendingId(db) {
  // Let readStatus stop on an incomplete export before we run a later job.
  return db.prepare(`SELECT id FROM exports WHERE NOT (${completeResult}) ORDER BY rowid LIMIT 1`).get()?.id;
}

function readCsv(db, id) {
  if (readStatus(db, id).status === "pending") throw Error(`${id} is pending. Finish it with work first.`);
  return db.prepare("SELECT csv FROM exports WHERE id = ?").get(id).csv;
}

function run(command, id, month) {
  // A concurrent first writer creates the database before its journal. Check the main file last.
  if (
    command === "request" &&
    ["-journal", "-wal", "-shm"].some((suffix) => existsSync(file + suffix)) &&
    !existsSync(file)
  ) {
    throw Error(`Found SQLite files without ${file}. Keep these files and locate the original queue. Do not resubmit to recover a reply.`);
  }
  // Only request creates the database. Elsewhere a missing file is a mistake.
  if (command !== "request" && !existsSync(file)) {
    throw Error(`No ${file} in this directory. Check the original directory and database. Do not resubmit to recover a reply.`);
  }
  const db = new DatabaseSync(file, {
    timeout: 5_000,
    readOnly: command === "status" || command === "csv" || command === "summary",
  });
  try {
    if (command === "request") db.exec(`CREATE TABLE IF NOT EXISTS exports (
      id TEXT PRIMARY KEY, month TEXT NOT NULL,
      rows INTEGER, bytes INTEGER, sha256 TEXT, csv TEXT
    )`);
    if (command === "summary") {
      // Count one snapshot. A partial export must not look like a finished one.
      const totals = db.prepare(`SELECT
        count(*) FILTER (WHERE ${pendingResult}) AS pending,
        count(*) FILTER (WHERE ${completeResult}) AS completed
        FROM exports WHERE id IS NOT NULL AND month IS NOT NULL
        HAVING pending + completed = (SELECT count(*) FROM exports)`).get();
      if (!totals) throw Error("Inconsistent queue.");
      return JSON.stringify(totals) + "\n";
    }
    if (command === "csv") return readCsv(db, id);
    if (command === "request") saveRequest(db, id, month);
    if (command === "work-next") {
      id = nextPendingId(db);
      if (id === undefined) return JSON.stringify({ status: "idle" }) + "\n";
    }
    if (["work", "work-checked", "work-next"].includes(command)) finishExport(db, id, month);
    return JSON.stringify(readMatchingStatus(db, id, month)) + "\n";
  } finally {
    db.close();
  }
}

function validArgs(args) {
  const [command, id, month] = args;
  if (command === "request" || command === "work-checked") {
    return args.length === 3 && idPattern.test(id) && monthPattern.test(month);
  }
  if (command === "work-next" || command === "summary") return args.length === 1;
  return ["work", "status", "csv"].includes(command) && args.length === 2 && idPattern.test(id);
}

// Importing this file, as the test does, runs nothing.
if (import.meta.main) {
  const args = process.argv.slice(2);
  process.umask(0o077); // New files are readable only by you.
  process.stdout.on("error", () => {
    // The reader went away. Anything already committed is still in SQLite.
    console.error("The output was not delivered.");
    if (args[0] === "work-next") console.error("Running work-next again can start a different export.");
    if (["request", "work", "work-checked", "work-next"].includes(args[0])) console.error(recovery);
    process.exitCode = 1;
  });
  if (args.length === 1 && args[0] === "--help") {
    process.stdout.write(usage);
  } else if (!validArgs(args)) {
    console.error(`Unexpected arguments.\n\n${usage}`);
    process.exitCode = 2;
  } else {
    try {
      process.stdout.write(run(...args));
    } catch (error) {
      console.error(args[0] === "summary"
        ? "Failed: Cannot read the export queue. Check first-export.sqlite in this directory."
        : `Failed: ${error.message}`);
      process.exitCode = 1;
    }
  }
}
