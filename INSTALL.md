# Try the Node.js background worker from a terminal

Run a SQLite export before creating your own GitHub repository. The local worker uses JavaScript and needs no npm install. The [optional TypeScript job](first-export/jobs/csv-export.ts) streams the same CSV.

**Already asked for a CSV?** Check [`demo-november`](#check-the-demo) from this guide or [`november`](README.md#recover-an-export-after-a-lost-reply) from the README or VS Code task. Use the original folder. A new copy won’t have your queue.

**Just need the local worker?** [Get the small ZIP and checksums](https://github.com/primitivesystemsdev/node-background-worker/releases/tag/first-worker-v1.0.0) and [verify the download](devcontainer-download/README.md). Open `FIRST-WORKER.md` inside. It uses `november` and needs no Git or npm.

**Using Codespaces?** [Start in the browser terminal](#in-a-browser). Skip the local setup below. You don’t need Git or Node on your computer.

## Download the starter without Git

Use Node 24.24+ on 24.x and npm 11. In a private folder in Bash or Zsh, review [the pinned starter](https://github.com/primitivesystemsdev/node-background-worker/tree/9c810aef92dcb830d7bf9a35c1c7bcef3ca0fa24). This downloads Giget and the full project. Stop if `csv-worker` already exists or any command fails.

```sh
mkdir -m 700 csv-worker &&
npx --workspaces=false --ignore-scripts --yes giget@3.3.2 'gh:primitivesystemsdev/node-background-worker#9c810aef92dcb830d7bf9a35c1c7bcef3ca0fa24' csv-worker &&
cd csv-worker
```

Stay in `csv-worker/` and [recover November’s export](README.md#recover-an-export-after-a-lost-reply). Open the README in that folder. If you already asked for November, start at the status check.

## In a local checkout

Use Git 2.49+, Node 24.24+ on 24.x and npm 11. Review the [pinned scripts and worker](https://github.com/primitivesystemsdev/node-background-worker/tree/9c810aef92dcb830d7bf9a35c1c7bcef3ca0fa24/first-export). Start in a private directory in Bash or Zsh. Keep the `mkdir` check so an existing folder stops setup.

```sh
mkdir -m 700 csv-worker &&
git clone --depth=1 --revision=9c810aef92dcb830d7bf9a35c1c7bcef3ca0fa24 https://github.com/primitivesystemsdev/node-background-worker.git csv-worker &&
npm --prefix csv-worker/first-export --offline --ignore-scripts --silent run csv:request
```

Expect `"id":"demo-november"` and `"status":"pending"`. Close the terminal.

### Resume the pinned checkout

From the same **parent directory**, check the original request. Keep `--prefix` so npm runs inside that checkout.

```sh
npm --prefix csv-worker/first-export --offline --ignore-scripts --silent run csv:status
```

Stop on any error or mismatch. If `succeeded`, keep the receipt. If `demo-november` is `pending` for `2026-11` and no worker is running, finish it.

```sh
npm --prefix csv-worker/first-export --offline --ignore-scripts --silent run csv:finish
```

The last line prints one JSON receipt. Expect `succeeded`, 100,000 rows and 2,377,880 bytes. Repeat `csv:finish` to verify the same receipt. It finishes only the demo ID and checks the CSV against its SHA-256. Keep `csv-worker/first-export/first-export.sqlite` private.

Git checks out this revision with a detached HEAD. For your own repository, use **Use this template** on GitHub. To check the same bytes with the SDK, follow the [TypeScript comparison](first-export/README.md#try-the-same-export-as-a-typescript-job). That step downloads a package and runs locally.

## In a browser

You need a GitHub account with Codespaces access. The [github.dev editor](https://docs.github.com/en/codespaces/the-githubdev-web-based-editor) has no terminal. Check your [Codespaces allowance](https://docs.github.com/en/billing/concepts/product-billing/github-codespaces) first. GitHub meters compute and storage, including the container image.

Review the [dev container](.devcontainer/devcontainer.json) and the [export scripts](https://github.com/primitivesystemsdev/node-background-worker/tree/9c810aef92dcb830d7bf9a35c1c7bcef3ca0fa24/first-export) (`demo.mjs`, `worker.mjs`, `app.mjs` and `save-csv.mjs`). Opening the workspace starts no worker.

If you’re already in a codespace, stay there. Otherwise, on the [template](https://github.com/primitivesystemsdev/node-background-worker), choose **Use this template → Open in a codespace**. GitHub copies the current files, so check for changes before running them. You don’t need to create a repository or install packages.

In the terminal, start at the root (the folder containing `first-export/`). Check `node --version` for Node 24.24+ on 24.x. Only for a new demo, save one synthetic request.

```sh
node first-export/demo.mjs --request-only
```

After `demo-november` shows `pending`, close the terminal.

### Check the demo

Used the pinned `csv-worker` clone above? [Resume that checkout](#resume-the-pinned-checkout). For the current template, open a terminal at the root of the **same codespace or checkout**. Even if you missed the reply, check the saved request first. This only reads.

```sh
node first-export/app.mjs status demo-november 2026-11
```

On any error or mismatch, stop and find the original request. Don’t submit again or switch to `november`. If `succeeded`, skip to saving the CSV. If `pending` and no worker is running, finish just `demo-november`.

```sh
node first-export/demo.mjs --finish
```

Expect `succeeded`, 100,000 rows and 2,377,880 bytes. Repeat `--finish` to verify the saved CSV against its SHA-256. The demo only handles this ID and stops if the request is missing.

**Keep the CSV before deleting the codespace.** The receipt confirms the export is in SQLite. To make a downloadable file, run this once at the same root. Use a new filename.

```sh
node first-export/app.mjs save demo-november 2026-11 demo-november.csv
```

After `saved`, or if you missed that reply, check the existing file. This only reads.

```sh
node first-export/app.mjs save --check demo-november 2026-11 demo-november.csv
```

Continue only if the copy in the codespace says `verified`. In Explorer, right-click `first-export/demo-november.csv` and choose **Download…**. Check that the download is 2,377,880 bytes. If your computer can show the file’s SHA-256, compare it with the receipt. Keep the database private.

[Stop the codespace](https://github.com/codespaces) when done. Closing the tab can leave it running. Storage usage continues until deletion. Delete just this codespace once you can discard `first-export/first-export.sqlite` and everything else saved only there.
