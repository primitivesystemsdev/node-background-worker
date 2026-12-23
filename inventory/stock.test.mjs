import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { orderCsv, restock } from "./stock.mjs";

const sample = JSON.parse(readFileSync(new URL("./sample.json", import.meta.url)));

test("order whole packs, skip stocked items, keep input order", () => {
  const exact = { sku: "A", onHand: 2, target: 12, packSize: 5 };
  const rows = restock([...sample, exact]);
  assert.deepEqual(rows, [
    { sku: "BOLT-8", packSize: 5, packs: 3 },
    { sku: "A", packSize: 5, packs: 2 },
  ]);
  assert.equal(orderCsv(rows), "sku,pack_size,packs,units\r\nBOLT-8,5,3,15\r\nA,5,2,10\r\n");
  assert.equal(orderCsv(restock([sample[1]])), "sku,pack_size,packs,units\r\n");
});

test("only accept unique product codes and bounded counts", () => {
  const [row] = sample;
  for (const change of [
    { sku: "NOT,A,SKU" }, { onHand: -1 }, { target: 1.5 }, { packSize: 0 },
    { packSize: 1_000_001 }, { note: "extra" },
  ]) assert.throws(() => restock([{ ...row, ...change }]), /row 1/);
  assert.throws(() => restock([row, row]), /row 2/);
  assert.throws(() => restock([]), /2,000/);
  assert.throws(() => restock(Array(2_001).fill(row)), /2,000/);
  assert.throws(() => orderCsv([{ sku: "BAD,ROW", packSize: 1, packs: 1 }]), /order row/);
});

test("even a full batch fits the worker's JSON budget", () => {
  const stock = Array.from({ length: 2_000 }, (_, i) => ({
    sku: String(i).padStart(32, "X"), onHand: 0, target: 1_000_000, packSize: 1,
  }));
  const order = restock(stock);
  assert.equal(order.length, 2_000);
  for (const value of [stock, order]) assert.ok(Buffer.byteLength(JSON.stringify(value)) <= 262_144);
});
