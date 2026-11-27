import test from "node:test";
import assert from "node:assert/strict";
import { rate, previewDays, buildQueue, moreQueue, replacement, tally, isPractical, chosenDecks, introduce, know, unknow, restore, urgency, easiestLast, isNew, isLearned, LADDER, TOP, LEARNED_BOX, LEARNED_DUE } from "../js/lib/srs.js";
import { addDays } from "../js/lib/util.js";
import { applyRows, rowFor, emptySync } from "../js/lib/rows.js";

const T = "2026-12-01";
const days = (n) => addDays(T, n);
const course = (n, deck = "x") => Array.from({ length: n }, (_, i) => ({ id: `${deck}.${i}`, deck }));
const logs = (...ids) => ids.map((id) => ({ id: "gap." + id, deck: "gaps" }));
const seen = (box, due, last = days(-3), reps = 3) => ({ box, due, reps, lapses: 0, last });
const waiting = (cards, due = days(-1)) => Object.fromEntries(cards.map((c) => [c.id, seen(2, due)]));
const ids = (list) => list.map((c) => c.id);

test("a card answered well follows the short path and is then learned", () => {
  let s = introduce(undefined, T), day = T;
  assert.deepEqual([s.box, s.due, s.reps], [1, days(1), 1]);
  const waits = [];
  while (!isLearned(s)) { day = s.due; s = rate(s, "good", day); if (!isLearned(s)) waits.push(LADDER[s.box]); }
  assert.deepEqual(waits, [4, 14, 45, 180]); assert.equal(s.box, LEARNED_BOX); assert.equal(s.due, LEARNED_DUE); assert.equal(s.reps, 6);
});

test("easy skips a step but never skips the last check", () => {
  assert.equal(rate(seen(1, T), "easy", T).box, 3);
  const s = rate(seen(TOP - 1, T), "easy", T); assert.equal(s.box, TOP); assert.equal(s.due, days(180));
  assert.ok(isLearned(rate(seen(TOP, T), "easy", T)));
  assert.equal(previewDays(seen(1, T), "good"), 4); assert.equal(previewDays(seen(TOP, T), "good"), null); assert.equal(previewDays(undefined, "good"), 1); assert.equal(previewDays(seen(3, T), "again"), 0);
});

test("a miss steps back two boxes; a second miss the same day waits until tomorrow", () => {
  const a = rate(seen(4, T), "again", T); assert.deepEqual([a.box, a.due, a.lapses], [2, T, 1]);
  const b = rate(a, "again", T); assert.deepEqual([b.box, b.due, b.lapses], [2, days(1), 2]);
  const c = rate(a, "good", T); assert.deepEqual([c.box, c.due], [3, days(14)]);
  assert.equal(rate(seen(1, T), "again", T).box, 0);
  const next = rate(seen(2, days(-1), days(-1)), "again", T); assert.deepEqual([next.box, next.due], [0, T], "yesterday's miss does not count as today's");
});

test("cards saved by the old, longer ladder keep their dates and finish cleanly", () => {
  const old = { box: 7, due: days(60), reps: 8, lapses: 0, last: days(-60) };
  assert.equal(buildQueue(course(1), { "x.0": old }, T).queue.length, 0, "not due: left alone");
  assert.ok(isLearned(rate(old, "good", days(60)))); assert.equal(rate(old, "again", days(60)).box, 5);
  assert.equal(isNew({ box: 1, due: T }), false, "a saved state without a count is a review, not new");
});

test("with 50 cards waiting the day holds 10, and no new course card", () => {
  const cards = course(60), q = buildQueue(cards, waiting(cards.slice(0, 50)), T);
  assert.equal(q.queue.length, 10); assert.equal(q.fresh.length, 0); assert.equal(q.reviews.length, 10); assert.equal(q.used, 0);
});

test("the daily number can be changed", () => {
  const cards = course(40), st = waiting(cards.slice(0, 30));
  for (const cap of [5, 15, 20]) assert.equal(buildQueue(cards, st, T, { cap }).queue.length, cap);
});

test("new cards only fill free places, at most 4 a day", () => {
  const cards = course(30);
  assert.equal(buildQueue(cards, {}, T).queue.length, 4);
  const q = buildQueue(cards, waiting(cards.slice(0, 8)), T); assert.equal(q.reviews.length, 8); assert.equal(q.fresh.length, 2); assert.equal(q.queue.length, 10);
  const st = {}; for (const c of cards.slice(0, 3)) st[c.id] = introduce(undefined, T);
  assert.equal(buildQueue(cards, st, T).fresh.length, 1, "3 already met today");
});

test("a new log line gets a place even when reviews are waiting, oldest line first", () => {
  const cards = [...course(30), ...logs("new", "old")];       // the app lists the log newest first
  const q = buildQueue(cards, waiting(cards.slice(0, 30)), T);
  assert.deepEqual(ids(q.fresh), ["gap.old"]); assert.equal(q.reviews.length, 9); assert.equal(q.queue.length, 10);
  const after = { ...waiting(cards.slice(0, 30)), "gap.old": introduce(undefined, T) };
  const again = buildQueue(cards, after, T); assert.equal(again.fresh.length, 0, "only one a day while reviews wait"); assert.equal(again.queue.length, 9);
});

test("with room, log lines come before course cards", () => {
  assert.deepEqual(ids(buildQueue([...course(10), ...logs("b", "a")], {}, T).fresh), ["gap.a", "gap.b", "x.0", "x.1"]);
});

test("cards answered today use up places, however often; I know it does not", () => {
  const cards = course(30), st = waiting(cards.slice(0, 30));
  for (const c of cards.slice(0, 6)) st[c.id] = rate(st[c.id], "good", T);
  st["x.6"] = rate(rate(st["x.6"], "again", T), "good", T);
  st["x.29"] = know(T);
  assert.equal(tally(st, T).used, 7); assert.equal(buildQueue(cards, st, T).queue.length, 3);
  for (const c of cards.slice(7, 10)) st[c.id] = rate(st[c.id], "good", T);
  const done = buildQueue(cards, st, T); assert.equal(done.queue.length, 0); assert.equal(done.used, 10);
});

test("a card missed today stays in today's queue even when the day is full", () => {
  const cards = course(20), st = waiting(cards);
  for (const c of cards.slice(0, 9)) st[c.id] = rate(st[c.id], "good", T);
  st["x.9"] = rate(st["x.9"], "again", T);
  assert.deepEqual(ids(buildQueue(cards, st, T).queue), ["x.9"]);
});

test("the most overdue for its wait goes first, and the easiest card comes last", () => {
  const st = { "x.0": seen(4, days(-3)), "x.1": seen(1, days(-3)), "x.2": seen(2, days(-3)) };
  assert.ok(urgency(st["x.1"], T) > urgency(st["x.2"], T) && urgency(st["x.2"], T) > urgency(st["x.0"], T));
  assert.deepEqual(ids(buildQueue(course(3), st, T, { cap: 2 }).reviews), ["x.1", "x.2"]);
  assert.deepEqual(ids(easiestLast(course(3), st)), ["x.1", "x.2", "x.0"]);
});

test("chosen decks limit what is shown, not how many places are already used", () => {
  const cards = [...course(5, "a"), ...course(5, "b")], st = waiting(cards);
  st["a.0"] = rate(st["a.0"], "good", T);
  const q = buildQueue(cards, st, T, { cap: 3, decks: new Set(["b"]) });
  assert.equal(q.queue.length, 2); assert.ok(q.queue.every((c) => c.deck === "b"));
});

test("5 more: waiting reviews first; with none waiting, two new cards", () => {
  const cards = course(30);
  assert.equal(moreQueue(cards, waiting(cards.slice(0, 20)), T).length, 5);
  assert.equal(moreQueue(cards, waiting(cards.slice(0, 2)), T).length, 2, "two reviews, no new on top");
  const q = moreQueue(cards, {}, T); assert.equal(q.length, 2); assert.ok(q.every((c) => isNew(undefined)));
  assert.deepEqual(moreQueue([], {}, T), []);
});

test("I know it: takes no place, offers the next card, can be undone, and a learned card can be restored", () => {
  const cards = course(10), st = { "x.0": know(T) };
  assert.equal(tally(st, T).used, 0); assert.equal(isNew(st["x.0"]), false); assert.equal(buildQueue(cards, st, T).fresh[0].id, "x.1");
  assert.equal(replacement(cards, st, T, new Set(["x.1", "x.2"])).id, "x.3");
  st["x.0"] = unknow(T); assert.equal(isNew(st["x.0"]), true); assert.equal(tally(st, T).used, 0);
  const back = restore(know(T), T); assert.deepEqual([back.box, back.due, back.reps], [1, days(1), 1]);
  const reviewed = restore({ box: LEARNED_BOX, due: LEARNED_DUE, reps: 6, lapses: 0, last: days(-5) }, T); assert.deepEqual([reviewed.box, reviewed.due, reviewed.reps], [4, days(1), 7]);
});

test("learned, restored and known cards travel through sync with no schema change", () => {
  for (const s of [know(T), unknow(T), rate(seen(TOP, T), "good", T)]) {
    const row = rowFor("cards", "x.0", { cards: { "x.0": s } }, "2026-12-01T10:00:00.000Z");
    assert.ok(row.box >= 0 && row.box <= 7); assert.match(row.due, /^\d{4}-\d{2}-\d{2}$/); assert.ok(row.reps >= 0);
    const other = applyRows({ cards: {}, daily: {}, gaps: [], gapsDeleted: [], ratings: {}, drills: {}, settings: {}, sync: emptySync() }, { cards: [row] }).state;
    assert.deepEqual(other.cards["x.0"], s);
  }
  // a card brought back on one device wins over the learned copy on another, even on the same day
  const learned = rate(seen(TOP, T), "good", T), back = restore(learned, T);
  const state = { cards: { "x.0": learned }, daily: {}, gaps: [], gapsDeleted: [], ratings: {}, drills: {}, settings: {}, sync: emptySync() };
  assert.deepEqual(applyRows(state, { cards: [rowFor("cards", "x.0", { cards: { "x.0": back } }, "2026-12-01T11:00:00.000Z")] }).state.cards["x.0"], back);
});

test("cards answered on another device count towards today once synced", () => {
  const cards = course(30), st = waiting(cards.slice(0, 30));
  const rows = cards.slice(0, 7).map((c) => rowFor("cards", c.id, { cards: { [c.id]: rate(st[c.id], "good", T) } }, "2026-12-01T09:00:00.000Z"));
  const state = { cards: st, daily: {}, gaps: [], gapsDeleted: [], ratings: {}, drills: {}, settings: {}, sync: emptySync() };
  assert.equal(buildQueue(cards, applyRows(state, { cards: rows }).state.cards, T).queue.length, 3);
});

test("decks: the practical ones, and nothing saved means every deck", () => {
  assert.deepEqual(["pb-food", "scenario-bar", "step4-speaking", "gaps", "basics-family", "step4-writing"].map(isPractical), [true, true, true, true, false, false]);
  assert.deepEqual([...chosenDecks(null, ["a", "b"])], ["a", "b"]); assert.equal(chosenDecks([], ["a"]).size, 0);
});
