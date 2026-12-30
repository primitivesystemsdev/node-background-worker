import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { hash } from "node:crypto";
import { once } from "node:events";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

function reply(child) {
  assert.equal(child.status, 0, child.stderr);
  return JSON.parse(child.stdout);
}

function install(t) {
  const root = mkdtempSync(join(tmpdir(), "csv-app-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "first-export"));
  for (const name of ["worker.mjs", "save-csv.mjs", "demo.mjs", "app.mjs"]) {
    copyFileSync(new URL(name, import.meta.url), join(root, "first-export", name));
  }
  function run(...args) {
    return spawnSync(process.execPath, args, {
      cwd: root, env: {}, encoding: "utf8", timeout: 20_000, maxBuffer: 4 * 1024 * 1024,
    });
  }
  return { root, run };
}

test("app requests, the demo and a separate CLI worker share one queue", t => {
  const { root, run } = install(t);
  const app = (...args) => run("first-export/app.mjs", ...args);
  const demo = reply(run("first-export/demo.mjs", "--request-only"));
  assert.deepEqual(reply(app("status", demo.id)), demo);
  const call = expression => run("--input-type=module", "--eval",
    `import { requestCsv, csvStatus } from "./first-export/app.mjs";
     console.log(JSON.stringify(await ${expression}));`);
  const request = 'requestCsv("weekly", "2026-11")';
  assert.equal(reply(call(request)).status, "pending");
  assert.equal(reply(call('csvStatus("weekly")')).status, "pending");
  assert.equal(app("request", "weekly", "2026-12").status, 1);
  const saved = reply(app("work", "weekly"));
  assert.equal(saved.rows, 100_000);
  assert.deepEqual(reply(call(request)), saved);
  assert.deepEqual(reply(call('csvStatus("weekly")')), saved);
  const csv = app("csv", "weekly");
  assert.equal(csv.status, 0, csv.stderr);
  assert.equal(hash("sha256", csv.stdout), saved.sha256);
  assert.deepEqual(reply(app("status", demo.id)), demo);
  assert.deepEqual(readdirSync(root), ["first-export"]);
});

test("an imported helper cannot submit or read in a different app root", t => {
  const original = install(t);
  const other = install(t);
  const call = method => other.run("--input-type=module", "--eval", `
    import { pathToFileURL } from "node:url";
    const { requestCsv, csvResponse } = await import(pathToFileURL(process.argv[1]));
    if (process.argv[2] === "request") await requestCsv("weekly", "2026-11");
    else await csvResponse("weekly", { month: "2026-11" });
  `, join(original.root, "first-export", "app.mjs"), method);

  const saved = reply(original.run("first-export/app.mjs", "request", "weekly", "2026-11"));
  const request = call("request");
  assert.equal(request.status, 1);
  assert.match(request.stderr, /app root/);
  assert.ok(!readdirSync(join(other.root, "first-export")).includes("first-export.sqlite"));

  // Even matching IDs and months don't identify the original queue.
  reply(other.run("first-export/app.mjs", "request", "weekly", "2026-11"));
  const read = call("read");
  assert.equal(read.status, 1);
  assert.match(read.stderr, /app root/);
  assert.deepEqual(reply(original.run("first-export/app.mjs", "status", "weekly", "2026-11")), saved);
});

test("restart checks the saved ID and month without creating or running a replacement", t => {
  const { root, run } = install(t);
  const app = (...args) => run("first-export/app.mjs", ...args);
  const check = () => app("status", "weekly", "2026-11");
  const missing = check();
  assert.equal(missing.status, 1);
  assert.equal(missing.stdout, "");
  assert.match(missing.stderr, /original checkout/);
  assert.ok(!readdirSync(join(root, "first-export")).includes("first-export.sqlite"));

  const saved = reply(app("request", "weekly", "2026-12"));
  const unknown = app("status", "other", "2026-11");
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /original checkout/);
  const mismatch = check();
  assert.equal(mismatch.status, 1);
  assert.equal(mismatch.stdout, "");
  assert.match(mismatch.stderr, /month differs/);
  assert.deepEqual(reply(app("status", "weekly", "2026-12")), saved);
  assert.deepEqual(reply(app("status", "weekly")), saved);
  const done = reply(app("work", "weekly"));
  assert.equal(check().status, 1);
  assert.deepEqual(reply(app("status", "weekly", "2026-12")), done);
});

test("work-checked requires the original ID and month before pickup or replay", t => {
  const { root, run } = install(t);
  const app = (...args) => run("first-export/app.mjs", ...args);
  const pick = month => app("work-checked", "weekly", month);
  assert.equal(app("work-checked", "weekly").status, 2);
  assert.equal(pick("2026-13").status, 2);
  assert.equal(pick("2026-11").status, 1);
  assert.ok(!readdirSync(join(root, "first-export")).includes("first-export.sqlite"));

  const older = reply(app("request", "older", "2026-10"));
  const pending = reply(app("request", "weekly", "2026-11"));
  const mismatch = () => {
    const child = pick("2026-12");
    assert.equal(child.status, 1);
    assert.equal(child.stdout, "");
    assert.match(child.stderr, /original ID and month/);
  };
  mismatch();
  assert.deepEqual(reply(app("status", "weekly")), pending);
  const done = reply(pick("2026-11"));
  assert.equal(done.status, "succeeded");
  mismatch();
  assert.deepEqual(reply(pick("2026-11")), done);
  assert.deepEqual(reply(app("status", "older")), older);
});

test("an incomplete restore blocks a new request and stops the waiting worker", t => {
  const { root, run } = install(t);
  for (const dir of [root, join(root, "first-export")]) {
    for (const suffix of ["-journal", "-wal", "-shm"]) {
      const file = join(dir, "first-export.sqlite" + suffix);
      writeFileSync(file, "original");
      for (const args of [["request", "november", "2026-11"], ["serve"]]) {
        const child = run("first-export/app.mjs", ...args);
        assert.equal(child.status, 1);
        assert.equal(child.stdout, "");
        assert.match(child.stderr, /original queue/);
        assert.equal(readFileSync(file, "utf8"), "original");
        for (const base of [root, join(root, "first-export")]) {
          assert.equal(readdirSync(base).includes("first-export.sqlite"), false);
        }
      }
      rmSync(file);
    }
  }
});

test("an existing root database blocks pickup and new requests", t => {
  const { root, run } = install(t);
  const created = run("first-export/worker.mjs", "request", "older", "2026-10");
  assert.equal(created.status, 0, created.stderr);
  const before = readFileSync(join(root, "first-export.sqlite"));
  for (const args of [["serve"], ["work", "older"], ["work-checked", "older", "2026-10"], ["request", "new", "2026-11"]]) {
    const result = run("first-export/app.mjs", ...args);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /app root/);
    assert.equal(result.stdout, "");
  }
  assert.deepEqual(readFileSync(join(root, "first-export.sqlite")), before);
  assert.equal(readdirSync(join(root, "first-export")).some(name => name.includes(".sqlite")), false);
});

test("the November demo status refuses two queues even when both match", t => {
  const { root, run } = install(t);
  const saved = reply(run("first-export/demo.mjs", "--request-only"));
  const status = () => run("first-export/app.mjs", "status", "demo-november", "2026-11");
  assert.deepEqual(reply(status()), saved);
  const file = "first-export.sqlite";
  const before = readFileSync(join(root, "first-export", file));
  writeFileSync(join(root, file), before);
  const ambiguous = status();
  assert.equal(ambiguous.status, 1);
  assert.equal(ambiguous.stdout, "");
  assert.match(ambiguous.stderr, /app root/);
  for (const dir of [root, join(root, "first-export")]) {
    assert.deepEqual(readFileSync(join(dir, file)), before);
  }
});

test("a restarted app serves a saved CSV only after the worker finishes", t => {
  const { root, run } = install(t);
  const get = (...args) => run("--input-type=module", "--eval", `
    import { csvResponse } from "./first-export/app.mjs";
    import { hash } from "node:crypto";
    const month = process.argv[1];
    const response = month ? await csvResponse("weekly", { month }) : await csvResponse("weekly");
    console.log(JSON.stringify({
      status: response.status,
      cache: response.headers.get("cache-control"),
      type: response.headers.get("content-type"),
      disposition: response.headers.get("content-disposition"),
      body: response.status === 200 ? hash("sha256", new Uint8Array(await response.arrayBuffer()))
        : await response.json(),
    }));
  `, ...args);

  const pending = reply(run("first-export/app.mjs", "request", "weekly", "2026-11"));
  const conflict = {
    status: 409, cache: "private, no-store", type: "application/json", disposition: null,
    body: { error: "month_conflict" },
  };
  assert.deepEqual(reply(get("2026-12")), conflict);
  assert.deepEqual(reply(get()), {
    status: 202, cache: "private, no-store", type: "application/json", disposition: null, body: pending,
  });
  const saved = reply(run("first-export/app.mjs", "work", "weekly"));
  assert.equal(run("first-export/app.mjs", "request", "weekly", "2026-12").status, 1);
  assert.deepEqual(reply(get("2026-12")), conflict);
  const download = {
    status: 200, cache: "private, no-store", type: "text/csv; charset=utf-8",
    disposition: 'attachment; filename="export.csv"', body: saved.sha256,
  };
  assert.deepEqual(reply(get("2026-11")), download);
  assert.deepEqual(reply(get()), download);

  // A same-length edit to the saved CSV should stop the download.
  const db = new DatabaseSync(join(root, "first-export/first-export.sqlite"));
  try {
    db.exec("UPDATE exports SET csv = 'X' || substr(csv, 2) WHERE id = 'weekly'");
  } finally {
    db.close();
  }
  const changed = get();
  assert.equal(changed.status, 1);
  assert.match(changed.stderr, /CSV does not match/);
  assert.equal(changed.stdout, "");
});

test("save publishes a finished CSV once and --check verifies it without writing", t => {
  const { root, run } = install(t);
  const app = (...args) => run("first-export/app.mjs", ...args);
  const files = () => readdirSync(join(root, "first-export")).sort();
  const refused = (...args) => {
    const before = files();
    const result = app("save", ...args);
    assert.equal(result.status, 1, result.stderr);
    assert.equal(result.stdout, "");
    assert.notEqual(result.stderr, "");
    assert.deepEqual(files(), before);
    return result.stderr;
  };
  const other = reply(app("request", "other", "2026-12"));
  const pending = reply(app("request", "weekly", "2026-11"));
  refused("weekly", "2026-11", "november.csv");
  refused("--stdout", "weekly", "2026-11");
  assert.deepEqual(reply(app("status", "weekly")), pending);

  const done = reply(app("work", "weekly"));
  refused("weekly", "2026-12", "november.csv");
  writeFileSync(join(root, "first-export", "taken.csv"), "keep\n");
  refused("weekly", "2026-11", "taken.csv");
  assert.equal(readFileSync(join(root, "first-export", "taken.csv"), "utf8"), "keep\n");

  // Build the expected file here so the check does not rely on the worker.
  const expected = "account,month,row,total_cents\n" +
    Array.from({ length: 100_000 }, (_, i) => `alice,2026-11,${i},${(17 * i) % 997}\n`).join("");
  const before = files();
  refused("--stdout", "weekly", "2026-12");
  const pipe = app("save", "--stdout", "weekly", "2026-11");
  assert.equal(pipe.status, 0, pipe.stderr);
  assert.ok(pipe.stdout === expected, "Expected the complete CSV without a receipt");
  assert.deepEqual(files(), before);
  const saved = reply(app("save", "weekly", "2026-11", "november.csv"));
  assert.deepEqual(saved, {
    id: "weekly", month: "2026-11", status: "saved",
    rows: 100_000, bytes: 2_377_880, sha256: hash("sha256", expected), file: "november.csv",
  });

  // If that reply were lost, the original ID, month and filename are enough.
  assert.deepEqual(reply(app("save", "--check", "weekly", "2026-11", "november.csv")),
    { ...saved, status: "verified" });
  const unverified = (...args) => assert.match(refused("--check", ...args), /^File not verified\./);
  unverified("weekly", "2026-12", "november.csv");
  unverified("weekly", "2026-11", "missing.csv");

  const output = join(root, "first-export", "november.csv");
  assert.ok(readFileSync(output).equals(Buffer.from(expected)));
  assert.deepEqual(files(), [...before, "november.csv"].sort());

  const altered = Buffer.from(expected);
  altered[0] ^= 1; // Same size, different bytes.
  writeFileSync(output, altered);
  unverified("weekly", "2026-11", "november.csv");
  assert.ok(readFileSync(output).equals(altered));

  assert.deepEqual(readdirSync(root), ["first-export"]);
  assert.deepEqual(reply(app("status", "weekly")), done);
  assert.deepEqual(reply(app("status", "other")), other);
});

test("save rejects a wrong cwd, an ambiguous root and other argument shapes", t => {
  const { root, run } = install(t);
  const elsewhere = install(t);
  // Both queues hold a finished export, so only the app's checks can stop a save.
  for (const copy of [run, elsewhere.run]) {
    reply(copy("first-export/app.mjs", "request", "weekly", "2026-11"));
    reply(copy("first-export/app.mjs", "work", "weekly"));
  }
  const save = (cwd, ...args) => spawnSync(process.execPath,
    [join(root, "first-export", "app.mjs"), "save", ...args],
    { cwd, env: {}, encoding: "utf8", timeout: 20_000 });
  const csvs = () => [root, elsewhere.root].flatMap(dir =>
    readdirSync(dir, { recursive: true }).filter(name => name.endsWith(".csv")));
  const valid = ["weekly", "2026-11", "november.csv"];

  const check = ["--check", ...valid];
  const pipe = ["--stdout", ...valid.slice(0, 2)];

  for (const args of [[], ["--help"], valid.slice(0, 1), valid.slice(0, 2), [...valid, "extra"],
    check.slice(0, 3), [...check, "extra"], pipe.slice(0, 2), [...pipe, "output.csv"], [...valid, "--check"]]) {
    const result = save(root, ...args);
    assert.ok([1, 2].includes(result.status), `save ${args.join(" ")}: ${result.status}`);
    assert.equal(result.stdout, "");
  }
  for (const cwd of [join(root, "first-export"), elsewhere.root]) {
    for (const args of [valid, check, pipe]) {
      const result = save(cwd, ...args);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /app root/);
      assert.equal(result.stdout, "");
    }
  }
  assert.deepEqual(csvs(), []);

  reply(run("first-export/worker.mjs", "request", "older", "2026-10"));
  const before = readFileSync(join(root, "first-export.sqlite"));
  for (const args of [valid, check, pipe]) {
    const ambiguous = save(root, ...args);
    assert.equal(ambiguous.status, 1);
    assert.match(ambiguous.stderr, /app root/);
    assert.equal(ambiguous.stdout, "");
  }
  assert.deepEqual(csvs(), []);
  assert.deepEqual(readFileSync(join(root, "first-export.sqlite")), before);
});

test("serve reports a missing worker before the first request", t => {
  const { root, run } = install(t);
  rmSync(join(root, "first-export", "worker.mjs"));
  const result = run("first-export/app.mjs", "serve");
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /Missing first-export\/worker/);
});

test("serve waits for the first request and resumes in insertion order", { skip: process.platform === "win32" }, async t => {
  const { root, run } = install(t);
  const app = (...args) => run("first-export/app.mjs", ...args);
  const idle = { status: "idle" };

  async function session(check) {
    const service = spawn(process.execPath, ["first-export/app.mjs", "serve"], {
      cwd: root, env: {}, timeout: 30_000, killSignal: "SIGKILL",
    });
    const closed = once(service, "close");
    const lines = createInterface({ input: service.stdout })[Symbol.asyncIterator]();
    const next = async () => {
      const line = await lines.next();
      assert.ok(!line.done, "worker exited before its next receipt");
      return JSON.parse(line.value);
    };
    try {
      await check(next);
    } finally {
      service.kill("SIGTERM");
      await closed;
    }
    assert.equal(service.exitCode, 0);
  }

  assert.equal(app("serve", "extra").status, 2);
  await session(async next => {
    assert.deepEqual(await next(), idle);
    assert.ok(!readdirSync(join(root, "first-export")).includes("first-export.sqlite"));
    assert.equal(reply(app("request", "weekly", "2026-11")).status, "pending");
    const receipt = await next();
    assert.equal(receipt.status, "succeeded");
    assert.deepEqual(receipt, reply(app("status", "weekly")));
    assert.equal(hash("sha256", app("csv", "weekly").stdout), receipt.sha256);
    assert.deepEqual(await next(), idle);
  });

  for (const id of ["zulu", "alpha"]) reply(app("request", id, "2026-12"));
  await session(async next => {
    for (const id of ["zulu", "alpha"]) {
      const receipt = await next();
      assert.equal(receipt.id, id);
      assert.deepEqual(receipt, reply(app("status", id)));
    }
    assert.deepEqual(await next(), idle);
  });
});
