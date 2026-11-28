// The reminder switch on the phone, with a pretend browser and a pretend project.
import test from "node:test";
import assert from "node:assert/strict";
import { createReminder, supported, keyBytes, explain, whatNext, DEFAULT_TIME, LATEST_TIME } from "../js/lib/push.js";
import { createStore } from "../js/lib/store.js";
import { isDue, localNow } from "../../supabase/functions/reminder/index.ts";

const KEY = Buffer.from(Array.from({ length: 65 }, (_, i) => i)).toString("base64url");

function browser({ permission = "granted" } = {}) {
  const log = [];
  let sub = null, n = 0, answer = permission;
  const manager = {
    getSubscription: async () => sub,
    subscribe: async (o) => { assert.equal(o.userVisibleOnly, true); const endpoint = `https://fcm.googleapis.com/fcm/send/${++n}`; sub = { endpoint, options: { applicationServerKey: o.applicationServerKey.buffer }, unsubscribe: async () => { log.push("unsubscribe " + endpoint); sub = null; return true; } }; return sub; },
  };
  const win = { navigator: { serviceWorker: { ready: Promise.resolve({ pushManager: manager }) } }, PushManager: {}, Notification: { get permission() { return answer; }, requestPermission: async () => { log.push("ask"); return answer; } } };
  return { win, log, drop: () => { sub = null; }, set: (p) => { answer = p; } };
}
function project({ signedIn = true, fail = {}, key = KEY } = {}) {
  const calls = [];
  const sync = {
    info: () => ({ enabled: true, signedIn }), userId: () => "u1",
    request: async (method, path, body, headers) => {
      calls.push({ method, path, body, headers });
      if (fail[method]) throw fail[method];
      if (path === "functions/v1/reminder") return method === "GET" ? { publicKey: typeof key === "function" ? key() : key } : { checked: 1, sent: 1 };
      return null;
    },
  };
  return { sync, calls };
}
const mem = () => { const m = new Map(); return createStore({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }); };
const make = (b = browser(), p = project(), store = mem()) => ({ b, p, store, r: createReminder({ win: b.win, sync: p.sync, store, zone: () => "Europe/Rome" }) });

test("it starts off, at nine in the evening, and the choice stays on this phone", async () => {
  const { r, store } = make();
  assert.deepEqual(r.state(), { on: false, time: DEFAULT_TIME }); assert.equal(DEFAULT_TIME, "21:00");
  await r.turnOn("21:00"); assert.equal(store.hasDirty(), false, "never part of the sync");
});

test("turning it on asks permission first, subscribes the phone and saves it in the project", async () => {
  const { r, b, p } = make();
  await r.turnOn("20:30");
  assert.equal(b.log[0], "ask");
  const post = p.calls.find((c) => c.method === "POST");
  assert.equal(post.path, "rest/v1/italiano_push_subscriptions?on_conflict=user_id,endpoint"); assert.match(post.headers.Prefer, /merge-duplicates/);
  assert.deepEqual({ ...post.body[0], updated_at: 1 }, { user_id: "u1", endpoint: "https://fcm.googleapis.com/fcm/send/1", remind_at: "20:30", timezone: "Europe/Rome", enabled: true, updated_at: 1 });
  assert.deepEqual([r.state().on, r.state().time], [true, "20:30"]);
});

test("refused permission, no sign-in or a bad time change nothing", async () => {
  for (const [world, time, says] of [[make(browser({ permission: "denied" })), "21:00", /blocked/], [make(browser(), project({ signedIn: false })), "21:00", /Sign in/], [make(), "", /time/]]) {
    await assert.rejects(world.r.turnOn(time), says); assert.equal(world.r.state().on, false); assert.equal(world.p.calls.filter((c) => c.method === "POST").length, 0);
  }
  assert.equal(supported({ navigator: {} }), false);
});

test("changing the time updates the saved row; while off it is only remembered", async () => {
  const off = make(); await off.r.setTime("07:45"); assert.equal(off.p.calls.length, 0); assert.equal(off.r.state().time, "07:45");
  const { r, p } = make(); await r.turnOn("21:00"); await r.setTime("08:15");
  assert.equal(p.calls.filter((c) => c.method === "POST").at(-1).body[0].remind_at, "08:15");
});

test("turning it off removes the row and unsubscribes, even if the project cannot be reached", async () => {
  const a = make(); await a.r.turnOn("21:00");
  assert.equal(await a.r.turnOff(), true);
  assert.equal(a.p.calls.at(-1).method, "DELETE"); assert.match(a.p.calls.at(-1).path, /endpoint=eq\.https%3A%2F%2Ffcm/); assert.ok(a.b.log.some((l) => l.startsWith("unsubscribe"))); assert.equal(a.r.state().on, false);
  const down = make(browser(), project({ fail: { DELETE: new TypeError("offline") } })); await down.r.turnOn("21:00");
  assert.equal(await down.r.turnOff(), false); assert.equal(down.r.state().on, false);
});

test("a test reports success or what to do", async () => {
  const { r } = make(); await r.turnOn("21:00"); assert.equal(await r.test(), 1);
  const none = make(); none.p.sync.request = async () => ({ checked: 0, sent: 0 }); await assert.rejects(none.r.test(), /no phone saved/);
});

test("on start, a changed push address or changed keys are saved again", async () => {
  const a = make(); await a.r.turnOn("21:00"); assert.equal(await a.r.refresh(), false, "nothing changed");
  a.b.drop(); assert.equal(await a.r.refresh(), true); assert.equal(a.r.state().endpoint, "https://fcm.googleapis.com/fcm/send/2");
  let key = KEY; const k = make(browser(), project({ key: () => key })); await k.r.turnOn("21:00");
  key = Buffer.from(Array(65).fill(7)).toString("base64url"); assert.equal(await k.r.refresh(), true); assert.ok(k.b.log.includes("unsubscribe https://fcm.googleapis.com/fcm/send/1"));
  const off = make(); assert.equal(await off.r.refresh(), false);
  const blocked = make(); await blocked.r.turnOn("21:00"); blocked.b.set("denied"); blocked.b.drop(); assert.equal(await blocked.r.refresh(), false);
});

test("problems are explained in plain words", () => {
  assert.match(explain({ code: "PGRST205" }), /schema\.sql/);
  assert.match(explain({ where: "function", status: 404 }), /REMINDER\.md/);
  assert.match(explain({ where: "function", status: 401 }), /JWT verification off/);
  assert.equal(explain({ message: "Choose a time." }), "Choose a time.");
  assert.deepEqual([...keyBytes("AQID")], [1, 2, 3]);
});

// ---------- what happens next
const italy = (day, time) => Date.parse(`${day}T${time}:00+01:00`);       // winter time
const saved = (extra = {}) => ({ remind_at: "21:00", timezone: "Europe/Rome", enabled: true, last_sent_on: null, updated_at: "2026-11-20T10:00:00Z", ...extra });
const says = (row, time, practised = false) => whatNext(row, italy("2026-12-01", time), () => practised);

test("before the time it says when today, rounded up to the quarter hour", () => {
  assert.match(says(saved(), "18:00").text, /today at about 21:00, unless you practise first/);
  const odd = says(saved({ remind_at: "20:49" }), "20:45").text;
  assert.match(odd, /today at about 21:00/); assert.match(odd, /quarter hour/);
});

test("once sent, a new time waits for tomorrow, and practising skips today", () => {
  const sent = says(saved({ remind_at: "23:00", last_sent_on: "2026-12-01" }), "21:30");
  assert.match(sent.text, /has been sent/); assert.match(sent.text, /tomorrow at about 23:00/); assert.equal(!!sent.bad, false);
  const done = says(saved(), "18:00", true).text; assert.match(done, /practised today/); assert.match(done, /tomorrow at about 21:00/);
  assert.match(says(saved({ last_sent_on: "2026-11-30" }), "18:00").text, /today at about 21:00/, "yesterday's does not count");
});

test("inside the two hours it names the next run; afterwards it says it was missed", () => {
  assert.match(says(saved(), "21:00").text, /Due now.*21:15/); assert.match(says(saved(), "22:40").text, /Due now.*22:45/);
  const late = says(saved(), "22:50"); assert.match(late.text, /No reminder was sent today/); assert.match(late.text, /check the daily schedule/); assert.equal(late.bad, true);
  const turnedOnLate = says(saved({ updated_at: "2026-12-01T22:10:00Z" }), "23:30");
  assert.match(turnedOnLate.text, /have passed/); assert.doesNotMatch(turnedOnLate.text, /schedule/); assert.equal(turnedOnLate.bad, false);
});

test("a missing entry or an impossible time is pointed out", () => {
  for (const row of [null, undefined, saved({ enabled: false })]) assert.match(whatNext(row, italy("2026-12-01", "18:00"), () => false).text, /no entry for this phone/);
  assert.match(says(saved({ remind_at: "23:50" }), "18:00").text, /23:45 or earlier/);
});

test("'due now' appears exactly when the reminder function still has a run that will send", () => {
  for (const remind_at of ["00:00", "07:10", "20:49", "21:00", "23:45"]) for (let minute = 0; minute < 1440; minute++) {
    const now = italy("2026-12-01", `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`);
    const row = saved({ remind_at }), runs = [];
    for (let run = (Math.floor(minute / 15) + 1) * 15; run < 1440; run += 15) if (isDue(row, localNow(row.timezone, now + (run - minute) * 60000))) runs.push(run);
    const [h, m] = remind_at.split(":").map(Number), started = minute >= h * 60 + m;
    assert.equal(/Due now/.test(whatNext(row, now, () => false).text), started && runs.length > 0, `${remind_at} at minute ${minute}`);
  }
});

test("a time too late to ever be sent is refused", async () => {
  const { r, p } = make(); assert.equal(LATEST_TIME, "23:45");
  await assert.rejects(r.turnOn("23:50"), /23:45 or earlier/); await assert.rejects(r.setTime("23:46"), /23:45 or earlier/); assert.equal(p.calls.filter((c) => c.method === "POST").length, 0);
  await r.turnOn("23:45"); assert.equal(r.state().on, true);
});

test("it reads this phone's own entry, and uses the day's study to explain it", async () => {
  const store = mem(), p = project(), b = browser();
  const r = createReminder({ win: b.win, sync: p.sync, store, zone: () => "Europe/Rome", now: () => italy("2026-12-01", "18:00") });
  assert.equal(await r.next(), null, "off: nothing to ask"); assert.equal(p.calls.length, 0);
  await r.turnOn("21:00");
  const ask = p.sync.request; p.sync.request = async (method, path, ...rest) => { const got = await ask(method, path, ...rest); return method === "GET" && path.startsWith("rest/") ? [saved()] : got; };
  assert.match((await r.next()).text, /today at about 21:00/);
  assert.match(p.calls.at(-1).path, /endpoint=eq\.https%3A%2F%2Ffcm.*&select=remind_at,timezone,last_sent_on,enabled,updated_at$/);
  store.addReviewed("2026-12-01", 4, 0); assert.match((await r.next()).text, /today at about/);
  store.addReviewed("2026-12-01", 1, 0); assert.match((await r.next()).text, /practised today/);
});
