import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { hash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

test("the POST survives preview shutdown and only the terminal finishes it", async t => {
  const root = mkdtempSync(join(tmpdir(), "csv-preview-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, "first-export/preview");
  mkdirSync(dir, { recursive: true });
  for (const file of ["server.mjs", "index.html", "../worker.mjs"]) {
    cpSync(new URL(file, import.meta.url), join(dir, file));
  }
  const db = join(dir, "first-export.sqlite");
  const command = ["first-export/preview/server.mjs"];
  const options = { cwd: root, env: {}, timeout: 20_000 };
  const finish = () => spawnSync(process.execPath, [...command, "--finish"], options);
  const check = () => spawnSync(process.execPath, [...command, "--status"], { ...options, encoding: "utf8" });
  async function preview(run) {
    const child = spawn(process.execPath, [...command, "--port", "0"], options);
    const closed = once(child, "close");
    try {
      const line = await Promise.race([once(child.stdout, "data"), closed]);
      const url = String(line[0]).trim();
      assert.match(url, /^http:\/\/localhost:\d+\/$/);
      const base = url.replace("localhost", "127.0.0.1");
      const headers = { "X-CSV-Preview": "1" };
      await run(base, (method = "GET") => fetch(base + "export", { method, headers }),
        () => fetch(base + "export.csv", { headers }));
    } finally {
      child.kill();
      await closed;
    }
  }

  assert.equal(check().status, 1);
  await preview(async (url, request, download) => {
    assert.equal((await fetch(url + "export.csv")).status, 404);
    assert.equal((await download()).status, 503);
    assert.match(await (await fetch(url)).text(), /npm run preview:finish/);
    assert.equal((await fetch(url + "export", { method: "POST" })).status, 404);
    assert.equal((await request()).status, 503);
    assert.ok(!existsSync(db));
    const response = await request("POST");
    assert.equal(response.status, 202);
    assert.equal(response.headers.get("location"), "/export");
    await response.body.cancel(); // Keep no receipt from the POST.
  });
  // Check from the app root after the preview has closed, before approving pickup.
  const original = { id: "preview-november", month: "2026-11" };
  const pending = check();
  assert.equal(pending.status, 0);
  assert.deepEqual(JSON.parse(pending.stdout), { ...original, status: "pending" });
  await preview(async (_, request, download) => {
    assert.equal((await download()).status, 503);
    assert.deepEqual(await (await request()).json(), { status: "pending" });
  });
  assert.equal(finish().status, 0);
  const finished = check();
  assert.equal(finished.status, 0);
  const saved = { status: "succeeded", rows: 100_000, bytes: 2_377_880 };
  const sha256 = "0521686ea4ff8ff6890666933705c377ba11b5cbc4a9bc39f91a015d6b43b10e";
  assert.deepEqual(JSON.parse(finished.stdout), { ...original, ...saved, sha256 });
  await preview(async (_, request, download) => {
    assert.deepEqual(await (await request()).json(), saved);
    assert.deepEqual(await (await request("POST")).json(), saved);
    const file = await download();
    assert.equal(file.status, 200);
    assert.match(file.headers.get("content-disposition"), /november-2026[.]csv/);
    assert.match(file.headers.get("content-type"), /^text\/csv/);
    const csv = Buffer.from(await file.arrayBuffer());
    assert.equal(csv.length, saved.bytes);
    assert.equal(hash("sha256", csv), sha256);
  });
  assert.ok(!existsSync(join(root, "first-export/first-export.sqlite")));
  const queue = new DatabaseSync(db);
  try {
    assert.equal(queue.prepare("SELECT count(*) AS n FROM exports").get().n, 1);
    queue.exec("UPDATE exports SET csv = 'x' || substr(csv, 2)");
    const changed = check();
    assert.equal(changed.status, 1);
    assert.equal(changed.stdout, "");
    await preview(async (_, __, download) => {
      const file = await download();
      assert.equal(file.status, 503);
      assert.deepEqual(await file.json(), { status: "unknown" });
    });
    queue.exec("UPDATE exports SET month = '2026-12', csv = 'a' || substr(csv, 2)");
  } finally {
    queue.close();
  }
  await preview(async (_, request, download) => {
    assert.equal((await download()).status, 503);
    const reply = await request();
    assert.equal(reply.status, 503);
    assert.deepEqual(await reply.json(), { status: "unknown" });
  });
  assert.equal(check().status, 1);
  assert.notEqual(finish().status, 0);
});
