// Saving a line to the log. First the app looks for the card the line belongs to: a clear match asks before saving,
// a related card is offered quietly afterwards. Nothing is ever attached without a tap.
import { h, speakBtn } from "../ui.js";
import { localDate } from "../lib/util.js";
import { findMatch } from "../lib/match.js";
import { stepBack, chosenDecks } from "../lib/srs.js";
import { preferSeen } from "../lib/cards.js";

const COULD_NOT_SAY = new Set(["wanted", "corrected"]);
export const SAVED = "Logged. It is now a flashcard.";

// entry: what store.addGap takes. slot: an element for the question or the follow-up. onSaved(panelShown) runs once it is stored.
export function logLine(ctx, entry, slot, onSaved) {
  const { store } = ctx;
  const cards = ctx.cards(), on = chosenDecks(store.state.settings.decks, ctx.decks().map((d) => d.id));
  const { same, related } = findMatch(entry.it, entry.en, preferSeen(cards, store.state.cards, on));
  const show = (...kids) => { slot.replaceChildren(h("section", { class: "card stack", id: "match", role: "status" }, ...kids)); if (slot.scrollIntoView) slot.scrollIntoView({ block: "nearest" }); };
  const cardLines = (card) => [h("div", { class: "row" }, h("strong", null, card.it), speakBtn(ctx, card.it)), h("p", { class: "muted" }, card.en)];

  // "I wanted to say" and "corrected" mean the words did not come in real life: the card returns sooner.
  const comeBack = (card) => {
    if (!COULD_NOT_SAY.has(entry.kind)) return false;
    const next = stepBack(store.card(card.id), localDate()); if (next) store.setCard(card.id, next);
    return !!next;
  };
  const added = (card, id) => {
    const sooner = comeBack(card);
    show(h("h2", null, "Added to this card ✓"), cardLines(card),
      h("p", { class: "small" }, "You met it: ", h("em", null, entry.it), entry.ctx ? ` · ${entry.ctx}` : ""),
      h("p", { class: "muted small" }, sooner ? "You could not say it, so the card comes back sooner." : "The card's schedule stays the same."),
      h("button", { class: "btn ghost small", type: "button", onClick: () => { store.updateGap(id, { to: undefined }); show(h("p", null, "Detached. It is now a flashcard of its own.")); onSaved(true); } }, "Make it its own card"));
  };

  if (same) {
    show(h("h2", null, "You already have this"), cardLines(same), h("p", { class: "muted small" }, `In ${same.deckTitle}. Your line: `, h("em", null, entry.it)),
      h("button", { class: "btn primary", type: "button", onClick: () => { const g = store.addGap({ ...entry, to: same.id }); added(same, g.id); onSaved(true); } }, "Add to this card"),
      h("div", { class: "row" },
        h("button", { class: "btn", type: "button", onClick: () => { store.addGap(entry); show(h("p", null, SAVED)); onSaved(true); } }, "Save as its own card"),
        h("button", { class: "btn ghost", type: "button", onClick: () => slot.replaceChildren() }, "Cancel")));
    return;
  }
  const g = store.addGap(entry);
  slot.replaceChildren();
  if (related) {
    show(h("h2", null, "Saved as a new card ✓"), h("p", { class: "muted small" }, "Also related:"), cardLines(related),
      h("button", { class: "btn small", type: "button", onClick: () => { store.updateGap(g.id, { to: related.id }); added(related, g.id); onSaved(true); } }, "Add to that card instead"));
  }
  onSaved(!!related);
}
