import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { findMatch, variants, twinKey, likeness } from "../js/lib/match.js";
import { buildQueue, moreQueue, introduce, know } from "../js/lib/srs.js";
import { withArticle } from "../js/lib/vocabdrills.js";

// the real course cards, as the app builds them
const content = JSON.parse(readFileSync(new URL("../../docs/data/content.json", import.meta.url), "utf8"));
const course = content.order.flatMap((id) => content.modules[id].parts.filter((p) => p.type === "vocab" || p.type === "phrases").flatMap((p) => p.items.map((it) => ({ id: `${p.id}.${it.id}`, deck: id, it: withArticle(it), en: it.en }))));
const T = "2026-12-01";

// Sample lines written for this test (not from anyone's log), with the card each should be called the same as.
const SAME = [
  ["Come ti chiami", "What's your name?", /^Come ti chiami\?/],
  ["un caffe", "a coffee", /caffè/],
  ["Dove posso comprare i biglietti?", "Where can I buy the tickets?", /comprare il biglietto/],
  ["Posso pagare con carta?", "Can I pay by card?", /pagare con la carta/],
  ["Quanto costa il biglietto per Torino?", "How much is the ticket to Turin?", /Quanto costa il biglietto/],
  ["Scusi, dov'è la fermata dell'autobus?", "Excuse me, where is the bus stop?", /fermata dell'autobus/],
  ["Non ho capito niente", "I understood nothing", /^Non ho capito\./],
];
const NEW = [["Ho preso il treno sbagliato", "I took the wrong train"], ["Hanno chiuso la mensa", "They closed the canteen"], ["C'è uno sciopero dei treni domani", "There is a train strike tomorrow"],
  ["Mi puoi prestare una penna?", "Can you lend me a pen?"], ["Stiamo cercando casa", "We are looking for a home"], ["Il bancomat non funziona", "The cash machine is broken"]];

test("lines already in the course are found", () => {
  for (const [it, en, expect] of SAME) { const m = findMatch(it, en, course); assert.ok(m.same, it); assert.match(m.same.it, expect, it); assert.equal(m.related, null); }
});

test("new lines are never called the same as a card", () => {
  for (const [it, en] of NEW) assert.equal(findMatch(it, en, course).same, null, it);
});

test("related cards are offered quietly: a phrase inside the line, a word inside it, the same meaning", () => {
  const related = (it, en) => findMatch(it, en, course).related;
  assert.match(related("Quando scade il permesso di soggiorno?", "When does the permit expire?").it, /permesso di soggiorno/);
  assert.match(related("Mi puoi prestare una penna?", "Can you lend me a pen?").it, /penna/);
  assert.match(related("Ho smarrito il cellulare", "I've lost my phone.").it, /Ho perso il telefono/);
  assert.equal(related("Stiamo cercando casa", "We are looking for a home"), null);
});

test("a plural suggests its singular card, without calling it the same", () => {
  const cards = [{ id: "a", it: "il figlio", en: "son" }, { id: "b", it: "il biglietto", en: "ticket" }];
  assert.equal(findMatch("figli", "kids", cards).related.id, "a"); assert.equal(findMatch("figli", "kids", cards).same, null);
});

test("a negation on one side only is never the same line", () => {
  const cards = [{ id: "a", it: "Ho capito il problema.", en: "I understood the problem." }];
  assert.ok(likeness("ho capito il problema", "non ho capito il problema") >= 0.8, "close enough in spelling");
  assert.equal(findMatch("Non ho capito il problema", "I didn't understand the problem", cards).same, null);
});

test("a card is not matched against itself, and an empty line matches nothing", () => {
  const cards = [{ id: "gap.a", it: "Ciao a tutti", en: "Hi all" }];
  assert.equal(findMatch("Ciao a tutti", "Hi all", cards, { skip: "gap.a" }).same, null); assert.deepEqual(findMatch("  ", "", cards), { same: null, related: null });
  assert.deepEqual(variants("andata / andata e ritorno (one way)"), ["andata", "andata e ritorno"]);
});

test("a course card written twice is only met once", () => {
  const groups = new Map(); for (const c of course) groups.set(twinKey(c.it), [...(groups.get(twinKey(c.it)) || []), c]);
  const twins = [...groups.values()].filter((g) => g.length > 1);
  assert.ok(twins.length > 0); assert.notEqual(twinKey("il vicino"), twinKey("vicino"));
  const [first, second] = twins[0], cards = [first, second];
  assert.deepEqual(buildQueue(cards, {}, T).queue.map((c) => c.id), [first.id], "never both on one day");
  for (const st of [{ [first.id]: introduce(undefined, "2026-11-20") }, { [first.id]: know("2026-11-20") }]) {
    assert.equal(buildQueue(cards, st, T).fresh.length, 0, "its twin was met");
    assert.ok(!moreQueue(cards, st, T).some((c) => c.id === second.id));
  }
  assert.equal(buildQueue(cards, { [first.id]: know("2026-11-20") }, T, { decks: new Set([second.deck]) }).fresh.length, 0, "even when the twin's deck is not chosen");
  const logLine = { id: "gap.x", deck: "gaps", it: first.it, en: first.en };
  assert.equal(buildQueue([first, logLine], { [first.id]: know("2026-11-20") }, T).fresh.length, 1, "your own log line is never skipped");
});
