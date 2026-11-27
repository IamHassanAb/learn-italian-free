import { h, inline, speakBtn, mount, toast } from "../ui.js";
import { localDate, hashStr } from "../lib/util.js";
import { buildQueue, moreQueue, replacement, tally, rate, previewDays, introduce, know, unknow, restore, isNew, isLearned, isPractical, chosenDecks, fromLog, CAP } from "../lib/srs.js";
import { useCloze } from "../lib/cloze.js";
import { metLine } from "../lib/cards.js";
import { proverbCard } from "./proverb.js";

const label = (d) => (d === null ? "learned" : d === 1 ? "1 day" : `${d} days`);          // number and unit stay on one line
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const LEARNED_SHOWN = 100;

export function reviewView(ctx) {
  const { store } = ctx, root = h("div", { class: "stack" });
  const today = localDate();
  let session = null, learnedOpen = false;

  const decks = () => ctx.decks();
  const deckIds = () => decks().map((d) => d.id);
  const enabled = () => chosenDecks(store.state.settings.decks, deckIds());
  const cap = () => store.state.settings.perDay || CAP;
  const dayQueue = () => buildQueue(ctx.cards(), store.state.cards, today, { cap: cap(), decks: enabled() });
  const extraQueue = () => moreQueue(ctx.cards(), store.state.cards, today, { decks: enabled() });
  const bodyClass = (on) => document.body.classList.toggle("session", on);
  const say = (text) => { if (store.state.settings.autoSpeak !== false) ctx.speech.speak(text, store.state.settings.rate); };

  // The day's places: filled for cards already done, outlined for the ones still to come. Never shows what is waiting beyond today.
  function places(pending, now) {
    const states = store.state.cards, counted = (c) => { const s = states[c.id]; return s && s.last === today && s.reps > 0; };
    const used = tally(states, today).used, done = Math.max(0, used - pending.filter(counted).length);
    const cells = Array(done).fill("done").concat(pending.map((c) => `${isNew(states[c.id]) ? (fromLog(c) ? "log" : "course") : "review"}${now && c.id === now.id ? " now" : ""}`));
    while (cells.length < cap()) cells.push("");
    return h("div", { class: "places", role: "img", "aria-label": `${used} of ${cap()} cards today` }, cells.map((c) => h("i", { class: c })));
  }

  function setup() {
    document.onkeydown = null; session = null; bodyClass(false);
    const q = dayQueue(), extra = extraQueue(), on = enabled(), all = deckIds();
    // Keep "gaps" in a saved choice even before the first logged line exists, so later lines are not left out.
    const choose = (ids) => { store.setting("decks", ids); setup(); };
    const practical = [...new Set([...all.filter(isPractical), "gaps"])];
    const isChoice = (ids) => ids.filter((id) => all.includes(id)).length === on.size && ids.every((id) => !all.includes(id) || on.has(id));
    const preset = (text, pressed, ids) => h("button", { class: "chip", type: "button", "aria-pressed": String(pressed), onClick: () => choose(ids) }, text);
    const chips = decks().map((d) => h("button", { class: "chip", type: "button", "aria-pressed": String(on.has(d.id)), onClick: () => {
      const next = enabled(); if (!all.includes("gaps") && !store.state.settings.decks) next.add("gaps");
      next.has(d.id) ? next.delete(d.id) : next.add(d.id); choose([...next]); } }, `${d.title} · ${d.count}`));
    const learned = ctx.cards().filter((c) => isLearned(store.card(c.id))).sort((a, b) => (store.card(b.id).last || "").localeCompare(store.card(a.id).last || ""));
    mount(root,
      h("div", null, h("p", { class: "eyebrow" }, "Review"), h("h1", null, "Flashcards")),
      h("section", { class: "card stack", id: "today-cards" },
        h("div", { class: "row between" }, h("h2", null, "Today"), h("span", { class: "chip static" }, q.used > q.cap ? `${q.used} cards ✓` : `${q.used} of ${q.cap} cards`)),
        places(q.queue),
        q.queue.length ? h("button", { class: "btn warm", type: "button", onClick: () => start(q.queue, false) }, `Start · ${plural(q.queue.length, "card")}`)
          : !on.size ? h("p", null, "No decks are selected. Choose some below.")
          : [h("p", { class: "ok" }, q.used ? "Done for today ✓" : "Nothing to review in these decks today."), extra.length ? h("button", { class: "btn", type: "button", onClick: () => start(extra, true) }, "5 more") : null]),
      h("section", { class: "card stack" }, h("h2", null, "Decks"),
        h("div", { class: "row", role: "group", "aria-label": "Deck presets" }, preset("All", !store.state.settings.decks || isChoice(all), null), preset("Practical", !!store.state.settings.decks && isChoice(practical), practical), preset("None", !on.size, [])),
        h("p", { class: "muted small" }, "Practical is the phrasebook, role-play, speaking and your log. Tap a deck to include or leave it out. New course cards come in course order."),
        h("div", { class: "row" }, chips)),
      learned.length ? h("details", { id: "learned", open: learnedOpen, onToggle: (e) => { learnedOpen = e.target.open; } }, h("summary", null, `Learned cards (${learned.length})`),
        h("p", { class: "muted small" }, "These have left your daily cards. A card you bring back returns tomorrow."),
        learned.slice(0, LEARNED_SHOWN).map((c) => h("div", { class: "row between" }, h("span", null, c.it, h("span", { class: "muted small" }, ` · ${c.en}`)),
          h("button", { class: "btn small", type: "button", "aria-label": `Bring back ${c.it}`, onClick: () => { store.setCard(c.id, restore(store.card(c.id), today)); toast("It returns tomorrow."); setup(); } }, "Bring back")))) : null,
      h("p", { class: "muted small" }, "Say the Italian out loud before you reveal it."));
  }

  function front(card) {
    const dir = store.state.settings.direction;
    return dir === "it-en" || (dir === "mixed" && hashStr(card.id + today) % 2 === 0);
  }

  function start(queue, extra) { bodyClass(true); session = { queue: queue.slice(), extra, revealed: false, undo: null, facts: { asked: 0, got: 0, back: 0, met: 0, learned: 0 } }; show(); }

  // "I know it" can be taken back from the very next screen.
  function undoLine() {
    const u = session.undo; if (!u) return null;
    return h("p", { class: "small", role: "status" }, "Marked as known: ", h("em", null, u.card.it), " ", h("button", { class: "btn ghost small", type: "button", onClick: () => {
      store.setCard(u.card.id, unknow(today));
      session.queue = [u.card, ...session.queue.filter((c) => !u.added || c.id !== u.added.id)];
      session.undo = null; session.revealed = false; bodyClass(true); show(); } }, "Undo"));
  }

  const done = () => { session.queue.shift(); session.revealed = false; session.undo = null; };
  const header = (card, fresh) => [
    h("div", { class: "row between" }, h("p", { class: "eyebrow" }, `${card.deckTitle}${fresh ? " · new" : ""}`), h("button", { class: "btn ghost small", type: "button", onClick: setup }, "End")),
    session.extra ? h("p", { class: "muted small" }, `Extra round · ${plural(session.queue.length, "card")} left`) : [h("p", { class: "muted small" }, `${tally(store.state.cards, today).used} of ${cap()} cards today`), places(session.queue, card)],
    undoLine()];
  const own = (card) => (card.mine && card.mine.length ? h("p", { class: "muted" }, "Your sentence: ", h("em", null, card.mine[card.mine.length - 1].text), card.mine[card.mine.length - 1].checked ? " ✓" : "") : null);

  // A line from your log that was added to this card: where you met it. Several take turns.
  const met = (card, st) => {
    const m = metLine(card, st); if (!m) return null;
    return h("div", { class: "row met" }, h("span", { class: "muted" }, "You met it: ", h("em", null, m.it), m.ctx ? ` · ${m.ctx}` : ""), speakBtn(ctx, m.it));
  };

  function show() {
    if (!session.queue.length) return finish();
    const card = session.queue[0], st = store.card(card.id);
    return isNew(st) ? showNew(card, st) : showReview(card, st);
  }

  // A new card is shown with its meaning first and asked for from the next day.
  function showNew(card, st) {
    const got = () => { store.setCard(card.id, introduce(st, today)); store.addReviewed(today, 1, 1); session.facts.met++; done(); show(); };
    const knowIt = () => {
      store.setCard(card.id, know(today)); done();
      const added = replacement(ctx.cards(), store.state.cards, today, new Set(session.queue.map((c) => c.id)), { decks: enabled() });
      if (added) session.queue.unshift(added);
      session.undo = { card, added }; show();
    };
    document.onkeydown = (e) => {
      if (e.target.matches("input, textarea, select, button")) return;
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); got(); } else if (e.key === "k") knowIt();
    };
    mount(root, header(card, true),
      h("section", { class: "card stack", "aria-live": "polite", id: "new-card" },
        h("p", { class: "muted small" }, "New card. Listen and read."),
        h("div", { class: "row" }, h("div", { class: "flash" }, inline(card.it)), speakBtn(ctx, card.it)),
        h("div", { class: "flash answer" }, inline(card.en)),
        card.example ? h("p", { class: "muted" }, "e.g. ", inline(card.example)) : null,
        own(card), met(card, st)),
      h("div", { class: "actionbar" },
        h("button", { class: "btn secondary-action", type: "button", onClick: knowIt }, "I know it", h("span", { class: "kbd" }, "k")),
        h("button", { class: "btn primary primary-action", type: "button", onClick: got }, "Got it · back tomorrow", h("span", { class: "kbd" }, "space"))));
    say(card.it);
  }

  function showReview(card, st) {
    const itFirst = front(card), secondTry = st.last === today && st.reps > 0;
    const prompt = itFirst ? card.it : card.en, answer = itFirst ? card.en : card.it;
    // your own logged sentences are sometimes shown as fill-in-the-blank (the meaning is the hint)
    const cl = card.deck === "gaps" ? useCloze(store.state.settings.cloze || "sometimes", card.it, card.id + today) : null;
    const reveal = () => { session.revealed = true; show(); if (cl || !itFirst) say(card.it); };
    const grade = (g) => {
      const next = rate(st, g, today); store.setCard(card.id, next); store.addReviewed(today, 1, 0); done();
      const f = session.facts;
      if (!secondTry) { f.asked++; if (g !== "again") { f.got++; if (st.lapses) f.back++; } }     // first answer today only
      if (isLearned(next)) f.learned++;
      if (g === "again" && next.due <= today) session.queue.push(card);     // one more try at the end of this round
      show();
    };
    document.onkeydown = (e) => {
      if (e.target.matches("input, textarea, select")) return;
      if (!session.revealed && (e.key === " " || e.key === "Enter")) { e.preventDefault(); reveal(); }
      else if (session.revealed) { if (e.key === "1") grade("again"); if (e.key === "2") grade("good"); if (e.key === "3") grade("easy"); }
    };
    mount(root, header(card, false),
      cl ? h("section", { class: "card stack", "aria-live": "polite" },
        h("p", { class: "muted small" }, "Fill the blank"),
        h("div", { class: "row" }, h("div", { class: "flash cloze" }, cl.before, session.revealed ? h("span", { class: "answer" }, cl.answer) : h("span", { class: "blank", role: "img", "aria-label": "blank" }, "_____"), cl.after), session.revealed ? speakBtn(ctx, card.it) : null),
        h("p", { class: "muted" }, card.en), session.revealed ? met(card, st) : null)
      : h("section", { class: "card stack", "aria-live": "polite" },
        h("p", { class: "muted small" }, itFirst ? "What does this mean?" : "Say it in Italian"),
        h("div", { class: "row" }, h("div", { class: "flash" }, inline(prompt)), itFirst ? speakBtn(ctx, card.it) : null),
        session.revealed ? [
          h("hr"),
          h("div", { class: "row" }, h("div", { class: "flash answer" }, inline(answer)), itFirst ? null : speakBtn(ctx, card.it)),
          card.example ? h("p", { class: "muted" }, "e.g. ", inline(card.example)) : null,
          own(card), met(card, st)] : null),
      secondTry ? h("p", { class: "muted small" }, "Second try. If you miss it again, it returns tomorrow.") : null,
      // fixed bar at the bottom of the screen: within thumb reach, and the main button sits on the side of your hand (Settings)
      session.revealed
        ? h("div", { class: "actionbar" },
            h("button", { class: "btn tertiary-action", type: "button", onClick: () => grade("again") }, "Again", h("span", { class: "kbd" }, "1")),
            h("button", { class: "btn primary primary-action", type: "button", onClick: () => grade("good") }, `Good · ${label(previewDays(st, "good"))}`, h("span", { class: "kbd" }, "2")),
            h("button", { class: "btn warm secondary-action", type: "button", onClick: () => grade("easy") }, `Easy · ${label(previewDays(st, "easy"))}`, h("span", { class: "kbd" }, "3")))
        : h("div", { class: "actionbar" }, h("button", { class: "btn primary primary-action", type: "button", onClick: reveal }, "Show answer ", h("span", { class: "kbd" }, "space"))));
  }

  // What really happened in this round, said plainly. Nothing is said about what went wrong.
  function factLines() {
    const f = session.facts;
    return [f.got ? `You recalled ${f.got} of ${f.asked} on the first try.` : null,
      f.back ? `Right first time today: ${plural(f.back, "card")} you have missed before.` : null,
      f.met ? `You met ${plural(f.met, "new card")}.` : null,
      f.learned ? `${plural(f.learned, "card")} moved to learned.` : null].filter(Boolean);
  }

  function finish() {
    document.onkeydown = null; bodyClass(true);                      // the buttons sit in the bar at the bottom
    const q = dayQueue(), extra = extraQueue(), facts = factLines();
    // the proverb is chosen once per finished round, so undoing or repainting does not change it
    session.proverb ||= proverbCard(ctx);
    mount(root,
      h("div", { class: "done-mark", "aria-hidden": "true" }, "✓"),
      h("div", null, h("p", { class: "eyebrow" }, "Review"), h("h1", null, session.extra ? "Extra round done" : q.queue.length ? "Round done" : "Done for today")),
      undoLine(),
      h("section", { class: "card stack" }, h("p", null, q.used > q.cap ? `${q.used} cards today: your ${q.cap} and ${q.used - q.cap} extra.` : `${q.used} of ${q.cap} cards today.`), places([]),
        facts.length ? h("ul", { id: "facts" }, facts.map((x) => h("li", null, x))) : null),
      session.proverb,
      h("div", { class: "actionbar" },
        q.queue.length ? h("button", { class: "btn secondary-action", type: "button", onClick: () => start(q.queue, false) }, `Continue · ${plural(q.queue.length, "card")}`)
          : extra.length ? h("button", { class: "btn secondary-action", type: "button", onClick: () => start(extra, true) }, "5 more") : null,
        h("a", { class: "btn primary primary-action", href: "#/today" }, "Done")));
  }

  setup();
  root.cleanup = () => { document.onkeydown = null; bodyClass(false); };
  return root;
}
