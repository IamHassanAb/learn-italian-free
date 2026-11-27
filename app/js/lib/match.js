// Finding the card a new log line belongs to, by plain text comparison: no model, no network. Pure functions, unit-tested.
// It only suggests. Spelling cannot tell meanings apart (vicino "near", il vicino "neighbour"), so the learner decides.
// Design and test results: RESEARCH-review-and-rewards.md section 6.
import { norm } from "./util.js";

export const SAME_AT = 0.8;             // shared three-letter pieces needed to call two lines nearly the same
const ARTICLES = new Set(["il", "lo", "la", "l'", "i", "gli", "le", "un", "uno", "una", "un'"]);

const words = (s) => norm(s).replace(/'/g, "' ").split(" ").filter(Boolean);
const bare = (s) => { const w = words(s); while (w.length > 1 && ARTICLES.has(w[0])) w.shift(); return w; };
const stem = (w) => (w.length >= 4 ? w.replace(/[aeio]+$/, "") : w);                    // forgive gender and number endings
// A card such as "andata / andata e ritorno (note)" holds several alternatives: each is compared on its own.
export const variants = (s) => String(s).replace(/\([^)]*\)|\[[^\]]*\]|…/g, " ").split(/[/·→]/).map((x) => x.trim()).filter((x) => words(x).length);
// Two course cards with the same key are the same card written twice. The article is kept, so "il vicino" is not "vicino".
export const twinKey = (it) => words(it).join(" ");

const grams = (s) => { const t = `  ${s} `, g = new Map(); for (let i = 0; i < t.length - 2; i++) { const k = t.slice(i, i + 3); g.set(k, (g.get(k) || 0) + 1); } return g; };
export function likeness(a, b) {
  const x = grams(a), y = grams(b); let shared = 0, nx = 0, ny = 0;
  for (const [k, v] of x) { nx += v; shared += Math.min(v, y.get(k) || 0); }
  for (const v of y.values()) ny += v;
  return (2 * shared) / (nx + ny);
}
const englishKey = (s) => norm(String(s).replace(/\([^)]*\)/g, " ")).replace(/^(to|the|a|an) /, "");
const holds = (line, part) => line.some((_, i) => part.every((w, j) => line[i + j] === w));

// cards: [{id, it, en}]. Returns {same, related}: `same` is a card the learner very likely already has;
// `related` (only when there is no `same`) is one worth offering quietly. Either can be null.
export function findMatch(line, en, cards, { skip = null } = {}) {
  const a = bare(line), as = a.map(stem), text = a.join(" "), meaning = en ? englishKey(en) : "";
  if (!a.length) return { same: null, related: null };
  let same = null, sameScore = 0, related = null, relatedScore = 0;
  const offer = (card, score) => { if (score > relatedScore) { related = card; relatedScore = score; } };
  for (const card of cards) {
    if (card.id === skip) continue;
    for (const part of variants(card.it)) {
      const b = bare(part), bs = b.map(stem), other = b.join(" ");
      const like = text === other ? 2 : likeness(text, other);
      // a "non" on one side only turns the meaning round: never the same line
      if (like >= SAME_AT && a.includes("non") === b.includes("non")) { if (like > sameScore) { same = card; sameScore = like; } continue; }
      if (b.length >= 2 && b.length < a.length && holds(as, bs)) offer(card, 40 + b.length);          // a phrase card inside the line
      else if (a.length === b.length && as.join(" ") === bs.join(" ")) offer(card, 30);                // a plural or the other gender
      else if (meaning && englishKey(card.en) === meaning) offer(card, 20);                            // other words, same meaning
      else if (b.length === 1 && b[0].length >= 4 && a.length > 1 && as.includes(bs[0])) offer(card, 10 + b[0].length / 100);   // a word card used in the line
    }
  }
  return { same, related: same ? null : related };
}
