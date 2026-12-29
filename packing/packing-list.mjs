// A small private JSON snapshot. Prepare it before requesting a CSV.
// No database access here. A completed request already owns its saved result.
import { hash } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const directory = new URL("./.packing-inputs", import.meta.url);
const fileFor = id => new URL(directory.href + "/" + id + ".json");
const limit = 64 * 1024;

function directoryCheck() {
  const dir = lstatSync(directory);
  if (!dir.isDirectory() || (dir.mode & 0o077)) throw Error();
}

function readInput(file) {
  directoryCheck();
  const entry = lstatSync(file);
  if (!entry.isFile() || (entry.mode & 0o077) || entry.size > limit) throw Error();
  return readFileSync(file);
}

function parse(bytes) {
  const { month, orders } = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  if (typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
      !Array.isArray(orders) || !orders.length) throw Error();
  for (const { order, units, cents } of orders) {
    if (typeof order !== "string" || !/^[A-Z][A-Z0-9-]{0,31}$/.test(order) ||
        !Number.isSafeInteger(units) || units < 1 || !Number.isSafeInteger(cents) || cents < 0 ||
        !Number.isSafeInteger(units * cents)) throw Error();
  }
  return { month, orders };
}

export function packingList(month, id) {
  try {
    if (typeof id !== "string" || !/^[0-9a-f]{64}$/.test(id)) throw Error();
    const bytes = readInput(fileFor(id));
    if (hash("sha256", bytes) !== id) throw Error();
    const snapshot = parse(bytes);
    if (month !== snapshot.month) throw Error();
    const lines = ["order,units,total_cents"];
    for (const { order, units, cents } of snapshot.orders) {
      lines.push(`${order},${units},${units * cents}`);
    }
    return { csv: lines.join("\n") + "\n", rows: lines.length - 1 };
  } catch {
    throw Error("Check the original packing input, ID and month before pickup.");
  }
}

async function prepare() {
  try {
    if ((await import("../first-export/worker.mjs")).buildExport !== packingList) {
      console.error("Select packingList in this copy of worker.mjs first. No input saved.");
      process.exitCode = 1;
      return;
    }
    if (process.stdin.isTTY || process.argv.length !== 2) throw Error();
    const chunks = [];
    let size = 0;
    for await (const chunk of process.stdin) {
      size += chunk.length;
      if (size > limit) throw Error();
      chunks.push(chunk);
    }
    const bytes = Buffer.concat(chunks);
    parse(bytes);
    const id = hash("sha256", bytes);
    mkdirSync(directory, { mode: 0o700, recursive: true });
    directoryCheck();
    const file = fileFor(id);
    try {
      writeFileSync(file, bytes, { flag: "wx", mode: 0o600 });
    } catch (error) {
      if (error.code !== "EEXIST" || !bytes.equals(readInput(file))) throw error;
    }
    console.log(id);
  } catch {
    console.error("Could not prepare the packing list. Check the JSON, 64 KiB limit and private input directory.");
    process.exitCode = 1;
  }
}

// Finish loading this module before worker.mjs imports the calculation.
if (import.meta.main) prepare();
