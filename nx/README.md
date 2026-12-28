# Run a background worker from Nx Console

Save a CSV request, close the terminal and finish the export from another process. Four [Nx targets](first-export.json) use the same local SQLite file. They set `cache: false` because SQLite changes between runs. A cached status can say `pending` after the worker has finished.

## Add to an existing workspace

Use Node 24.24+ on 24.x, npm 11 and Git. Start in a trusted workspace with Nx installed locally and a root `tsconfig.json`. The example was tested with Nx 24.1.1. Review the [registry](../registry.json) and [pinned worker files](https://github.com/primitivesystemsdev/node-background-worker/tree/f619cdf250eec38f945d9bf7ef11544e5065a5e8/first-export) first.

Run from the workspace root in Bash or Zsh. Stop if the project name or directory is taken, or if you find an earlier queue at the root.

```sh
projects=$(./node_modules/.bin/nx show projects --projects first-export --json) &&
test "$projects" = '[]' &&
test ! -e first-export.sqlite && test ! -e first-export.sqlite-journal &&
test ! -e first-export.sqlite-wal && test ! -e first-export.sqlite-shm &&
mkdir -m 700 first-export &&
npx --workspaces=false --ignore-scripts --yes shadcn@4.24.1 add primitivesystemsdev/node-background-worker/first-export-nx --yes
```

The installer adds eight files under `first-export/`. It adds no app dependencies and starts no worker. If setup stops, inspect the project list, directory and any SQLite files before trying again. To pin the Nx item, append `#` and the full commit SHA of the reviewed registry to the item address. The worker dependency has its own pin.

## Run on one machine

In [Nx Console](https://nx.dev/docs/getting-started/editor-setup), choose `first-export` and run one target at a time. From a terminal, use the equivalent commands below.

```sh
./node_modules/.bin/nx run first-export:csv-request
./node_modules/.bin/nx run first-export:csv-status
```

Both should print `pending` on a fresh install. From a new terminal at the same root, run

```sh
./node_modules/.bin/nx run first-export:csv-finish
./node_modules/.bin/nx run first-export:csv-status
```

Expect `succeeded`, 100,000 rows and 2,377,880 bytes. Repeat `csv-finish` to check the same receipt. It fails if the request is missing. For a single command that also creates the request, run `./node_modules/.bin/nx run first-export:csv-demo`.

Use synthetic data and keep `first-export/first-export.sqlite` private. Run these tasks locally with the same working copy. Distributed workers would need shared storage.

## Use your own request ID

The four targets only handle `demo-november`. For your own ID, use the installed [app helper](../first-export/app.mjs) from the workspace root. If an older install lacks this file, keep its directory and queue intact.

For a new example, run `node first-export/app.mjs request weekly 2026-11` once. Check `node first-export/app.mjs status weekly 2026-11` even if the first reply was lost. Stop on error. For a matching `pending` request, run `node first-export/app.mjs work weekly` to finish just that report.

To [return the CSV from a Node app](../README.md#return-the-csv-from-a-node-app), skip the install and start with `report.mjs`.
