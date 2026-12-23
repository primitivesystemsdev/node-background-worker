# Working on this worker

- Run `node --test first-export/worker.test.mjs` from the repository root with Node 24.24+ on 24.x. The suite uses temporary directories and needs no install, credentials or network.
- From the app root, check a request with `node first-export/app.mjs status ID`. Use `node first-export/app.mjs work ID` to run only that request. `work-next` can pick up a different request. Run `worker.mjs` directly only inside `first-export/`. The SQLite path is relative to the working directory. Give each distinct request a new ID and retry with the same ID and input.
- Start a calculation change in `buildExport` in `first-export/worker.mjs`. Keep it deterministic. Two workers can compute the same export. Count emitted records without the CSV header.
- Check the expected output independently before changing sample assertions. Keep the replay, concurrency and conflicting-input tests.
- Keep the example single-user and synthetic. Keep SQLite files, CSVs and environment files out of commits. The optional TypeScript comparison is independent of the local worker.
