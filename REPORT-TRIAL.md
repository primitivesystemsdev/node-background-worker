# Try a new report while another is pending

An export waiting in SQLite has an ID and month. The worker uses the calculation it finds when it starts. A completed ID returns its saved CSV. [Check earlier requests](README.md#what-happens-if-a-reply-goes-missing) with the original worker.

For the self-contained 0.1.1 example, use Node 24.24+ on 24.x and start in the original `first-export/`. In Bash or Zsh, copy only the reviewed worker to a new private folder. Stop if the folder exists or any step fails.

```sh
mkdir -m 700 "$HOME/report-trial" &&
cp worker.mjs "$HOME/report-trial/" &&
cd "$HOME/report-trial" &&
pwd -P
```

Edit only `report-trial/worker.mjs`. For example, replace `buildExport` with this report of outstanding balances from a fixed sample.

```js
export function buildExport(month) {
  const invoices = [
    { id: "A", month: "2026-11", due: 1200, paid: 500 },
    { id: "B", month: "2026-11", due: 900, paid: 900 },
  ];
  const lines = ["invoice,balance_cents"];
  for (const bill of invoices) {
    if (bill.month === month && bill.due > bill.paid) lines.push(`${bill.id},${bill.due - bill.paid}`);
  }
  return { csv: lines.join("\n") + "\n", rows: lines.length - 1 };
}
```

Run the trial from its own folder. The worker opens SQLite in the current directory, even if you give Node an absolute path to the script.

```sh
cd "$HOME/report-trial" &&
node worker.mjs request balances-v1 2026-11 &&
node worker.mjs work balances-v1 &&
node worker.mjs csv balances-v1
```

Expect just `A,700` below the header. For your own report, use a fixed synthetic snapshot, check the result independently and choose a new ID whenever the inputs or calculation change. Keep `report-trial/first-export.sqlite` private. If you lose the reply, check `node worker.mjs status balances-v1` in `$HOME/report-trial` and verify the month before continuing.
