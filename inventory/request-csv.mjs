// Only the optional CSV command imports the parser. stock.mjs still owns
// stock validation, job binding and the one request made after parsing.
import { isUtf8 } from "node:buffer";
import { spawnSync } from "node:child_process";

const fields = ["sku", "onHand", "target", "packSize"];
const limit = 256 * 1024;
class Problem extends Error {}

async function stockJson() {
  const { parse } = await import("csv-parse/sync").catch(() => {
    throw new Problem("Install csv-parse@7.0.3 in inventory as described in the README.");
  });
  const buffer = Buffer.alloc(limit);
  let size = 0;
  for await (const chunk of process.stdin) {
    if (size + chunk.length > limit) throw new Problem("Keep the CSV within 256 KiB.");
    size += chunk.copy(buffer, size);
  }
  const bytes = buffer.subarray(0, size);
  if (!isUtf8(bytes)) throw new Problem("Save the CSV as UTF-8.");

  let row = 0;
  const rows = parse(bytes, {
    bom: true,
    record_delimiter: ["\r\n", "\n"],
    max_record_size: 256,
    columns(names) {
      if (new Set(names).size !== names.length) throw new Problem("Duplicate CSV header.");
      if (names.length !== fields.length || !fields.every(name => names.includes(name))) {
        throw new Problem("Use sku,onHand,target,packSize as the four CSV headers.");
      }
      return names;
    },
    on_record(record) {
      if (++row > 2_000) throw new Problem("Supply at most 2,000 stock rows.");
      function count(name) {
        // Never turn a blank, exponent or rounded decimal into a stock count.
        if (!/^[0-9]{1,7}$/.test(record[name])) {
          throw new Problem(`Check ${name} in data row ${row}. Use one to seven digits.`);
        }
        return Number(record[name]);
      }
      // Fixed field order gives the same request bytes even if columns move.
      return { sku: record.sku, onHand: count("onHand"), target: count("target"), packSize: count("packSize") };
    },
  });
  if (!rows.length) throw new Problem("Include a header and at least one stock row.");
  const json = JSON.stringify(rows);
  if (Buffer.byteLength(json) > limit) throw new Problem("Keep the converted JSON within 256 KiB.");
  return json;
}

if (import.meta.main) {
  try {
    const [, , id, ...extra] = process.argv;
    if (process.cwd() !== import.meta.dirname || !id || extra.length || process.stdin.isTTY) {
      throw new Problem("From inventory, run node request-csv.mjs ID < stock.csv.");
    }
    const input = await stockJson();
    const child = spawnSync(process.execPath, ["stock.mjs", "request", id], {
      input, env: {}, stdio: ["pipe", "inherit", "inherit"], timeout: 20_000,
    });
    if (child.error || child.signal) throw new Problem("Check the saved request status before retrying.");
    process.exitCode = child.status;
  } catch (error) {
    // A raw parser error can contain the entire input record.
    console.error(error instanceof Problem ? error.message : "Check the CSV quoting and field count.");
    process.exitCode = 1;
  }
}
