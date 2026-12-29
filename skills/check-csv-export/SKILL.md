---
name: check-csv-export
license: MIT
description: Check one monthly CSV request and any saved file after a lost reply in this Node template. Use the original checkout and leave the queue and files unchanged.
---

# Did the request finish, and did the CSV reach disk?

Use the trusted original checkout with Node 24.24+ on 24.x. Ask which command or screen started the request if unclear. A month alone cannot identify it.

- The README and **Worker: Save November request** use `november`. The npm demo and `demo.mjs --request-only` use `demo-november`. Both examples use `2026-11`. For a custom request, get the original ID and approved month.
- For the browser preview, direct the user to **Check request** in the same app and stop. Its queue is separate. For a different starter or missing `first-export/app.mjs`, stop and locate the original instructions.

From the checkout root, pass each value as a separate argument. Use only these read checks. Keep CSV contents and database files private.

1. Run `node first-export/app.mjs status ID YYYY-MM`. Require the original ID and month. On any error or mismatch, stop without trying another ID, month or directory.
2. For `pending`, report that the request is saved and the file is unconfirmed. Stop and leave pickup to the operator. For `succeeded`, report that the result is in SQLite. This alone says nothing about a file on disk.
3. If the job succeeded and a save was attempted, ask for the exact original filename under `first-export/` if missing. On macOS or Linux, run `node first-export/app.mjs save --check ID YYYY-MM FILE.csv` with the filename alone. Report a verified local copy only for `verified` with the same ID, month, bytes and SHA-256. On failure, keep the file and report the copy as unconfirmed.

Give the request status and the file verdict separately. A matching file cannot prove who saved it or whether a download to another machine finished.
