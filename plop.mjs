import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Never copy an operator's queue, CSVs or credentials from a used checkout.
const files = [
  "LICENSE", "README.md", "package.json", "turbo.json",
  "app.mjs", "app.test.mjs", "worker.mjs", "worker.test.mjs", "demo.mjs", "demo.test.mjs",
  "save-csv.mjs", "save-csv.test.mjs",
  "check-result.mjs", "check-result-sdk.mjs", "verify-job.mjs",
  "jobs/csv-export.json", "jobs/csv-export.ts",
];

function createWorker(root) {
  if (existsSync(join(root, "first-export.sqlite"))) throw Error("Check the queue in the project root first.");
  const source = join(import.meta.dirname, "first-export");
  const contents = files.map(file => [file, readFileSync(join(source, file))]);
  // npm renames .gitignore on unpacking a source archive.
  const ignore = existsSync(join(source, ".gitignore")) ? ".gitignore" : ".npmignore";
  contents.push([".gitignore", readFileSync(join(source, ignore))]);

  const dest = join(root, "first-export");
  try {
    mkdirSync(dest, { mode: 0o700 });
  } catch (error) {
    if (error.code === "EEXIST") throw Error("first-export already exists. Keep its queue and choose a fresh project.");
    throw error;
  }
  mkdirSync(join(dest, "jobs"));
  for (const [file, bytes] of contents) writeFileSync(join(dest, file), bytes, { flag: "wx" });
  return "Created first-export/. Review the worker, then run node first-export/demo.mjs --request-only";
}

export default function registerWorker(plop) {
  const name = "first-csv-worker";
  if (plop.getGeneratorList().some(item => item.name === name)) throw Error(name + " is already registered.");
  plop.setGenerator(name, {
    description: "Save a CSV request and finish it after a restart with Node and SQLite",
    prompts: [{ type: "confirm", name: "create", message: "Create first-export/ in this project?", default: false }],
    actions: [({ create }) => create === true ? createWorker(plop.getDestBasePath()) : "Skipped first-export/."],
  });
}
