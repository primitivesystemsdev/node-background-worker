# Working on this worker

- Run `node --test first-export/worker.test.mjs` from the repository root with Node 24.24+ on 24.x. The suite uses temporary directories and needs no install, credentials or network.
- After a restore, stop if a `-journal`, `-wal` or `-shm` file remains without its SQLite database. Keep the files together and locate the original queue or a consistent backup. A new directory can start an empty queue.
- After a lost reply, check `node first-export/app.mjs status ID YYYY-MM` from the original app root. A fresh clone or template does not carry over the queue. On error, stop and locate the original request. For a matching pending request, use `node first-export/app.mjs work ID` to run only that ID. `work-next` can pick up a different request. For the ordinary CLI, run `worker.mjs` directly only inside `first-export/`. The SQLite path is relative to the working directory. Use a new ID for each distinct export.
- To save a finished CSV on macOS or Linux, run `node first-export/app.mjs save ID YYYY-MM OUTPUT.csv` from the original root. Use a new filename in `first-export/`. Check for the file after a lost reply. Shell redirection can leave an empty CSV if the job is pending. Test with `node --test first-export/save-csv.test.mjs first-export/app.test.mjs`.
- The optional HTTP preview is isolated. Its launcher runs the worker from `first-export/preview/` against a separate synthetic queue. Use `npm run preview:finish` only for the saved preview request.
- Start a calculation change in `buildExport` in `first-export/worker.mjs`. Keep it deterministic. Two workers can compute the same export. Count emitted records without the CSV header.
- Check the expected output independently before changing sample assertions. Keep the replay, concurrency and conflicting-input tests.
- Keep the example single-user and synthetic. Keep SQLite files, CSVs and environment files out of commits. The optional TypeScript comparison is independent of the local worker.
