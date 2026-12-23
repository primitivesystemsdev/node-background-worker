# Try the Node.js background worker from a terminal

Run a SQLite export before creating your own GitHub repository. The local worker uses JavaScript and needs no npm install. The [optional TypeScript job](first-export/jobs/csv-export.ts) streams the same CSV.

Without Git or Node on your computer, [run the demo in a browser](#in-a-browser).

Use Git 2.49+, Node 24.20+ on 24.x and npm 11. Review the [pinned scripts and worker](https://github.com/primitivesystemsdev/node-background-worker/tree/dc4caee833512c65c8f53d81337653e4f43b0892/first-export). Start in a private directory in Bash or Zsh. Keep the `mkdir` check so an existing folder stops setup.

```sh
mkdir -m 700 csv-worker &&
git clone --depth=1 --revision=dc4caee833512c65c8f53d81337653e4f43b0892 https://github.com/primitivesystemsdev/node-background-worker.git csv-worker &&
npm --prefix csv-worker/first-export --offline --ignore-scripts --silent run csv:request
```

Expect `"id":"demo-november"` and `"status":"pending"`. Close the terminal. Open a new one in the same **parent directory**. Keep `--prefix` so npm runs the scripts inside the checkout.

```sh
npm --prefix csv-worker/first-export --offline --ignore-scripts --silent run csv:status &&
npm --prefix csv-worker/first-export --offline --ignore-scripts --silent run csv:finish
```

The last line prints one JSON receipt. Expect `succeeded`, 100,000 rows and 2,377,880 bytes. Repeat `csv:finish` to verify the same receipt. It finishes only the demo ID and checks the CSV against its SHA-256. Keep `csv-worker/first-export/first-export.sqlite` private.

Git checks out this revision with a detached HEAD. For your own repository, use **Use this template** on GitHub. To check the same bytes with the SDK, follow the [TypeScript comparison](first-export/README.md#try-the-same-export-as-a-typescript-job). That step downloads a package and runs locally.

## In a browser

You need a GitHub account with Codespaces access. The [github.dev editor](https://docs.github.com/en/codespaces/the-githubdev-web-based-editor) has no terminal. Check your [Codespaces allowance](https://docs.github.com/en/billing/concepts/product-billing/github-codespaces) first. GitHub meters compute and storage, including the container image.

Review the [pinned dev container](https://github.com/primitivesystemsdev/node-background-worker/blob/dc4caee833512c65c8f53d81337653e4f43b0892/.devcontainer/devcontainer.json), [demo](https://github.com/primitivesystemsdev/node-background-worker/blob/dc4caee833512c65c8f53d81337653e4f43b0892/first-export/demo.mjs) and [worker](https://github.com/primitivesystemsdev/node-background-worker/blob/dc4caee833512c65c8f53d81337653e4f43b0892/first-export/worker.mjs). Opening the workspace starts no worker.

On the [template](https://github.com/primitivesystemsdev/node-background-worker), choose **Use this template → Open in a codespace**. GitHub copies the current files, so check for changes before running them. You don’t need to create a repository or install packages.

In the terminal, start at the root (the folder containing `first-export/`). Check `node --version` for Node 24.20+ on 24.x. Save one synthetic request.

```sh
node first-export/demo.mjs --request-only
```

After `demo-november` shows `pending`, close the terminal. Open a new terminal at the same root in the **same codespace**.

```sh
node first-export/demo.mjs --finish
```

Expect `succeeded`, 100,000 rows and 2,377,880 bytes. Repeat `--finish` to verify the saved CSV against its SHA-256. The demo only handles this ID and stops if the request is missing.

[Stop the codespace](https://github.com/codespaces) when done. Closing the tab can leave it running. Storage usage continues until deletion. Delete just this codespace once you can discard `first-export/first-export.sqlite` and everything else saved only there.
