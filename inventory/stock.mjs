// A pure job for first-worker 0.2.1. Only the explicit CLI commands do I/O.
import { execFileSync } from "node:child_process";
import { hash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

const skuPattern = /^[A-Z][A-Z0-9_-]{0,31}$/;
const maxRows = 2_000;
const count = n => Number.isInteger(n) && n >= 0 && n <= 1_000_000;
class Problem extends Error {}

function validate(stock) {
  if (!Array.isArray(stock) || !stock.length || stock.length > maxRows) {
    throw new Problem("Supply 1 to 2,000 stock rows.");
  }
  const seen = new Set();
  for (const [i, row] of stock.entries()) {
    if (typeof row?.sku !== "string" || !skuPattern.test(row.sku) || seen.has(row.sku) ||
        !count(row.onHand) || !count(row.target) || !count(row.packSize) || !row.packSize ||
        Object.keys(row).length !== 4) {
      throw new Problem(`Check row ${i + 1}. Expected a unique SKU, onHand, target and a positive packSize.`);
    }
    seen.add(row.sku);
  }
}

export function restock(stock) {
  validate(stock);
  return stock.filter(row => row.target > row.onHand).map(({ sku, onHand, target, packSize }) => {
    const packs = Math.ceil((target - onHand) / packSize);
    return { sku, packSize, packs };
  });
}

// Keep the exact input bytes for replays. Use the generated runner's JSON
// checker before accepting a request, including duplicate field checks.
async function input() {
  const { parseJobInput } = await import("./first-job/check-job-input.mjs");
  const buffer = Buffer.alloc(262144);
  let size = 0;
  if (process.stdin.isTTY) throw new Problem("Pipe in a JSON array of stock rows.");
  for await (const chunk of process.stdin) {
    if (size + chunk.length > buffer.length) throw new Problem("Keep the input within 256 KiB.");
    size += chunk.copy(buffer, size);
  }
  const bytes = buffer.subarray(0, size);
  let rows;
  try {
    rows = parseJobInput(bytes);
  } catch {
    throw new Problem("Check the original JSON for duplicate fields, rounded numbers or invalid UTF-8.");
  }
  validate(rows);
  return bytes;
}

export function orderCsv(order) {
  if (!Array.isArray(order) || order.length > maxRows) throw new Problem("Unexpected order.");
  const lines = ["sku,pack_size,packs,units"];
  const seen = new Set();
  for (const row of order) {
    // Only these labels and positive whole numbers go into the spreadsheet.
    if (typeof row?.sku !== "string" || !skuPattern.test(row.sku) || seen.has(row.sku) ||
        Object.keys(row).length !== 3 || !count(row.packSize) || !row.packSize || !count(row.packs) || !row.packs) {
      throw new Problem("Unexpected order row.");
    }
    seen.add(row.sku);
    lines.push([row.sku, row.packSize, row.packs, row.packs * row.packSize].join(","));
  }
  return lines.join("\r\n") + "\r\n";
}

async function main(args) {
  const [action, id, file] = args;
  const request = action === "request" && args.length === 2;
  if (!request && !(action === "save" && args.length === 3 && /^[A-Za-z0-9_-]{1,64}\.csv$/.test(file))) {
    throw new Problem("Use node stock.mjs request ID < sample.json or node stock.mjs save ID new.csv.");
  }
  if (process.cwd() !== import.meta.dirname) throw new Problem("Run from the inventory directory.");
  const { describeJob } = await import("./first-job/worker.mjs");
  const binding = JSON.parse(readFileSync("first-job/job.json", "utf8"));
  if (!isDeepStrictEqual(binding, describeJob(process.cwd(), "./stock.mjs#restock"))) {
    throw new Problem("Check the job binding. Restore the reviewed stock.mjs before continuing.");
  }
  const reply = execFileSync(process.execPath, ["first-job/worker.mjs", request ? "request" : "result", id], {
    input: request ? await input() : undefined, timeout: 15_000, env: {}, stdio: "pipe",
  });
  if (request) return JSON.parse(reply);
  const order = JSON.parse(reply);
  const csv = orderCsv(order);
  writeFileSync(file, csv, { flag: "wx", mode: 0o600 });
  return { id, file, rows: order.length, bytes: Buffer.byteLength(csv), sha256: hash("sha256", csv) };
}

if (import.meta.main) {
  try {
    console.log(JSON.stringify(await main(process.argv.slice(2))));
  } catch (error) {
    if (error instanceof Problem) console.error(error.message);
    else if (error.code === "EEXIST") console.error("Choose a new CSV name. The existing file was left alone.");
    else if (process.argv[2] === "save") console.error("Check the saved status and use a new filename for each copy.");
    else console.error("Check first-job and the saved status. Changed input needs a new ID.");
    process.exitCode = 1;
  }
}
