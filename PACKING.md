# Two packing lists for the same month

A worker that reads `current.json` can give both requests the second order. Save each input before pickup. Here the request ID is the SHA-256 of the exact JSON, including its month.

Use a fresh, private **full template** or clone on macOS or Linux with Node 24.24+ on 24.x. The v1.0.0 ZIP has the November demo. Keep earlier projects and queues intact. Use synthetic data and review [the calculation](packing/packing-list.mjs) and [worker](first-export/worker.mjs) first.

## Choose the calculation

From the template root, try both requests in a temporary folder.

```sh
node --test packing/packing-list.test.mjs
```

In this new copy of [worker.mjs](first-export/worker.mjs), replace the `export function buildExport(...)` definition, including its body, with these two lines.

```js
import { packingList as buildExport } from "../packing/packing-list.mjs";
export { buildExport };
```

In `finishExport` in the same file, replace the line that calls `buildExport(saved.month)`. Pass the saved request ID so each worker reads the right input.

```js
  const { csv, rows } = buildExport(saved.month, saved.id);
```

This copy now handles packing lists. Keep the demo commands, sample tests and optional SDK job in an unedited copy.

## Hand the second order to another process

In Bash or Zsh, prepare each input and request its own CSV. Keep the printed directory, IDs and month. The same input bytes return the same ID. Use a fresh trial for a new calculation. The example accepts uppercase order codes, positive whole units and nonnegative whole cents per unit. Limit each JSON file to 64 KiB.

```sh
pwd -P &&
a=$(printf '%s' '{"month":"2027-02","orders":[{"order":"A","units":1,"cents":150}]}' | node packing/packing-list.mjs) &&
node first-export/app.mjs request "$a" 2027-02 &&
b=$(printf '%s' '{"month":"2027-02","orders":[{"order":"B","units":2,"cents":150}]}' | node packing/packing-list.mjs) &&
node first-export/app.mjs request "$b" 2027-02
```

In another terminal, return to that directory. Set `b` to the second ID. Check your path and receipt first.

```sh
pwd -P &&
node first-export/app.mjs status "$b" 2027-02
```

Stop on a mismatch or error. If B is pending and no other worker is running, finish just B.

```sh
node first-export/app.mjs work-checked "$b" 2027-02 &&
node first-export/app.mjs save "$b" 2027-02 b.csv
```

Expect `B,2,300` below `order,units,total_cents` in `first-export/b.csv`. In the first terminal, check `node first-export/app.mjs status "$a" 2027-02`. A should still be pending. Repeat the checked pickup and save with `"$a"` and `a.csv` for `A,1,150`.

Keep the ignored `packing/.packing-inputs/` directory private with SQLite and the CSVs. Preserve the exact input and calculation through pickup. A different file fails the digest check. After a lost reply, check the original ID and month. For a lost save reply, use `node first-export/app.mjs save --check "$b" 2027-02 b.csv`. The [optional project skill](README.md#check-a-csv-with-codex-or-copilot) can check both receipts with the original ID, month and filename. A digest identifies bytes. Your app must still check access.
