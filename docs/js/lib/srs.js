// The daily card rule: a short Leitner path and a small, finishable day. Pure functions, unit-tested.
// A card's state is {box, due, reps, lapses, last}. A card with no state, or never answered, is new.
// Each success moves a card up a box and it then waits LADDER[box] days. A success from the top box makes it "learned":
// it leaves the rotation. A miss steps back two boxes. Everything the day needs is read from the card states, so it is
// the same on every synced device.
import { addDays } from "./util.js";
import { twinKey } from "./match.js";

export const LADDER = [0, 1, 4, 14, 45, 180];
export const TOP = LADDER.length - 1;
export const LEARNED_BOX = LADDER.length;     // 6: still inside the database's 0..7
export const LEARNED_DUE = "9999-12-31";      // never due, which also keeps an older copy of the app from showing it
export const CAP = 10;                        // different cards in a day
export const CAP_CHOICES = [5, 10, 15, 20];
export const NEW_PER_DAY = 4;                 // most new cards in a day, only when there is room
export const EXTRA = 5;                       // size of a "5 more" round
export const EXTRA_NEW = 2;                   // new cards an extra round brings when nothing is waiting

export const isLearned = (s) => !!s && s.due === LEARNED_DUE;
export const isNew = (s) => !s || (s.reps === 0 && !isLearned(s));
export const isDue = (s, today) => !isNew(s) && s.due <= today;

// A new card is shown with its answer first, and asked for from the next day.
export const introduce = (state, today) => ({ lapses: 0, ...(state || {}), box: 1, due: addDays(today, LADDER[1]), reps: 1, last: today });
// "I know it": learned straight away. reps 0 records that it was never practised, so it takes no place in the day.
export const know = (today) => ({ box: LEARNED_BOX, due: LEARNED_DUE, reps: 0, lapses: 0, last: today });
// Take back an "I know it": the card is new again.
export const unknow = (today) => ({ box: 0, due: today, reps: 0, lapses: 0, last: today });
// Bring a learned card back: it returns tomorrow. reps goes up so this change wins over the older copy on another device.
export const restore = (state, today) => ({ lapses: 0, ...state, box: state.reps ? TOP - 1 : 1, due: addDays(today, 1), reps: (state.reps || 0) + 1, last: today });

const nextBox = (box, grade) => (box >= TOP ? LEARNED_BOX : Math.min(box + (grade === "easy" ? 2 : 1), TOP));

export function rate(state, grade, today) {
  const s = { box: 0, due: today, reps: 0, lapses: 0, ...(state || {}) };
  const missedToday = s.reps > 0 && s.last === today && s.due <= today;
  s.reps += 1; s.last = today;
  if (grade === "again") {
    s.lapses += 1;
    if (missedToday) s.due = addDays(today, 1);                 // missed twice today: leave it for tomorrow
    else { s.box = Math.max(0, s.box - 2); s.due = today; }     // one repeat later in the same session
  } else {
    s.box = nextBox(s.box, grade);
    s.due = s.box === LEARNED_BOX ? LEARNED_DUE : addDays(today, LADDER[s.box]);
  }
  return s;
}
// Days until the card comes back after this answer; null means it becomes learned.
export function previewDays(state, grade) {
  if (grade === "again") return 0;
  const box = nextBox(state ? state.box : 0, grade);
  return box === LEARNED_BOX ? null : LADDER[box];
}

// You could not say it in real life: the card comes back now, two boxes lower (a learned card returns too).
// reps goes up so this change wins over the older copy on another device. A card never met needs nothing.
export const stepBack = (state, today) => (isNew(state) ? null : { ...state, box: Math.max(0, state.box - 2), due: today, reps: (state.reps || 0) + 1 });

const introducedOn = (s, today) => !!s && s.last === today && s.reps === 1 && s.due > today && !isLearned(s);
// Cards that come from your log: your own lines, and course cards you attached a line to.
export const fromLog = (c) => c.deck === "gaps" || !!c.met;

// What has already happened today. A card answered today takes one of the day's places, however often it was answered.
export function tally(states, today) {
  let used = 0, introduced = 0;
  for (const s of Object.values(states)) {
    if (s.last !== today || s.reps === 0) continue;             // "I know it" (reps 0) takes no place
    used++;
    if (introducedOn(s, today)) introduced++;
  }
  return { used, introduced };
}

const dayNumber = (d) => Date.parse(`${d}T00:00:00Z`) / 86400000;
// How overdue a card is compared with the wait it had: a 1-day card three days late is more urgent than a 45-day card three days late.
export const urgency = (s, today) => (dayNumber(today) - dayNumber(s.due) + 1) / Math.max(1, LADDER[Math.min(s.box, TOP)]);

// The cards that could be shown now, split by kind. decks: a Set of deck ids, or null for all.
function candidates(cards, states, today, decks) {
  const pool = decks ? cards.filter((c) => decks.has(c.deck)) : cards;
  const repeat = [], waiting = [], logNew = [], courseNew = [];
  // a course card written twice (in two decks) is only met once; your own log lines are never skipped
  const met = new Set(cards.filter((c) => c.deck !== "gaps" && c.it && !isNew(states[c.id])).map((c) => twinKey(c.it)));
  for (const c of pool) {
    const s = states[c.id];
    if (isNew(s)) {
      if (fromLog(c)) logNew.push(c);
      else { const k = c.it ? twinKey(c.it) : null; if (!k) courseNew.push(c); else if (!met.has(k)) { met.add(k); courseNew.push(c); } }
    }
    else if (s.due <= today) (s.last === today ? repeat : waiting).push(c);        // repeat: missed earlier today, still to do
  }
  waiting.sort((a, b) => urgency(states[b.id], today) - urgency(states[a.id], today) || states[a.id].due.localeCompare(states[b.id].due));
  logNew.reverse().sort((a, b) => (a.at || "").localeCompare(b.at || ""));       // the oldest unmet line goes first (the log lists newest first)
  return { repeat, waiting, logNew, courseNew };
}

// End on the easiest card: move the one in the highest box to the end.
export function easiestLast(list, states) {
  const box = (c) => (isNew(states[c.id]) ? -1 : states[c.id].box);
  let k = -1;
  list.forEach((c, i) => { if (box(c) >= 0 && (k < 0 || box(c) >= box(list[k]))) k = i; });
  return k < 0 ? list : [...list.slice(0, k), ...list.slice(k + 1), list[k]];
}

// Today's remaining cards. At most `cap` different cards a day: repeats of missed cards, then waiting reviews, and new
// cards only in the places left. One place is kept for a new log line even when reviews are waiting.
export function buildQueue(cards, states, today, { cap = CAP, newMax = NEW_PER_DAY, decks = null } = {}) {
  const { repeat, waiting, logNew, courseNew } = candidates(cards, states, today, decks);
  const t = tally(states, today);
  const room = Math.max(0, cap - t.used), allow = Math.max(0, newMax - t.introduced);
  const logMet = cards.some((c) => fromLog(c) && introducedOn(states[c.id], today));
  const reserved = room > 0 && allow > 0 && !logMet && logNew.length ? 1 : 0;
  const reviews = waiting.slice(0, room - reserved);
  const fresh = [...logNew, ...courseNew].slice(0, Math.min(room - reviews.length, allow));
  return { reviews, fresh, queue: [...repeat, ...fresh, ...easiestLast(reviews, states)], used: t.used, cap };
}

// A "5 more" round after the day is done: waiting reviews, or a couple of new cards when nothing is waiting,
// so that a keen day does not create a heavy week.
export function moreQueue(cards, states, today, { decks = null, size = EXTRA } = {}) {
  const { repeat, waiting, logNew, courseNew } = candidates(cards, states, today, decks);
  const reviews = waiting.slice(0, size);
  const fresh = reviews.length ? [] : [...logNew, ...courseNew].slice(0, EXTRA_NEW);
  return [...repeat, ...fresh, ...easiestLast(reviews, states)];
}

// The decks of daily life: phrasebook, role-play, speaking and your own log.
export const isPractical = (id) => id.startsWith("pb-") || id.startsWith("scenario-") || id === "step4-speaking" || id === "gaps";
// The saved deck choice as a set. Nothing saved means every deck, including ones that appear later.
export const chosenDecks = (saved, allIds) => new Set(saved || allIds);

// After "I know it": the next new card to take its place, or null.
export function replacement(cards, states, today, skip, { decks = null } = {}) {
  const { logNew, courseNew } = candidates(cards, states, today, decks);
  return [...logNew, ...courseNew].find((c) => !skip.has(c.id)) || null;
}
