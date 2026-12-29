# Did November’s export start?

Run the commands from the folder containing `first-export/`. In VS Code you can use **Tasks: Run Task** and select the matching CSV number instead. Each task runs only when you choose it.

**Just trying it out?** CSV 0 runs `node --test first-export/demo.test.mjs`. A new process finishes November and checks that October is still pending. The test removes its temporary queue.

## Keep a CSV across terminal sessions

**1. Request November once.** From a fresh private workspace, deliberately discard the reply. The task shows the reply, so close that terminal after it finishes.

```sh
pwd -P &&
node first-export/app.mjs request november 2026-11 >/dev/null
```

**2. Check the request.** Open another terminal in the same workspace. If you missed a reply, start here.

```sh
node first-export/app.mjs status november 2026-11
```

On any error, stop and check the original folder, ID and month. A fresh copy has a different queue. If you see `succeeded`, go to step 4.

**3. Finish only November.** Continue only for `pending` with no worker running. The worker checks the month before calculating or replaying the result. Picking the oldest request could start someone else’s report.

```sh
node first-export/app.mjs work-checked november 2026-11
```

**4. Save the finished CSV.** After `succeeded`, use a new filename on a disk that supports hard links. If you missed the save reply, go to step 5 first.

```sh
node first-export/app.mjs save november 2026-11 november.csv
```

**5. Verify the file.** This reads `first-export/november.csv` and compares it with the saved receipt.

```sh
node first-export/app.mjs save --check november 2026-11 november.csv
```

Expect `verified`, 100,000 rows and 2,377,880 bytes. On failure, leave any existing file alone and check the filename and saved request. Keep the CSV and `first-export/first-export.sqlite` private. Deleting the workspace can lose both.

## Try your own calculation

A pending export uses the code present at pickup. Try edits to `buildExport` in `first-export/worker.mjs` in a separate fresh copy. Use fixed synthetic inputs and a new ID in the terminal. The tasks always use the original November ID.

This single-user [Primitive Systems starter](https://github.com/primitivesystemsdev/node-background-worker) includes the worker, app adapter, file helper, demo and tests under the MIT license in `first-export/LICENSE`.
