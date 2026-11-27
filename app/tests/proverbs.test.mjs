import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { proverbRows, nextProverb } from "../js/lib/proverbs.js";

const content = JSON.parse(readFileSync(new URL("../../docs/data/content.json", import.meta.url), "utf8"));
const rows = [["a", "1"], ["b", "2"], ["c", "3"]];

test("the shipped list has at least thirty proverbs, each once and with a meaning, and makes no flashcards", () => {
  const list = proverbRows(content);
  assert.ok(list.length >= 30); assert.equal(new Set(list.map((r) => r[0])).size, list.length);
  assert.ok(list.every((r) => r.length === 2 && r[0].trim() && r[1].trim()));
  assert.ok(content.modules["basics-proverbs"].parts.every((p) => p.type !== "vocab" && p.type !== "phrases"));
});

test("every proverb is shown once before any comes back, and never twice in a row", () => {
  let seen = [], shown = [];
  for (let i = 0; i < 30; i++) { const p = nextProverb(rows, seen); seen = p.seen; shown.push(p.row[0]); }
  for (let i = 0; i < 30; i += 3) assert.equal(new Set(shown.slice(i, i + 3)).size, 3, shown.join(""));
  shown.forEach((x, i) => i && assert.notEqual(x, shown[i - 1]));
});

test("an empty list, a single line and a removed line are all safe", () => {
  assert.equal(nextProverb([], []), null);
  assert.equal(nextProverb([["a", "1"]], ["a"]).row[0], "a");
  assert.deepEqual(nextProverb(rows, ["gone", "a", "b"]).seen, ["a", "b", "c"]);
});
