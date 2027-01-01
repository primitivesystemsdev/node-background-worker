# Your first Node.js background worker

Ask for a CSV, close the terminal and finish the export from a new process. The worker can find the request even if the app stopped before telling it about the job.

The CSV example runs locally with Node.js and SQLite. You don't need a queue service, an API key or an npm install.

Prefer an HTTP route? [Try the local preview](#save-a-request-from-a-page) in a browser.

## Start here

**Already requested a CSV?** [Check it in the original checkout, volume or codespace](#what-happens-if-a-reply-goes-missing). A fresh copy won't have your queue. [Check with Codex or Copilot](#check-a-csv-with-codex-or-copilot).

**Restoring a backup?** If you find `first-export.sqlite-journal`, `first-export.sqlite-wal` or `first-export.sqlite-shm` without `first-export.sqlite`, stop. Keep the files together and locate the original queue or a consistent backup. An empty directory can still start a new queue.

**Have a fresh copy and Node 24.24+ on 24.x?** [Recover a CSV after closing the terminal](#recover-an-export-after-a-lost-reply) or [finish two orders for the same month with different inputs](PACKING.md).

**An export takes 90 seconds and the request times out in 10.** [Check whether one machine fits](https://primitivesystemsdev.github.io/examples/where/#report) before choosing a queue. The check runs in your browser and starts no job.

**Waiting on an export?** [Time the calculation before setup](#can-the-export-stay-in-the-request). [Test your own TypeScript report](#use-your-function) from your app without picking up saved requests.

**Building a Shopify React Router app?** [Try the price worker ZIP](https://github.com/primitivesystemsdev/examples/releases/download/shopify-price-worker-v1/shopify-price-worker.zip) ([SHA-256](https://github.com/primitivesystemsdev/examples/releases/download/shopify-price-worker-v1/shopify-price-worker.zip.sha256)). Follow `START.md` to return HTTP 200 for a synthetic delivery before checking 1,048,576 offer combinations. No shop or npm install needed. [Reopen a saved delivery](https://github.com/primitivesystemsdev/examples/blob/shopify-price-worker-v1/examples/shopify-price-event/START.md#reopen-the-original-delivery) from the original folder.

**No Git or npm?** [Download the CSV worker ZIP](https://github.com/primitivesystemsdev/node-background-worker/releases/tag/first-worker-v1.0.0) and [check the files](devcontainer-download/README.md). It includes the five steps below as terminal commands and manual VS Code tasks. Open `FIRST-WORKER.md` in the extracted folder.

**Need the full repo?** [Download a pinned copy with Giget](INSTALL.md#download-the-starter-without-git) or clone with Git below. Use Node 24.24+ on 24.x. In Bash or Zsh, start in a private folder. Stop if `csv-worker` already exists.

```sh
mkdir -m 700 csv-worker &&
git clone --depth=1 https://github.com/primitivesystemsdev/node-background-worker.git csv-worker &&
cd csv-worker
```

Review [the test](first-export/demo.test.mjs) and run it from the checkout root. If you use nvm, `nvm use` selects the version in [.nvmrc](.nvmrc) once installed.

```sh
node --test first-export/demo.test.mjs
```

Or open the folder in VS Code. In the Agents window’s **Run** menu or **Tasks: Run Task**, choose **Worker: Try a CSV after restart**.

Expect one passing test. A new process finishes the saved export and verifies 100,000 rows. An earlier request stays pending. The test removes its temporary queue. [Keep a CSV on disk](#recover-an-export-after-a-lost-reply).

**Have VS Code and Docker?** Start Docker and [review the container](.devcontainer/devcontainer.json). If you trust this repository, [open a fresh copy in a Docker volume](https://vscode.dev/redirect?url=vscode://ms-vscode-remote.remote-containers/cloneInVolume?url=https://github.com/primitivesystemsdev/node-background-worker). VS Code can install the Dev Containers extension, clone the current default branch and pull the Node 24.24.0 image. No worker starts automatically.

Or use **Dev Containers: Clone Repository in Container Volume...** in the VS Code Command Palette with `https://github.com/primitivesystemsdev/node-background-worker`.

**Prefer a browser?** [Run one CSV export in a browser terminal](INSTALL.md#in-a-browser) with GitHub Codespaces. Check your allowance before starting.

**Want your own repository?** Choose **Use this template → Create a new repository** and clone your copy.

Using Plop? [Add a CSV worker to your generator menu](PLOP.md) and resume the saved export in a new terminal.

## Recover an export after a lost reply

In a fresh copy, open Bash or Zsh at the root containing [`first-export/app.mjs`](first-export/app.mjs). Already tried to save? [Check the original request](#what-happens-if-a-reply-goes-missing) instead.

Save one request and discard the reply. Keep the path printed by `pwd`.

```sh
pwd -P &&
node first-export/app.mjs request november 2026-11 >/dev/null
```

Close the terminal. Reopen that folder on the same disk and compare `pwd -P` with the saved path. Even if the request reported an error, check it first. This only reads.

```sh
node first-export/app.mjs status november 2026-11
```

Expect `{"id":"november","month":"2026-11","status":"pending"}`. Stop on an error or a different ID or month. If it already succeeded, skip to saving the CSV.

**Using an older copy?** Check `node first-export/worker.mjs --help` from the starter root. If it omits `work-checked` and you have `app.mjs`, use `node first-export/app.mjs work november` only for a matching pending request with no active worker, then skip to saving the CSV. For 0.1.1, [use the original worker](#what-happens-if-a-reply-goes-missing).

For `pending` with no active worker, finish only November. `work-checked` verifies the saved month before calculating or returning a saved result. `work-next` could pick up October first.

```sh
node first-export/app.mjs work-checked november 2026-11
```

Stop on any error. Expect `succeeded`, 100,000 rows and 2,377,880 bytes. Keep `first-export/first-export.sqlite` private.

On macOS or Linux, save the finished report as `first-export/november.csv`.

```sh
node first-export/app.mjs save november 2026-11 november.csv
```

Use a new filename. The command checks the month, size and SHA-256 before writing the file. A pending request leaves no empty CSV behind. If you lose the reply, check the file before another save.

```sh
node first-export/app.mjs save --check november 2026-11 november.csv
```

This only reads. It returns `verified` when the file matches the saved export. On an error, check the ID, month and filename. Keep any existing file. Once you confirm the original request succeeded, choose an unused name if you need another copy.

Running `work-checked` again with the same ID and month returns the saved receipt with the same SHA-256.

Have an app already? [Return the CSV from a request handler](#return-the-csv-from-a-node-app).

To [count pending and completed requests](first-export/README.md#check-the-backlog-before-picking-a-request), run `(cd first-export && node worker.mjs summary)`. The command reads the queue and leaves each request in place.

When every pending request is ready to run, [pick up the oldest one](first-export/README.md#find-a-request-after-the-app-stops) without knowing its ID.

**Prefer npm?** [Try the pinned checkout](INSTALL.md) or use the root scripts in this copy. Only for a new demo, run `npm run csv:request` once.

Already tried it? From the original root, run `npm run csv:status`. Expect `demo-november` for `2026-11`. Stop on error or mismatch. For `succeeded`, keep the receipt. Only run `npm run csv:finish` for a matching `pending` request with approval and no active worker.

For an editable TypeScript example, [try a stock forecast or invoice worker](#test-your-own-function-without-draining-the-queue) with npm 11. On Node 26.15.1+ on 26.x, [run the local CLI in a separate empty folder](https://github.com/primitivesystemsdev/examples/blob/0519b5bfbf3d85bc0c60209a27fa8f81e899cce5/docs/first-worker.md#start-without-a-function).

**In VS Code**, open the project root and choose **Tasks: Run Task**. For a fresh trial, **Worker: Run November and check replay** saves the request, finishes it and returns the same receipt on replay. **Worker: Run offline tests** exercises two workers racing to finish the same request.

**Already tried to save?** In the original workspace, choose **Worker: Check November status**. Stop on error. For `pending` with no worker running, choose **Worker: Finish November by ID**. It checks both `november` and `2026-11`. For `succeeded`, skip to the `save` or `save --check` command above.

**Using Turborepo?** [Import the worker as an npm workspace](first-export/README.md#add-the-worker-to-a-turborepo) and check the saved request with three uncached tasks.

## What happens if a reply goes missing?

**Used `@primitivesystemsdev/first-worker@0.1.1` or the [Claude Code Templates guide](https://www.aitmpl.com/component/skills/development/first-node-csv-worker)?** That version has no `app.mjs`. In the original `first-export/`, run `node worker.mjs status november` with your ID. Stop on error or if the ID or month differs. Skip setup and `work-next`.

A pending request runs the calculation in `worker.mjs` at pickup. Confirm the original code and inputs before you [finish and save by ID](https://github.com/primitivesystemsdev/examples/blob/219d7033192cf11724c66d462c5f2736e95e4fc5/docs/first-worker.md#save-a-csv-from-an-older-starter). For `SAVE_CSV`, use the helper pinned in that guide and verify its SHA-256 there. This checkout’s helper has a different digest. If the save reply went missing, use `--check` with the original filename before saving again. [Try an edited report separately](REPORT-TRIAL.md) while earlier requests wait.

**Used the [local preview](#save-a-request-from-a-page)?** Reopen that same app and choose **Check request**. The terminal example below uses a separate queue.

**Used `demo.mjs --request-only` or `npm run csv:request`?** [Check `demo-november`](INSTALL.md#check-the-demo) in the original project. The VS Code task **Worker: Save November request** uses a different ID.

**Used `november` here or in VS Code?** Check `node first-export/app.mjs status november 2026-11` in the original copy, using your ID and month. This reads without submitting. A fresh clone or **Use this template** copy has no saved queue. If the file or request is missing, or the month differs, stop and locate the original. Repeating `request` in another copy can create a second job.

If the worker says the saved export is incomplete, stop. Keep the SQLite files together and locate the original queue or a consistent backup. Check the same ID and month there before starting another worker.

For `pending`, finish the same ID. For `succeeded`, keep the receipt. Use a new ID for a different report.

[Read the worker](first-export/worker.mjs) or run the [tests](first-export/worker.test.mjs) from the project root.

```sh
node --test first-export/worker.test.mjs
```

To change the calculation, start with `buildExport`. Use a fresh ID after editing. [Try a two-row export](first-export/README.md#change-the-calculation) to see every row.

### Verify a saved CSV in Warp

In a trusted Git checkout, open the original project root in Bash or Zsh.
Review the [repository workflow](.warp/workflows/check-export.yaml) and
the [app command](first-export/app.mjs) first. In [Warp’s workflow search](https://docs.warp.dev/terminal/entry/yaml-workflows/)
choose **Check a saved CSV after a lost worker reply**.

Paste the original `pwd -P` path on one line without quotes. Then enter
the original ID, month and filename, for example `november 2026-11 november.csv`.
The workflow runs the same `save --check` command as above. Look for
`verified`. An identical path on a replacement disk can still be a different
queue. If you're unsure which copy you used, stop.

### Send a verified CSV to a pipe

To read the finished result directly from SQLite, check that
`node first-export/save-csv.mjs --help` lists `--stdout`. Run the following
in Bash or Zsh from the original checkout root.

```bash
(
  set -o pipefail
  bytes=$(node first-export/app.mjs save --stdout november 2026-11 | wc -c) &&
    printf '%s\n' "$bytes"
)
```

Expect `2377880` for the sample. The app buffers up to 4 MiB. It checks the
month, size, SHA-256 and UTF-8 before sending the bytes. Read both exit
statuses before trusting a result. Discard partial output if either command
fails. To save a file, use the save command above. Shell redirection can
empty a file before the check starts.

### Check a CSV with Codex or Copilot

The [optional project skill](skills/check-csv-export/SKILL.md) checks two things separately. Did the job finish in SQLite? Does the file in `first-export/` match the result? Review the skill first. In a full template checkout, install it offline with GitHub CLI 2.94.0.

```sh
test ! -e .agents/skills/check-csv-export &&
test ! -L .agents/skills/check-csv-export &&
gh skill install --from-local . check-csv-export --scope project --agent codex &&
gh skill list --scope project --agent github-copilot
```

Both clients share the project copy. Use `$check-csv-export` in Codex or `/check-csv-export` in Copilot CLI. For example, “I lost the reply saving `november.csv` for ID `november`, month `2026-11`. Check both receipts without running work.”

The template ignores this local copy because GitHub CLI records a path to your checkout. To uninstall, remove only the `.agents/skills/check-csv-export/` folder you added.

## Return the CSV from a Node app

Use a private, single-user app on the same machine with persistent disk.

**Starting a new app?** With Node 24.24+ on 24.x and npm 11, review the
[pinned worker](https://github.com/primitivesystemsdev/node-background-worker/tree/4fa9df6c9c005bb84d3f3e91457f02860dce2c5c/first-export).
In Bash or Zsh, use [Giget](https://github.com/unjs/giget) to copy just
the worker folder into a fresh app. This downloads the CLI and source.
[Check any earlier request](#what-happens-if-a-reply-goes-missing) in its
original folder before starting over.

```sh
mkdir -m 700 report-app &&
cd report-app &&
npx --workspaces=false --ignore-scripts --yes giget@3.3.2 'gh:primitivesystemsdev/node-background-worker/first-export#4fa9df6c9c005bb84d3f3e91457f02860dce2c5c' first-export &&
node --test first-export/demo.test.mjs
```

Stop on error. Expect one passing test with a temporary queue. Stay in
`report-app` and continue with `report.mjs` below.

For an existing project, copy `app.mjs`, `worker.mjs`, `save-csv.mjs`, `.gitignore`
and `LICENSE` from [first-export](first-export) into a new `first-export/`
directory. Start Node in the app root. If that root has a
`first-export.sqlite` file, stop and check which queue holds your requests.

Save these helpers as `report.mjs` in your app root. In your POST handler,
save the approved ID and month together and call `startExport` once. Use
a fresh ID for a different month. On each GET, check access and pass the
pair from your app's saved record to `readExport`. Calling `csvResponse(id)`
alone doesn't check which month was approved.

```js
import { requestCsv, csvResponse } from "./first-export/app.mjs";

export async function startExport({ id, month }) {
  const receipt = await requestCsv(id, month);
  return Response.json(receipt, {
    status: receipt.status === "pending" ? 202 : 200,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export function readExport({ id, month }) {
  return csvResponse(id, { month });
}
```

Try `{ id: "weekly", month: "2026-11" }`. If the POST reply is lost, call
`readExport` with that same record. Expect 202 while pending. A different
saved month returns 409 without a receipt or download. On 409 or a failed
read, stop and check the original queue and approval before retrying.

From the same app root in another terminal, start one foreground worker.

```sh
node first-export/app.mjs serve
```

Leave it running alongside the app. It waits for the first request, finishes
the oldest pending export first and prints its receipt. When idle it checks
again after 1 to 8 seconds. It processes **all pending IDs** in this queue.
To finish just `weekly` instead, run `node first-export/app.mjs work weekly`.

Restart the app and read the same ID. The response is a CSV attachment after
the byte count and SHA-256 match. A missing request or a mismatch throws.
Reading never submits or runs a job. The helper buffers the whole CSV and
limits worker output to 4 MiB.

On one host, supervise the app and worker separately with the same working
directory and persistent disk. Send SIGTERM to the worker loop to stop new
pickups. A running pickup keeps its 15-second limit. If the worker exits
with an error, check `node first-export/app.mjs status weekly` for your ID
and investigate before restarting. Saved results survive a restart.

## Can the export stay in the request?

Already requested an export? Check the original [CSV](#what-happens-if-a-reply-goes-missing)
or [inventory request](#resume-an-inventory-export) first. Each trial starts
fresh and discards its queue.

From the checkout root with Node 24.24+ on 24.x and npm 11, check the
[stock calculation](inventory/stock.mjs) and [synthetic input](inventory/sample.json).
npm downloads the CLI. Stop unless you see `"mode":"review"` and the entry digest.
This step checks the input without loading the app.

```sh
npx --workspaces=false --ignore-scripts --yes @primitivesystemsdev/first-worker@0.61.0 --try-function './inventory/stock.mjs#restock' < inventory/sample.json
```

Read the function and its imports. Only if you trust them to run with
your permissions, time one call in Bash or Zsh.

```sh
time npx --workspaces=false --ignore-scripts --yes @primitivesystemsdev/first-worker@0.61.0 --try-function './inventory/stock.mjs#restock' --run-trusted --timing --timeout-ms 120000 < inventory/sample.json
```

Stop on error. Expect `"after":"succeeded"` and three packs of five
`BOLT-8`. Compare two times for the same run.

- `calculationMs` covers one call to `restock`, including waits. It skips CSV creation.
- `real` (Bash) or `total` (Zsh) includes npm, process startup and queue checks. For example, 0.4 seconds means 400 ms.

For [your report](#use-your-function), change both commands to use
`'./src/report.ts#buildReport'` and `< sample.json` from your app.
Review again. Use a pure function and synthetic data. Keep the entry,
input and JSON result within 256 KiB each. Exclude `.first-worker-try-*`
from Git and builds.

A 10-second request with 2 seconds of other work leaves 8,000 ms for
the report. If the call is fast, check query and download times. Keep
the report inline if the whole route fits comfortably under load with
your largest input and losing work on disconnect is acceptable. The
120-second worker limit doesn't extend the HTTP deadline.

## Resume an inventory export

**Lost a reply?** Skip setup and submission. Return to the original
`inventory/` and check the saved ID as shown below. For an imported file,
use [the CSV check](#check-an-imported-request).

With the older 0.8.1 worker, use `node first-job/worker.mjs status shelf-1`
with your original ID. This only checks status. Keep that folder and stop
if you can't verify the input. The checked commands below use 0.42.1.

For a new trial, start at the root of a private checkout with no
`inventory/first-job/` directory.

```sh
cd inventory &&
npx --workspaces=false --ignore-scripts --yes @primitivesystemsdev/first-worker@0.42.1 --init --from ./stock.mjs#restock
```

Review [stock.mjs](inventory/stock.mjs), the worker and `first-job/job.json`.
Run `node stock.mjs request shelf-1 < sample.json` once. After `pending`,
you can close the terminal. From the same `inventory/`, check the request
using the original bytes.

```sh
node first-job/worker.mjs confirm shelf-1 < sample.json
```

Stop on any error or `conflict`, even with exit code 0. If `pending`
and no worker is active, run this once and confirm again.

```sh
node first-job/worker.mjs work-checked shelf-1 < sample.json
```

After `succeeded`, read the matching order and save a new file.

```sh
node first-job/worker.mjs result-checked shelf-1 < sample.json &&
node stock.mjs save shelf-1 order.csv
```

The [sample](inventory/sample.json) is 12 bolts short. Look for
`BOLT-8,5,3,15` in `order.csv` (three packs of five). The worker hashes
JSON and `save` hashes the CSV. If the save reply is lost, check the file
first. Choose a fresh filename for each copy.

Supply your own non-sensitive test counts from outside the checkout. Match the sample, with 1–2,000 rows within 256 KiB. Use unique SKUs matching `[A-Z][A-Z0-9_-]{0,31}` and whole counts from 0 to 1,000,000. Pack sizes must be positive. SQLite keeps the input. For the JSON command, use a new ID if any input bytes change. Run `npm test` at the root to check the worker and inventory calculation offline.

### Start from a stock CSV

The JSON command above needs no CSV dependency. For a file from a spreadsheet,
use the [optional importer](inventory/request-csv.mjs) in a private checkout.
After generating and reviewing `inventory/first-job/` above, run these commands
from `inventory/`. The install downloads [csv-parse](https://csv.js.org/parse/)
into `inventory/node_modules/`. The [tests](inventory/request-csv.check.mjs)
use temporary queues.

```sh
npm install --prefix . --workspaces=false --ignore-scripts --no-save --package-lock=false csv-parse@7.0.3
node --test request-csv.check.mjs
```

Save this synthetic example as `stock.csv` outside the checkout. Replace
the input path below with its location. The importer checks the entire file
before requesting any work. Run it once for a new request only.

```csv
sku,onHand,target,packSize
BOLT-8,3,15,5
NUT-8,15,15,5
```

```sh
node request-csv.mjs shelf-csv < /path/to/stock.csv
```

#### Check an imported request

Return to the original `inventory/` even if you lost the reply. For the
two rows above, the importer saves this compact JSON. Using the formatted
`sample.json` directly gives `conflict`.

```sh
stock_rows=$(node -p 'JSON.stringify(require("./sample.json"))') &&
printf '%s' "$stock_rows" | node first-job/worker.mjs confirm shelf-csv
```

Stop on error or `conflict`. If `pending` and no worker is active, run
this once and confirm again.

```sh
printf '%s' "$stock_rows" | node first-job/worker.mjs work-checked shelf-csv
```

After `succeeded`, run `node stock.mjs save shelf-csv from-stock.csv`.
Expect one order line, `BOLT-8,5,3,15`, and a 42-byte file including the
header and CRLF endings. Other CSVs need their own exact converted JSON
to confirm. If you lack those bytes, use `node first-job/worker.mjs status ID`
with the original ID and stop. Column order, quoting and leading zeros can
change without changing that JSON. Use a new ID for changed counts, SKUs
or row order.

Use 1–2,000 rows and the four exact headers in any order. Both the file
and the converted JSON must fit in 256 KiB. Use UTF-8 (optional BOM),
commas, LF or CRLF, and one to seven decimal digits per count within the
limits above. Blank rows, thousands separators, formulas and extra columns
are rejected.

## Test your own function without draining the queue

Start at the template root in a terminal or VS Code with Node 24.24+ on 24.x and npm 11. Use trusted code without logging or side effects. Review the entry, its dependencies and `job.json`. Check the displayed export and SHA-256 before typing `yes` to run with your permissions.

Each generated worker has its own queue, separate from `first-export/`. Working with a coding agent? [Use the Node worker skill](https://primitivesystemsdev.github.io/examples/skills/#first-node-csv-worker).

**Used the installed `primitive-local-forecast` skill?** Keep your existing `forecast-worker/`. If you tried to save a forecast, [read the original request](#resume-a-forecast-in-vs-code) before doing anything else.

**Already have a worker?** If your template has an older checker, review and copy only [check-function.mjs](check-function.mjs) into the template root. Keep your worker, input and queue in place. Skip setup and run the matching check below.

**Choose one example.** npm downloads the CLI on first use. Setup creates a folder without running the calculation. Stop if the folder already exists. Review the files there, then run the check from the template root.

**Stock forecast** · Simulate 10,000 months with 350 units in stock.

```sh
npx --workspaces=false --ignore-scripts --yes @primitivesystemsdev/first-worker@0.59.0 --init --forecast
```

Inspect `forecast.ts`, `sample.json`, `package.json` and `first-job/job.json` inside `forecast-worker/`. Choose **Worker: Test the stock forecast** in VS Code or run `node check-function.mjs --forecast`. Expect `{"trials":10000,"stockouts":623,"totalShortfall":9774}`.

**Invoices** · Total three amounts in cents.

```sh
npx --workspaces=false --ignore-scripts --yes @primitivesystemsdev/first-worker@0.59.0 --init --example
```

Inspect `report.mts`, `sample.json` and `first-job/job.json` inside `invoice-worker/`. Choose **Worker: Test the invoice example** or run `node check-function.mjs --invoice`. Expect `{"count":3,"total":250}`.

Both checks discard the test queue. To keep a result, [save a forecast in VS Code](#resume-a-forecast-in-vs-code) or [save a request in the terminal](#did-my-request-save). The [local forecast staging example](https://github.com/primitivesystemsdev/examples/blob/0519b5bfbf3d85bc0c60209a27fa8f81e899cce5/examples/first-worker-package/README.md#forecast-stock-for-a-serverless-app) requires a completed `demo-1`.

### Use your function

Start in the package that owns your report, or in the template itself. Use Node 24.24+ on 24.x and npm 11. If `first-job/` exists, skip setup. To check a request you may have saved, [confirm its original ID](#save-and-resume-in-the-terminal) instead.

Choose a pure export that plain Node can load. You supply one small synthetic input. To try the latency report, copy [src/report.ts](https://github.com/primitivesystemsdev/examples/blob/0519b5bfbf3d85bc0c60209a27fa8f81e899cce5/examples/own-function/src/report.ts) and [sample.json](https://github.com/primitivesystemsdev/examples/blob/0519b5bfbf3d85bc0c60209a27fa8f81e899cce5/examples/own-function/sample.json) into those paths. For a new `first-job/` only, adjust the path and export and run setup once. npm downloads the CLI.

```sh
npx --workspaces=false --ignore-scripts @primitivesystemsdev/first-worker@0.90.1 --init --from './src/report.ts#buildReport'
```

Skip the printed `demo-1` steps. Review `first-job/job.json`, `first-job/check-job-input.mjs`, your code and its imports. The function runs with your permissions. Use a trusted calculation without side effects.

**Need a sample for a new report?** `--init --from` creates `first-job/` only. Skip this step if you have `sample.json` or might have saved a request. In Bash or Zsh, save one synthetic input beside `first-job/`. Match your function’s fields. If `buildReport({ orders })` totals each order’s `cents`, expect 2,075 cents from this sample.

```sh
printf '%s\n' '{"orders":[{"cents":1200},{"cents":875}]}' | node first-job/check-job-input.mjs --save sample.json
```

Expect `"saved":true`. This checks JSON and creates the file once. It doesn't call your function or queue a job. Stop on error. After a request, keep the exact file, including the final newline.

**In an existing app**, leave the [checker](check-function.mjs) in the template checkout. If you cloned it as `csv-worker` beside your app, run this from the app directory. Adjust the script path if needed. `--here` uses the current folder’s `sample.json` and `first-job/`. Allow two minutes for a 90-second report.

```sh
node ../csv-worker/check-function.mjs --here --timeout-ms 120000
```

**In the template**, run `node check-function.mjs` or choose **Worker: Test your function with sample.json** in VS Code. For a slow report, add `--timeout-ms 120000` to the terminal command.

Check the displayed path, export and digest before typing `yes`. Keep temporary `.worker-check-*` folders out of Git and app builds. The latency report’s `"p95Ms":260` describes the sample requests. [Time the function separately](#can-the-export-stay-in-the-request).

Keep `worker.mjs` and `check-job-input.mjs` together as generated. The checker accepts original pairs from 0.2.0, 0.2.1, 0.6.0 through 0.61.0, 0.90.1 and 0.91.0. Keep the JSON input and output within 256 KiB each. The default is 30 seconds per step. `--timeout-ms` changes only the calculation limit (1–3,600,000 ms).

**Want the result after a restart?** The checker verifies replay and prints a `sample` receipt, then deletes its temporary queue. [Save and resume in the terminal](#save-and-resume-in-the-terminal) from the same app folder. If you already requested a job, go straight to confirmation with its original ID.

**Already using `--separate-state`?** Use the same task for `first-job/` in a writable checkout. After you confirm, the checker prepares a separate test queue in its temporary directory. It leaves `first-job/state/` alone. [Check the volume separately](https://github.com/primitivesystemsdev/examples/blob/0519b5bfbf3d85bc0c60209a27fa8f81e899cce5/examples/first-worker-package/README.md#keep-the-queue-on-a-docker-volume) before starting the app.

### Resume a forecast in VS Code

Use the original template folder with a forecast generated by 0.54.0 through 0.61.0 on macOS or Linux. Review `forecast-worker/route-demo.mjs`, `forecast.ts`, `sample.json` and `first-job/`. The demo uses a synthetic account and opens no port. Select each task yourself in **Tasks: Run Task** or the Agents window’s **Run** menu.

**Already tried to save, or unsure?** Start at step 2. The installed skill uses `route-demo-1`. The terminal exercise below uses a different ID.

1. For a new trial only, choose **Worker: Save forecast route-demo-1** once. Expect `202 pending`. Close VS Code and reopen the same folder.
2. Choose **Worker: Read forecast route-demo-1**. This only reads. For `200 succeeded`, expect 623 stockouts in 10,000 trials and stop. Continue only on `202 pending`.
3. If no worker is active and you approve running the calculation, choose **Worker: Finish forecast route-demo-1**. It checks the ID and sample bytes and has a 60-second limit. Read again for the result.

After a timeout or lost reply, wait for the old process to stop, then read again. On conflict, an unknown result or an error, stop. Keep the original files and queue together.

**Older template without these tasks?** In Bash or Zsh, use `(cd ./forecast-worker && node route-demo.mjs read)` from the template root. Follow the installed skill to finish a pending job. Leave your editor settings in place.

### Did my request save?

For a forecast saved with `route-demo.mjs`, [read it in the original folder](#resume-a-forecast-in-vs-code). Skip the `demo-1` commands below.

For your own function or a terminal request, [check the original input](#save-and-resume-in-the-terminal). If a nested worker fails, run its suggested `node first-job/worker.mjs status` command beside the original `sample.json`. Running it from the template root can read a different queue.

**Finish an invoice after closing VS Code.** With `invoice-worker/` from 0.26.0 through 0.61.0, review `report.mts`, `sample.json` and the files in `first-job/`. If `demo-1` is unused, open **Tasks: Run Task** and choose **Worker: Save invoice request demo-1** once. After `pending`, close VS Code. Reopen the same template folder and choose **Worker: Confirm invoice request demo-1**. Neither task runs the job.

If you missed the save reply, go straight to the confirm task. A second save is unnecessary. Stop on `conflict`, an error or a missing original folder. For `pending`, run the first command only if you approve the calculation and no worker is processing it. Run each command from the template root. Stop on any error.

```sh
node invoice-worker/first-job/worker.mjs work-checked demo-1 --input-file invoice-worker/sample.json
node invoice-worker/first-job/worker.mjs result-checked demo-1 --input-file invoice-worker/sample.json
```

For `succeeded`, run only `result-checked`. Expect `{"count":3,"total":250}` for the original sample. If a pickup reply is lost, confirm again before doing anything else.

**Already saved the invoice?** You can stop here. The remaining steps cover other jobs and earlier workers.

#### Save and resume in the terminal

Return to the original folder containing `sample.json` and `first-job/`. With `--here`, that's your app. Otherwise use the template root for your own function, `invoice-worker/` for invoices or `forecast-worker/` for forecasts. Keep the original code and dependencies on the same private disk. Another copy can match the same ID and input.

From 0.26.0, a trailing `--input-file sample.json` can replace `< sample.json` in the commands below. It reads the same bytes from a regular file, relative to the current directory. Keep using `< sample.json` with older workers. Leave their files and any volume you chose as they are.

**Already tried to save?** Skip to `confirm` with your original ID throughout. For a new request only, review the code and save once with an unused ID.

```sh
node first-job/worker.mjs request demo-1 < sample.json
```

Reopen the same folder in a new terminal. Even if the reply was lost, check the original ID and exact bytes, including line endings, without saving again (0.11.0+).

```sh
node first-job/worker.mjs confirm demo-1 < sample.json
```

Check the ID and read the JSON before pickup. **A conflict exits with code 0.** On conflict or error, stop and check the original folder, disk, ID and file. Don't resubmit or regenerate the worker.

From 0.20.0, both commands below recheck the bytes. For `succeeded`, skip straight to `result-checked`.

For `pending`, run once with approval and no worker active. Set the timeout again for pickup. This allows two minutes for a 90-second report on macOS or Linux with 0.21.0+. On 0.20.0 or other platforms, omit `--timeout-ms 120000`.

```sh
node first-job/worker.mjs work-checked demo-1 --timeout-ms 120000 < sample.json
```

For a 15-minute job on supported versions and platforms, use `--timeout-ms 1200000`. After a timeout or lost reply, wait for the old process to stop and confirm again. Stop on error or conflict.

After `succeeded`, read the saved result from the same folder, even after restarting the app.

```sh
node first-job/worker.mjs result-checked demo-1 < sample.json
```

On 0.11.0 through 0.19.4, use `node first-job/worker.mjs work-next --id demo-1` for `pending` and `node first-job/worker.mjs result demo-1` for `succeeded`. These commands don't recheck the input.

For earlier workers, keep using their generated instructions. From 0.2.1, `node first-job/worker.mjs pending` lists waiting IDs. It cannot confirm matching input.

## Add the worker to an existing app with shadcn

Using Nx? [Install the worker with four Nx Console targets](nx/README.md) to check a live SQLite receipt across restarts. Choose one installation path.

Start in a **separate** npm app with no `first-export` directory or `first-export.sqlite` in its root. Use Node 24.24+ on 24.x, npm 11, Git and a `tsconfig.json` or `jsconfig.json`. Review the [registry item](registry.json), [worker](first-export/worker.mjs) and [demo](first-export/demo.mjs). In Bash or Zsh, run

```sh
test ! -e first-export.sqlite &&
mkdir -m 700 first-export &&
npx --workspaces=false --ignore-scripts --yes shadcn@4.24.1 add primitivesystemsdev/node-background-worker/first-export --yes &&
node first-export/demo.mjs
```

Keep both checks. On an occupied path the CLI can write some files before asking about a conflict. Stop on a failure and inspect that directory. The [GitHub registry](https://ui.shadcn.com/docs/registry/github) uses the latest commit on the default branch. Append `#` and a reviewed full commit SHA to the item address to pin it.

The CLI downloads seven files into `first-export/` and adds no app scripts, dependencies or routes. The demo runs offline, processes only `demo-november` and checks the saved CSV against its receipt. Expect `succeeded`, 100,000 rows and 2,377,880 bytes. Keep `first-export/first-export.sqlite` private.

To try a restart on a fresh install, replace the last line with `node first-export/demo.mjs --request-only`. After `pending`, switch terminals and run `node first-export/demo.mjs --finish` from the app root. It stops if the request is missing. Run `node --test first-export/worker.check.mjs` for the offline worker tests.

For your own ID, use [app.mjs](first-export/app.mjs) from the app root. Running `worker.mjs` directly from there can create a separate `first-export.sqlite` outside the ignored folder. If you already have that file, stop and check both queues before continuing.

```sh
node first-export/app.mjs request weekly 2026-11
node first-export/app.mjs status weekly 2026-11
```

If a reply goes missing, repeat the status check from the same app root. Stop on an error. If pending, run `node first-export/app.mjs work-checked weekly 2026-11` in a second terminal. This leaves a different month untouched. After success on macOS or Linux, save a new file with `node first-export/app.mjs save weekly 2026-11 weekly.csv`.

In a local Next.js Route Handler you can import `requestCsv` and `csvStatus` from the same file. After approval, `await requestCsv("weekly", "2026-11")` saves the request. Return 202 while pending. Use `await csvStatus("weekly")` to check progress. These helpers start a short Node process on the same machine and require persistent local disk. Keep this single-user example private. [The Next.js starter](https://github.com/primitivesystemsdev/nextjs-background-jobs) shows owner checks and private downloads.

In this template checkout, check the source and registry before sharing changes.

```sh
node --test first-export/worker.test.mjs first-export/save-csv.test.mjs first-export/demo.test.mjs first-export/app.test.mjs &&
npx --ignore-scripts --yes shadcn@4.24.1 registry validate
```

## Before using this in an app

Each `work-next` runs once. [Run the worker alongside your app](#return-the-csv-from-a-node-app) for continuous pickup. Keep the same working directory on persistent local disk. The database holds the whole CSV and the worker builds it in memory. Two processes may compute the same export. Only one saves it. Sending email or charging a card would need separate duplicate protection.

This is a single-user example with synthetic data. Keep the SQLite files and CSVs private. For a web app, start with the [Express route](https://github.com/primitivesystemsdev/examples/tree/main/examples/express-export) or [Next.js example](https://github.com/primitivesystemsdev/nextjs-background-jobs) to see where ownership checks belong.

If the work needs to run on another machine, compare the [optional TypeScript job](first-export/README.md#try-the-same-export-as-a-typescript-job) against the local CSV before changing how you deploy it.

## Save a request from a page

Use Node 24.24+ on 24.x. Start a new export in a fresh private copy. Returning to an export? Reopen the same app and choose **Check request** first.

- **Terminal** — Run `npm run dev` from the root and open the printed local URL. No package install is needed.
- **Dyad** — Review [AI_RULES.md](AI_RULES.md) before import. Check the active version in **Settings → General → Node.js Runtime**. Dyad 1.26.0 offers managed Node 24.18.0, which is too old for this preview. Use **System** with a compatible Node, or use the terminal option to leave other apps’ settings alone. The editor may install dependencies and supply a port, for example `npm run dev -- --port 5173`.

Dyad copies local imports by default. For the worker step, use the **Path** shown in the app details. Each copy has its own queue.

**Preview closed or reply missing?** Run `npm run preview:status` from that same app root with Node 24.24+ on 24.x. This checks `preview-november` for `2026-11` without starting the server or running a job. For `pending`, go to step 2. For `succeeded`, the saved CSV passed verification against its receipt. Go to step 3. On error, stop and check the original app folder. `csv:status` checks a different queue.

1. For a new export, choose **Save request** once. The [HTTP route](first-export/preview/server.mjs) saves a synthetic November export and returns HTTP 202. If you lose the reply, choose **Check request** in this same project. It only reads.
2. Only for a pending request with no worker running, run `npm run preview:finish` at the same app root in a separate terminal. You can stop the preview first.
3. Reopen the preview and choose **Check request**. Expect 100,000 rows and 2,377,880 bytes. The server verifies the saved file against its receipt. The page shows the first three rows. Choose **Download CSV** to save a copy. Repeating the same request returns the original result.

The preview uses its own `first-export/preview/first-export.sqlite`. Keep the original copy on private persistent disk. No confirmed receipt? Check the project and queue before trying again. This single-user example has no authentication. Keep it on loopback and use only the sample data. Run `node --test first-export/preview/test.mjs` for a temporary loopback test.

## Source and license

This template comes from [Primitive Systems](https://primitivesystems.dev/). The worker is also available as [@primitivesystemsdev/first-worker 0.8.1](https://www.npmjs.com/package/@primitivesystemsdev/first-worker/v/0.8.1). The [MIT license](LICENSE) covers the example code, starter files and documentation in this repository. Branding, trademarks, the CLI and the hosted service are excluded.
