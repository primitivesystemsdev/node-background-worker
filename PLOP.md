# Add a CSV worker to your Plop menu

Use Node 24.24+ on 24.x and npm 11 in a private project with an existing
[Plop](https://plopjs.com/documentation/) menu. Start at the project root.
The generator needs a new `first-export/` folder outside any workspace globs.

Review the [generator](plop.mjs) and [worker](first-export/worker.mjs) at the
same [commit](https://github.com/primitivesystemsdev/node-background-worker/commits/main).
Set `WORKER_SHA` to its full commit ID. Install the starter as a development
dependency in Bash or Zsh. This updates your package and lock files.

```sh
(
  [[ ${WORKER_SHA:-} =~ ^[0-9a-f]{40}$ ]] || { echo 'Set WORKER_SHA to the full commit ID.' >&2; exit 1; }
  npm install --save-dev --ignore-scripts --no-audit --no-fund \
    "https://codeload.github.com/primitivesystemsdev/node-background-worker/tar.gz/$WORKER_SHA"
)
```

Add the import and registration alongside your existing generators in one
of these files.

- **Plop 4** uses a root `plopfile.mjs`. Run `./node_modules/.bin/plop`.
- **[Turborepo](https://turborepo.dev/docs/guides/generating-code)** with
  `turbo` and `@turbo/gen` 2.11.17 installed locally can use
  `turbo/generators/config.js` in an ESM project. Run `./node_modules/.bin/turbo gen`.

```js
import registerWorker from "node-background-worker/plop.mjs";

export default function (plop) {
  registerWorker(plop);
}
```

Select **first-csv-worker** from the menu. With a single
generator Plop can go straight to the confirmation. Answer **yes** to create
the files. This starts no worker and leaves an existing folder alone.

Review the generated files. From your app root, save one synthetic request.

```sh
node first-export/demo.mjs --request-only
```

Close the terminal. Reopen the same project and check the saved request
before running the worker.

```sh
node first-export/app.mjs status demo-november &&
node first-export/demo.mjs --finish
```

Expect `pending`, then `succeeded` with 100,000 rows. Repeating the finish
command verifies the same saved CSV. Keep `first-export/first-export.sqlite`
private. If the status check fails, check the original folder and disk first.

To remove the menu entry, remove the import and registration, then run
`npm uninstall --ignore-scripts node-background-worker`. The generated
worker and its queue stay in place.
