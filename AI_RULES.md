# November export preview

- This is a local Node 24.24+ (24.x) project with plain HTML, Node HTTP and SQLite. No dependency, account or queue service is needed. Leave the preview on loopback.
- Start from `first-export/preview/index.html` and `server.mjs`. The POST saves a fixed synthetic request. Checking it must never enqueue or calculate. Only offer the download after verifying the saved CSV against the receipt. The HTTP server never runs the calculation.
- Explain the save and the separate `npm run preview:finish` command. Leave both actions to the developer unless explicitly authorized. After a lost reply, use **Check request** in the original copy first. If the preview is closed, run `npm run preview:status` from that copy’s root. Stop on error.
- In Dyad, direct the developer to the **Path** in the app details for the terminal step. The folder they imported from can have a different queue.
- Keep the preview queue private under `first-export/preview/`. Leave the ordinary CLI queue alone. Never commit, upload or put SQLite or CSV contents into chat. Never use real user data here.
- Change the calculation in `first-export/worker.mjs` and keep it deterministic. Follow `AGENTS.md` for worker checks. Use `node --test first-export/preview/test.mjs` for this demo.
