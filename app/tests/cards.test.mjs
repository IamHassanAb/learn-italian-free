import test from "node:test";
import assert from "node:assert/strict";
import { allCards, metLine, preferSeen } from "../js/lib/cards.js";
import { findMatch } from "../js/lib/match.js";
import { stepBack, buildQueue, know, rate, LEARNED_DUE } from "../js/lib/srs.js";

const course = [{ id: "c.1", deck: "c", it: "Posso pagare con la carta?", en: "Can I pay by card?" }, { id: "c.2", deck: "c", it: "il conto", en: "bill" }];
const gap = (id, to) => ({ id, it: "line " + id, en: "e", ...(to ? { to } : {}) });
const ids = (list) => list.map((c) => c.id);
const T = "2026-12-01";

test("an attached line makes no card of its own and is listed on its card, oldest first", () => {
  const cards = allCards(course, [gap("gap.new", "c.1"), gap("gap.own"), gap("gap.old", "c.1")]);     // newest first, as the log is
  assert.deepEqual(ids(cards), ["c.1", "c.2", "gap.own"]); assert.deepEqual(ids(cards[0].met), ["gap.old", "gap.new"]); assert.equal(cards[1].met, undefined);
  assert.equal(buildQueue(cards, {}, T).queue.length, 3);
});

test("lines can be attached to your own log cards too", () => {
  const cards = allCards(course, [gap("gap.b", "gap.a"), gap("gap.a")]);
  assert.deepEqual(ids(cards), ["c.1", "c.2", "gap.a"]); assert.deepEqual(ids(cards[2].met), ["gap.b"]);
});

test("if the card it was attached to is gone, the line is a card again", () => {
  for (const gaps of [[gap("gap.b", "gap.deleted")], [gap("gap.b", "c.removed")], [gap("gap.b", "gap.b")]]) assert.deepEqual(ids(allCards(course, gaps)), ["c.1", "c.2", "gap.b"]);
  const chain = allCards(course, [gap("gap.c", "gap.b"), gap("gap.b", "c.1")]);
  assert.deepEqual(ids(chain), ["c.1", "c.2", "gap.c"], "attached to a line that is itself attached: its own card");
});

test("several attached lines take turns", () => {
  const card = allCards(course, [gap("gap.b", "c.1"), gap("gap.a", "c.1")])[0];
  assert.deepEqual([0, 1, 2, 3].map((reps) => metLine(card, { reps }).id), ["gap.a", "gap.b", "gap.a", "gap.b"]);
  assert.equal(metLine(course[1], { reps: 1 }), null);
});

test("words you could not say bring the card back, two boxes lower", () => {
  const s = stepBack({ box: 4, due: "2027-01-10", reps: 5, lapses: 1, last: "2026-11-20" }, T);
  assert.deepEqual([s.box, s.due, s.reps, s.last, s.lapses], [2, T, 6, "2026-11-20", 1]);
  const learned = stepBack({ box: 6, due: LEARNED_DUE, reps: 6, lapses: 0, last: "2026-11-01" }, T); assert.deepEqual([learned.box, learned.due], [4, T]);
  const known = stepBack(know("2026-11-01"), T); assert.deepEqual([known.box, known.due, known.reps], [4, T, 1]);
  assert.equal(stepBack(undefined, T), null); assert.equal(rate(s, "good", T).box, 3);
});

test("a line attached to a card not yet met brings that card in soon, in the log place", () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ id: "x." + i, deck: "x" }));
  const cards = allCards([...many, ...course], [{ ...gap("gap.b", "c.1"), created: "2026-11-20" }, { ...gap("gap.a"), created: "2026-11-25" }]);
  const waiting = Object.fromEntries(many.map((c) => [c.id, { box: 2, due: "2026-11-28", reps: 3, lapses: 0, last: "2026-11-24" }]));
  const q = buildQueue(cards, waiting, T);
  assert.deepEqual(ids(q.fresh), ["c.1"], "the older line first, even with reviews waiting"); assert.equal(q.queue.length, 10);
  const after = { ...waiting, "c.1": { box: 1, due: "2026-12-02", reps: 1, lapses: 0, last: T } };
  assert.equal(buildQueue(cards, after, T).fresh.length, 0, "only one log place a day while reviews wait");
});

test("a card written twice: the line goes to the copy you have met, or to the one in your decks", () => {
  const twins = [{ id: "a.1", deck: "a", it: "Parla inglese?", en: "Do you speak English?" }, { id: "b.1", deck: "b", it: "Parla inglese?", en: "Do you speak English?" }];
  const find = (states, decks) => findMatch("Parla inglese", "Do you speak English?", preferSeen(twins, states, decks)).same.id;
  assert.equal(find({}, null), "a.1"); assert.equal(find({}, new Set(["b"])), "b.1");
  assert.equal(find({ "b.1": { box: 1, due: T, reps: 2 } }, new Set(["a"])), "b.1");
});
