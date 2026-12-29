# Run your first CSV worker with Node and SQLite

An export request should survive the process that received it. Here the request and the finished CSV live in the same SQLite row. You can stop between commands, switch terminals and keep going from the same directory.

Use Node 24.24+ on the 24.x line in a private local directory. The worker uses synthetic data. The SQLite worker runs locally with no external packages, credentials or network access.

## Request a report and close the terminal

Run `worker.mjs` from the directory containing it. In a copy of the template, this is `first-export/`. Running it from the repository root can create a second SQLite file.

```sh
node --test worker.test.mjs
node worker.mjs request november 2026-11
node worker.mjs status november
```

The request creates `first-export.sqlite` and reports `pending`. Use a stable ID for a particular request. Changing the month for a saved ID fails.

**Didn't get a reply?** Return to the original directory. Read `node worker.mjs status november` with the saved ID. Check the ID and month before continuing. If the file or request is missing, stop. Keep any journal, WAL and shared memory files with the original queue. Don't submit another request to check whether the first one saved.

## Finish the work in another process

Back in the original directory, run `node worker.mjs status november`. Look for ID `november` and month `2026-11`. Stop if the read fails or either value differs. If the export already succeeded, skip to saving the CSV.

For a pending request with no active worker, finish November and read the result. If you opened last year’s queue by mistake, `work-checked` refuses to build a CSV for the wrong month.

```sh
node worker.mjs work-checked november 2026-11 &&
  node worker.mjs status november
```

Expect `succeeded` with 100,000 rows and 2,377,880 bytes. The SHA-256 for November 2026 is `0521686ea4ff8ff6890666933705c377ba11b5cbc4a9bc39f91a015d6b43b10e`.

To save a copy on macOS or Linux, choose a new filename in this directory.

```sh
node save-csv.mjs november 2026-11 november.csv
```

The command checks the ID, month, byte count and SHA-256 before writing. It uses a hard link to put the complete CSV in place. A pending request leaves no empty file. An existing file stays untouched, even if empty. If you lose the reply, run `node save-csv.mjs --check november 2026-11 november.csv` before another save. It only reads and returns `verified` when the file matches the saved export. From the app root, use `node first-export/app.mjs save --check november 2026-11 november.csv`. Keep the CSV and any leftover `.save-csv-*.tmp` files private.

To send the finished CSV to another program, use
`node save-csv.mjs --stdout november 2026-11` in this directory. Check both
exit codes before trusting the result. From the app root, [try a byte
count](../README.md#send-a-verified-csv-to-a-pipe) or [check an existing
file in Warp](../README.md#verify-a-saved-csv-in-warp).

## Check the backlog before picking a request

From the same directory, run

```sh
node worker.mjs summary
```

After the steps above, it prints `{"pending":0,"completed":1}`. `pending` counts saved requests with no saved result. The counts come from one read-only snapshot, so they can change before your next command. The summary omits IDs, months and CSV data.

When `pending` is above zero, choose a request before starting the worker.

- `node worker.mjs work-checked ID YYYY-MM` finishes the named request only if the saved month matches. `work ID` checks the ID alone.
- `node worker.mjs work-next` finishes the oldest pending request, which may not be the one you expect.

The counts don't tell you whether a worker is running, stuck or healthy. A request stays `pending` until its result is saved, even while a worker is building it. Use `node worker.mjs status ID` to check one request.

`summary` never creates a queue. It fails without printing counts if this directory has no `first-export.sqlite` or if any record is only partly completed. For a missing file, check your directory. For a partial record, inspect the database before running more work.

## Find a request after the app stops

Suppose the app saved the request and stopped before it could tell the worker which ID to use. The worker can find the oldest pending row in the same SQLite file.

```sh
node worker.mjs request december 2026-12
node worker.mjs request january 2027-01
node worker.mjs work-next
node worker.mjs work-next
node worker.mjs work-next
```

With the earlier export finished, the first two calls return `december` and `january`, in that order. The last returns `{"status":"idle"}`. Each call exits after at most one export. A later request waits for the next call.

**Lost a pickup reply?** Check `node worker.mjs status december` and `node worker.mjs status january` before doing any more work. Calling `work-next` again can start a different export. To finish only a matching pending request, use `node worker.mjs work` with its ID.

Two workers can select the same pending row. The first to save wins. If a worker stops before the save, a later call still finds that row. If it stops after the save, use `node worker.mjs status december` to recover the result.

## Change the calculation

Start with `buildExport` in [worker.mjs](worker.mjs). Push one entry per data record after the header. SQLite and the saved-run reader use the count of records you emit, even when you filter rows. Keep the calculation deterministic. Two workers can compute the same result at the same time. The conditional update lets only one save it. A charge or an email would need its own duplicate protection.

Run the original tests before editing. If you plan to compare the TypeScript version, [set up the SDK and run its tests](#try-the-same-export-as-a-typescript-job) first too. Those tests pin the original sample. Check your new expected results independently before updating them.

For a two-row export, set `rowCount` to `2` in `worker.mjs` and use a fresh ID. A completed ID still returns its saved result after a code change.

```sh
node worker.mjs request small 2027-02
node worker.mjs work small
node worker.mjs csv small
```

Expect two records and 67 bytes. The last line is `alice,2027-02,1,17`. For the TypeScript version, set `ROWS` to `2` in [the job](jobs/csv-export.ts) and run `node --test check-result-sdk.mjs` to compare both implementations offline.

This is a single-user exercise. You start each worker yourself. The database stores the full CSV on disk and the worker builds it in memory. Keep the database, any sidecar files and the export private. Remove your test data when you're finished.

For a web app, authenticate the caller, save ownership with the request and verify access before any read. See the [private Next.js export](https://github.com/primitivesystemsdev/nextjs-background-jobs) for that step. If you already run a worker that meets the deadline, use it.

## Add the worker to a Turborepo

Run these commands from the root of a trusted npm monorepo with Turbo installed locally, an existing `apps/` directory and `apps/*` in its workspaces. Use Node 24.24+ on 24.x, npm 11, `turbo` and `@turbo/gen` 2.11.17. Without a local copy of `@turbo/gen`, Turbo can download the matching version through npm.

The [workspace generator](https://turborepo.dev/docs/reference/generate#workspace) downloads the GitHub archive and copies `first-export/` into `apps/csv-worker`. Review the [scripts](package.json), [tasks](turbo.json) and [demo](demo.mjs) before running them. Replace `main` in the URL with a reviewed full commit SHA to pin the source.

In Bash or Zsh, keep both checks for an existing package or directory. When asked to add workspace dependencies, choose **No**.

```sh
./node_modules/.bin/turbo ls --output=json |
node -e '
  const { packages } = JSON.parse(require("node:fs").readFileSync(0, "utf8"))
  if (require("./package.json").name === "csv-worker" ||
      packages.items.some(p => p.name === "csv-worker")) {
    console.error("The csv-worker package name is taken.")
    process.exit(1)
  }
' &&
mkdir -m 700 apps/csv-worker &&
./node_modules/.bin/turbo gen workspace \
  --type app --name csv-worker --destination apps/csv-worker \
  --copy https://github.com/primitivesystemsdev/node-background-worker/tree/main/first-export
```

Check that Turbo created `apps/csv-worker`. If setup stopped, inspect the directory before retrying. The worker needs no dependencies. The optional TypeScript job has its own setup below.

If you track a root `package-lock.json`, refresh it before `npm ci`. The generator leaves it unchanged, so npm can report a missing workspace. Review the new workspace and link entries.

```sh
npm install --package-lock-only --ignore-scripts --no-audit --no-fund
```

Save the November request and close the terminal after `pending`.

```sh
./node_modules/.bin/turbo run csv:request --filter=./apps/csv-worker
```

In a new terminal on the same machine, run these tasks in order from the monorepo root.

```sh
./node_modules/.bin/turbo run csv:status --filter=./apps/csv-worker
./node_modules/.bin/turbo run csv:finish --filter=./apps/csv-worker
./node_modules/.bin/turbo run csv:status --filter=./apps/csv-worker
```

The last status should show `succeeded`, 100,000 rows and 2,377,880 bytes. Run `csv:finish` again to check the same receipt. It only handles `demo-november` and fails if the request is missing. All three tasks bypass the cache because the SQLite file changes outside Turbo’s inputs. A cached status can still say `pending` after the export is ready.

## Try the same export as a TypeScript job

If a calculation needs to outlive the machine that received the request, [compare worker options](https://github.com/primitivesystemsdev/examples/blob/main/docs/compare.md). This short calculation also works well locally.

The [optional job](jobs/csv-export.ts) runs the same calculation and streams the CSV to an artifact. SQLite stays in the app. The job receives only the month, uses a fixed synthetic account and returns the artifact ID. The hosted runtime has no internet access.

Use a **fresh generated starter** with its own private `package.json`. Review the code, then run the following inside `first-export`. The install downloads the public SDK. The comparison runs offline.

```sh
npm install --workspaces=false --ignore-scripts --save-exact @primitivesystemsdev/sdk@0.2.0 &&
node --test verify-job.mjs check-result-sdk.mjs
```

For pnpm 11, replace the install command with `pnpm add --ignore-workspace --ignore-scripts --save-exact @primitivesystemsdev/sdk@0.2.0`. The workspace flag scopes this install to the starter. Keep the starter outside parent workspace patterns for lasting isolation. Even listing scripts with `pnpm run` can update a workspace lockfile.

The [test](verify-job.mjs) runs the job in memory, compares the CSV against the same byte count and digest as the SQLite worker, and stops one stream midway. The [download test](check-result-sdk.mjs) gives the SDK two files in a simulated response. Only the file selected by the job should be downloaded. Both tests stay offline.

Before deploying anything, follow the [separate CLI and application setup](https://github.com/primitivesystemsdev/examples/blob/main/docs/validate-typescript.md). Validate `jobs/csv-export.ts` with its [manifest](jobs/csv-export.json) from this directory. Check the project, version, data and budget first. Hosted runs use credit.

For a real request, persist the owner, stable key and returned run ID in your app. An artifact ID is useful only after the run succeeds. Two hosted attempts can create different files. [Check the selected file before sharing it](https://github.com/primitivesystemsdev/examples/blob/main/docs/csv-completeness.md).

## Verify a saved run against the local CSV

If you have already run this exact job in a development project, the [reader](check-result.mjs) can compare the downloaded bytes with the expected CSV. It never starts a job. The 200-row public trial uses a different job and format.

After installing the SDK, run `node check-result.mjs --help` locally. Take the workspace, project, reviewed version, original month and saved run ID from the request you authorized. Set `EXPECTED_WORKSPACE_ID`, `EXPECTED_PROJECT_ID`, `EXPECTED_VERSION_ID` and `SAVED_RUN_ID`. Supply a key with only the `read` scope as `JOBS_API_KEY` through your server's secret manager. Keep credentials out of the command and the repository.

The following command reads from `https://primitivesystems.dev`. Only run it with permission to access the project and download that run's result. Substitute the original month.

```sh
node check-result.mjs --read-saved-run 2026-11
```

On success it prints the row count, byte count and SHA-256 and exits with 0. The CSV stays in memory. Exit 3 means the run is still pending. Check the same ID later. Exit 2 means the arguments were invalid. Exit 1 means verification failed. Check the project and saved run before taking further action.

This checks the synthetic example. Your app still needs to verify ownership and compare the result to its own source data.
