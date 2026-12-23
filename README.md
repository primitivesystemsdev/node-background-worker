# Your first Node.js background worker

Ask for a CSV, close the terminal and finish the export from a new process. The worker can find the request even if the app stopped before telling it about the job.

The whole example runs locally with Node.js and SQLite. You don't need a queue service, an API key or an npm install.

## Start here

Choose **Use this template → Create a new repository**, or clone the project locally. Use Node 24.20 or later on the 24.x line. There's also a [dev container](.devcontainer/devcontainer.json) for VS Code and Codespaces. Opening it starts no worker. Check your Codespaces allowance before creating a cloud workspace.

From the project root, save a request for November.

```sh
cd first-export
node worker.mjs request november 2026-11
```

You should see `pending`. Close that terminal. In a new terminal, start from the same project root.

```sh
cd first-export
node worker.mjs work-next
node worker.mjs status november
node worker.mjs work-next
```

On a fresh project the first worker saves 100,000 rows. The status includes the byte count (2,377,880) and SHA-256. The second worker prints `{"status":"idle"}`.

**Using VS Code?** Choose **Tasks: Run Task** and select **Worker: Run November and check replay**. This runs the named request twice and shows the saved result on the second run. Choose **Worker: Run offline tests** to exercise two workers racing to finish the same request.

## What happens if a reply goes missing?

Run the original `request` command again with the same ID and month. You'll get the saved result. Change the month and keep the ID, and the worker refuses the request. Use a new ID for a different report.

[Read the worker](first-export/worker.mjs) or run the [tests](first-export/worker.test.mjs) from the project root.

```sh
node --test first-export/worker.test.mjs
```

To change the calculation, start with `buildExport`. Use a fresh ID after editing. [Try a two-row export](first-export/README.md#change-the-calculation) to see every row.

## Before using this in an app

Each `work-next` runs once. Your app needs a way to start it again. Keep the same working directory on persistent local disk. The database holds the whole CSV and the worker builds it in memory. Two processes may compute the same export. Only one saves it. Sending email or charging a card would need separate duplicate protection.

This is a single-user example with synthetic data. Keep the SQLite files and CSVs private. For a web app, start with the [Express route](https://github.com/primitivesystemsdev/examples/tree/main/examples/express-export) or [Next.js example](https://github.com/primitivesystemsdev/nextjs-background-jobs) to see where ownership checks belong.

If the work needs to run on another machine, compare the [optional TypeScript job](first-export/README.md#try-the-same-export-as-a-typescript-job) against the local CSV before changing how you deploy it.

## Source and license

This template comes from [Primitive Systems](https://primitivesystems.dev/). The worker is also available as [@primitivesystemsdev/first-worker 0.1.1](https://www.npmjs.com/package/@primitivesystemsdev/first-worker/v/0.1.1). The [MIT license](LICENSE) covers the example code, starter files and documentation in this repository. Branding, trademarks, the CLI and the hosted service are excluded.
