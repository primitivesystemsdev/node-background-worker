// Node 24.24+ on 24.x or 26.15.1+ on 26.x, macOS or Linux. Copies one finished
// CSV out of SQLite into a new file, checks an existing file against it or
// writes the verified bytes to stdout. Never runs the worker or changes the queue.
import { isUtf8 } from "node:buffer";
import { createHash, randomUUID } from "node:crypto";
import {
  closeSync, constants, fstatSync, fsyncSync, linkSync, lstatSync, openSync, readSync, unlinkSync, writeFileSync,
} from "node:fs";
import { DatabaseSync } from "node:sqlite";

const database = "first-export.sqlite"; // In the directory you run this from.
const idPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;
const outputPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,123}\.csv$/;

const usage = `Usage:
  node save-csv.mjs ID YYYY-MM OUTPUT.csv          Save a finished export as a new file
  node save-csv.mjs --check ID YYYY-MM OUTPUT.csv  Compare an existing file, read-only
  node save-csv.mjs --stdout ID YYYY-MM            Write the verified CSV to stdout, read-only
  node save-csv.mjs --help                         Print this help

Run this in the private local directory that contains ${database}. Use the
ID and month from the original request. The export must already be finished.

OUTPUT.csv is a filename in this directory, up to 128 letters, digits, dots,
underscores or hyphens. It starts with a letter or digit and ends in .csv.
Use a new name to save, or an existing one with --check.

An existing file stays untouched, even if empty. If you lose the reply, the
download may already exist. Run --check with the same ID, month and filename.
If every byte matches, it prints the receipt with status "verified". Matching
bytes do not identify who created the file. The export runs only in the worker.

The JSON receipt reports the stored row count. All three modes check the
month, byte count, SHA-256 and UTF-8 before writing any output. Saving a
new file requires a local disk with hard link support.

--stdout writes only the original CSV bytes. It
creates no file and prints no receipt. In a pipeline, check the exit status of
this command as well as the program reading from it.

If saving a new file stops midway, it can leave a private .save-csv-*.tmp file here. You
can delete that file once no save is running.

Exit codes: 0 saved, verified or streamed, 1 failed, 2 bad arguments
`;

// Messages that are safe to print. Other errors can contain paths or data.
class Failure extends Error {}

function readRecord(id) {
  if (!lstatSync(database, { throwIfNoEntry: false })?.isFile()) {
    throw new Failure(`No ${database} file in this directory. Run this where you saved the request.`);
  }
  try {
    const db = new DatabaseSync(database, { readOnly: true, timeout: 5_000 });
    try {
      // Read the stored bytes. Decoding to a string could hide invalid text.
      return db.prepare(
        "SELECT month, rows, bytes, sha256, CAST(csv AS BLOB) AS csv FROM exports WHERE id = ?",
      ).get(id);
    } finally {
      db.close();
    }
  } catch {
    throw new Failure(`Cannot read the export from ${database}. It may be busy, damaged or in another format.`);
  }
}

function readVerified(id, month) {
  const saved = readRecord(id);
  if (!saved) throw new Failure("No export has this ID. Check the ID and the directory.");
  if (saved.month !== month) throw new Failure("This ID is saved for a different month. Check the original request.");

  const { rows, bytes, sha256, csv } = saved;
  const result = [rows, bytes, sha256, csv];
  if (result.every((value) => value === null)) {
    throw new Failure("This export is pending. Check its status before saving.");
  }
  if (result.includes(null)) throw new Failure("The saved result is incomplete. Nothing was written.");
  if (!Number.isSafeInteger(rows) || rows < 0) {
    throw new Failure("The saved row count is invalid. Nothing was written.");
  }
  if (bytes === 0 || bytes !== csv.length || sha256 !== createHash("sha256").update(csv).digest("hex")) {
    throw new Failure("The CSV is empty or does not match its saved size and SHA-256. Nothing was written.");
  }
  if (!isUtf8(csv)) throw new Failure("The saved CSV is not valid UTF-8. Nothing was written.");
  return { rows, bytes, sha256, csv };
}

function saveNew(csv, output) {
  try {
    const temp = `.save-csv-${randomUUID()}.tmp`;
    const fd = openSync(temp, "wx", 0o600);
    try {
      try {
        writeFileSync(fd, csv);
        fsyncSync(fd);
      } finally {
        closeSync(fd);
      }
      // The complete file appears in one step. Unlike rename, link fails if the
      // name is taken, so concurrent saves cannot replace each other.
      linkSync(temp, output);
    } finally {
      try {
        unlinkSync(temp);
      } catch {
        console.error("Could not remove a private .save-csv-*.tmp file from this directory.");
      }
    }
  } catch (error) {
    throw new Failure(error.code === "EEXIST"
      ? "That output filename already exists and was not changed. Compare it with --check, or choose a new filename."
      : "Could not save the CSV. Check free space, write access and hard link support in this directory.");
  }
}

function checkExisting(csv, output) {
  let matches;
  try {
    // Do not follow a symlink, or wait for a writer if this is a named pipe.
    const fd = openSync(output, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const stat = fstatSync(fd);
      if (!stat.isFile()) throw Error("Not a regular file");
      if (stat.size === csv.length) {
        const data = Buffer.alloc(csv.length);
        let length = 0;
        while (length < data.length) {
          const count = readSync(fd, data, length, data.length - length, null);
          if (count === 0) break;
          length += count;
        }
        // One more read must find the end, in case the file grew.
        matches = length === data.length && readSync(fd, Buffer.alloc(1)) === 0 && data.equals(csv);
      }
    } finally {
      closeSync(fd);
    }
  } catch (error) {
    throw new Failure(error.code === "ENOENT"
      ? "That output file does not exist in this directory. Run the command without --check to save it."
      : "Cannot read that output as a regular file in this directory. Nothing was changed.");
  }
  if (!matches) {
    throw new Failure("That output file does not match this export and was not changed. Save under a new filename.");
  }
}

function run(mode, id, month, file) {
  const { csv, ...receipt } = readVerified(id, month);
  if (mode === "--stdout") return csv; // Still bytes, never decoded.
  const check = mode === "--check";
  if (check) checkExisting(csv, file);
  else saveNew(csv, file);
  return JSON.stringify({ id, month, status: check ? "verified" : "saved", ...receipt, file }) + "\n";
}

function validArgs(mode, args) {
  const [id, month, output] = args;
  const validOutput = mode === "--stdout" ? args.length === 2 : args.length === 3 && outputPattern.test(output);
  return validOutput && idPattern.test(id) && monthPattern.test(month);
}

const lostOutput = {
  "--check": "The output was not delivered. Nothing was changed. It is safe to run the same check again.",
  "--stdout": "The CSV was not fully delivered. Discard any partial output. The queue was not changed.",
  save: "The output was not delivered. Any requested CSV was already saved. For a receipt, run --check with the same ID, month and filename.",
};

const args = process.argv.slice(2);
const mode = args[0] === "--check" || args[0] === "--stdout" ? args.shift() : "save";
process.stdout.on("error", () => {
  // A pipe can close after some CSV bytes have already reached the reader.
  console.error(lostOutput[mode]);
  process.exitCode = 1;
});
if (mode === "save" && args.length === 1 && args[0] === "--help") {
  process.stdout.write(usage);
} else if (!validArgs(mode, args)) {
  console.error(`Unexpected arguments.\n\n${usage}`);
  process.exitCode = 2;
} else {
  try {
    process.stdout.write(run(mode, ...args));
  } catch (error) {
    console.error(`Failed: ${error instanceof Failure ? error.message : "Unexpected error. Check this directory and try again."}`);
    process.exitCode = 1;
  }
}
