# Try the Node.js background worker from a terminal

Run a SQLite export before creating your own GitHub repository. The local worker uses JavaScript and needs no npm install. The [optional TypeScript job](first-export/jobs/csv-export.ts) streams the same CSV.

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
