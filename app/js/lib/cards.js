import { isNew } from "./srs.js";

// The flashcards: the course cards plus your own log lines. A line attached to a card (g.to) makes no card of its
// own: it is listed on that card, in `met`, and shown on its back. If that card is gone, the line is a card again.
export function allCards(course, gaps) {
  const hosts = new Set(course.map((c) => c.id).concat(gaps.filter((g) => !g.to).map((g) => g.id)));
  const attached = (g) => !!g.to && g.to !== g.id && hosts.has(g.to);
  const met = new Map();
  for (const g of gaps) if (attached(g)) met.set(g.to, [g, ...(met.get(g.to) || [])]);      // the log is newest first; show oldest first
  const own = gaps.filter((g) => !attached(g)).map((g) => ({ id: g.id, deck: "gaps", deckTitle: "Your gaps", it: g.it, en: g.en, mine: g.mine, at: g.created }));
  return course.concat(own).map((c) => (met.has(c.id) ? { ...c, met: met.get(c.id), at: c.at || met.get(c.id)[0].created } : c));
}
// Which attached line to show this time: they take turns as the card is answered.
export const metLine = (card, state) => (card.met && card.met.length ? card.met[((state && state.reps) || 0) % card.met.length] : null);
// The order in which to look for a match: cards you have met, then cards in your chosen decks, then the rest. When the
// same card is written twice, a line is then offered to the copy you will actually see.
export function preferSeen(cards, states, decks) {
  const rank = (c) => (!isNew(states[c.id]) ? 0 : !decks || decks.has(c.deck) ? 1 : 2);
  return [...cards].sort((a, b) => rank(a) - rank(b));
}
