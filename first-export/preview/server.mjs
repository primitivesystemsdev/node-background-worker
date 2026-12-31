// One local, synthetic export. The browser cannot choose an ID, month or command.
import { execFile } from "node:child_process";
import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { promisify } from "node:util";

const [major, minor] = process.versions.node.split(".").map(Number);
if (major !== 24 || minor < 24) throw Error("Select Node 24.24+ on 24.x for this preview.");

const id = "preview-november";
const month = "2026-11";
const execute = promisify(execFile);

async function worker(command) {
  const args = ["../worker.mjs", command, id];
  if (command === "request") args.push(month);
  // This directory has its own queue, separate from first-export/first-export.sqlite.
  const { stdout } = await execute(process.execPath, args, {
    cwd: import.meta.dirname, env: {}, timeout: 15_000, killSignal: "SIGKILL",
    encoding: "buffer", maxBuffer: 4 * 1024 * 1024,
  });
  return stdout;
}

async function receipt(command) {
  const saved = JSON.parse((await worker(command)).toString("utf8"));
  if (saved.id !== id || saved.month !== month) throw Error("Unexpected receipt");
  if (saved.status === "pending") return { status: "pending" };
  if (saved.status !== "succeeded" || saved.rows !== 100_000 ||
      !Number.isSafeInteger(saved.bytes) || saved.bytes <= 0) throw Error("Unexpected result");
  return { status: "succeeded", rows: saved.rows, bytes: saved.bytes, sha256: saved.sha256 };
}

// Read the original bytes. A missing or mismatched export must never start a worker.
async function readPreviewCsv(saved) {
  if (saved.status !== "succeeded") throw Error("Export is pending");
  const csv = await worker("csv");
  if (csv.length !== saved.bytes || hash("sha256", csv) !== saved.sha256) {
    throw Error("CSV does not match its receipt");
  }
  return csv;
}

const args = process.argv.slice(2);
if (args.length === 1 && ["--finish", "--status"].includes(args[0])) {
  try {
    const saved = await receipt("status");
    if (args[0] === "--finish") {
      console.log(saved.status === "pending" ? await receipt("work") : saved);
    } else {
      if (saved.status === "succeeded") await readPreviewCsv(saved);
      console.log(JSON.stringify({ id, month, ...saved }));
    }
  } catch {
    console.error("Cannot confirm this preview. Check the original project and saved request.");
    process.exitCode = 1;
  }
} else {
  const port = args.length ? Number(args[1]) : 0;
  if (args.length && (args.length !== 2 || args[0] !== "--port" ||
    !/^\d+$/.test(args[1]) || port > 65535)) throw Error("Expected --port PORT.");
  const page = readFileSync(new URL("./index.html", import.meta.url));
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (req.method === "GET" && req.url === "/") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(page);
      return;
    }
    const download = req.method === "GET" && req.url === "/export.csv";
    const request = req.url === "/export" && ["GET", "POST"].includes(req.method);
    if ((!download && !request) || req.headers["x-csv-preview"] !== "1") {
      res.writeHead(404).end();
      return;
    }
    res.setHeader("Content-Type", "application/json");
    try {
      if (download) {
        const csv = await readPreviewCsv(await receipt("status"));
        res.writeHead(200, {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="november-2026.csv"',
          "Content-Length": csv.length,
          "X-Content-Type-Options": "nosniff",
        }).end(csv);
        return;
      }
      const save = req.method === "POST";
      const { sha256, ...result } = await receipt(save ? "request" : "status");
      if (save) res.setHeader("Location", "/export");
      res.writeHead(save && result.status === "pending" ? 202 : 200).end(JSON.stringify(result));
    } catch {
      res.writeHead(503).end(JSON.stringify({ status: "unknown" }));
    }
  });
  server.listen(port, "127.0.0.1", () => console.log("http://localhost:" + server.address().port + "/"));
}
