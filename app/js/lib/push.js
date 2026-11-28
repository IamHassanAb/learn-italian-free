// The daily reminder on this phone: subscribe it, tell your Supabase project when to remind it, test it, switch it off.
// The project does the sending (supabase/functions/reminder). The browser parts are passed in, so this is unit-tested.
export const DEFAULT_TIME = "21:00";
export const LATEST_TIME = "23:45";     // a later time meets no scheduled run before midnight
const WINDOW_MINUTES = 120;             // the reminder function sends from your time until two hours after it
const EVERY_MINUTES = 15;               // how often the schedule runs (supabase/reminder-cron.sql)
const TABLE = "rest/v1/italiano_push_subscriptions";
const FUNCTION = "functions/v1/reminder";
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const TOO_LATE = `Choose ${LATEST_TIME} or earlier: reminders go out on the quarter hour, before midnight.`;

export const supported = (win) => !!(win.navigator.serviceWorker && win.PushManager && win.Notification);
export const keyBytes = (text) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const sameBytes = (a, b) => !!a && a.byteLength === b.length && new Uint8Array(a).every((x, i) => x === b[i]);
const fail = (message) => { throw new Error(message); };
const checkTime = (time) => { if (!TIME.test(time)) fail("Choose a time."); if (time > LATEST_TIME) fail(TOO_LATE); };

// Turn what went wrong into what to do about it.
export function explain(e) {
  if (e.code === "PGRST205" || e.code === "42P01") return "Your Supabase project needs the newest tables: run supabase/schema.sql in its SQL editor.";
  if (e.where === "function" && (e.status === 404 || e.status === undefined)) return "Could not reach the reminder function. Check you are online and that it is deployed in your project (supabase/REMINDER.md).";
  if (e.where === "function" && e.status === 401) return "The reminder function refused the request. In its settings, turn JWT verification off, then sign in again.";
  return e.message || "Something went wrong.";
}

// The date and the minutes after midnight in a time zone (the same reading the reminder function makes).
function clockIn(timeZone, at) {
  const format = (tz) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  let f;
  try { f = format(timeZone); } catch { f = format("Europe/Rome"); }
  const p = Object.fromEntries(f.formatToParts(new Date(at)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}
const clock = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

// What happens next for this phone, in words, from its saved row. It follows the rules of the reminder function
// (supabase/functions/reminder): due from your time for two hours, once a day, not after you have practised.
// practisedOn(date) says whether that day already counts. -> {text, bad}
export function whatNext(row, now, practisedOn) {
  if (!row || !row.enabled) return { text: "Your project has no entry for this phone. Turn the reminder off and on.", bad: true };
  const [h, m] = String(row.remind_at).split(":").map(Number), at = h * 60 + m;
  const first = Math.ceil(at / EVERY_MINUTES) * EVERY_MINUTES;       // the first scheduled run at or after your time
  if (first >= 24 * 60) return { text: TOO_LATE, bad: true };
  const here = clockIn(row.timezone, now);
  const rounded = first === at ? "" : " Reminders go out on the quarter hour.";
  const tomorrow = `Next: tomorrow at about ${clock(first)}, unless you have practised by then.${rounded}`;
  if (row.last_sent_on === here.date) return { text: `Today's reminder has been sent. If you did not see it, check this phone's notification settings. ${tomorrow}` };
  if (practisedOn(here.date)) return { text: `You have practised today, so no reminder today. ${tomorrow}` };
  if (here.minutes < at) return { text: `Next: today at about ${clock(first)}, unless you practise first.${rounded}` };
  const run = (Math.floor(here.minutes / EVERY_MINUTES) + 1) * EVERY_MINUTES;
  if (run < Math.min(at + WINDOW_MINUTES, 24 * 60)) return { text: `Due now: it should arrive at about ${clock(run)}.` };
  // Nothing went out. If the project already had this time when the two hours began, the schedule is the suspect.
  const since = row.updated_at ? clockIn(row.timezone, row.updated_at) : null;
  const missed = !!since && (since.date < here.date || since.minutes < at);
  const why = missed ? " If you did not practise on another device either, check the daily schedule (supabase/REMINDER.md)." : "";
  return { text: `No reminder was sent today: the two hours after ${row.remind_at} have passed.${why} ${tomorrow}`, bad: missed };
}

export function createReminder({ win, sync, store, zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Rome", now = () => Date.now() }) {
  const saved = () => store.state.settings.reminder || { on: false, time: DEFAULT_TIME };
  const keep = (patch) => store.setting("reminder", { ...saved(), ...patch });       // this phone only
  const ready = () => win.navigator.serviceWorker.ready;
  const current = async () => (await ready()).pushManager.getSubscription();
  const signedIn = () => { const i = sync.info(); return !!(i.enabled && i.signedIn); };

  async function publicKey() {
    try { const r = await sync.request("GET", FUNCTION); return (r && r.publicKey) || fail("The reminder function did not give a key. Check its secrets."); }
    catch (e) { e.where = "function"; throw e; }
  }
  async function subscribe() {
    const key = keyBytes(await publicKey()), manager = (await ready()).pushManager;
    let sub = await manager.getSubscription();
    if (sub && sub.options && sub.options.applicationServerKey && !sameBytes(sub.options.applicationServerKey, key)) { await sub.unsubscribe(); sub = null; }   // the keys were changed
    return sub || manager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  }
  async function send(endpoint, time) {
    await sync.request("POST", `${TABLE}?on_conflict=user_id,endpoint`, [{ user_id: sync.userId(), endpoint, remind_at: time, timezone: zone(), enabled: true, updated_at: new Date().toISOString() }], { Prefer: "resolution=merge-duplicates,return=minimal" });
  }
  const remove = (endpoint) => sync.request("DELETE", `${TABLE}?endpoint=eq.${encodeURIComponent(endpoint)}`);

  return {
    supported: () => supported(win),
    signedIn,
    state: saved,
    // Call straight from a tap: the permission question must come from one.
    async turnOn(time) {
      if (!supported(win)) fail("This browser cannot show reminders.");
      const permission = await win.Notification.requestPermission();
      if (permission !== "granted") fail("Notifications are blocked for this app. Allow them in your phone's settings for the app or browser, then try again.");
      if (!signedIn()) fail("Sign in to sync first: the reminder is sent from your own Supabase project.");
      checkTime(time);
      const sub = await subscribe();
      await send(sub.endpoint, time);
      keep({ on: true, time, endpoint: sub.endpoint });
    },
    async setTime(time) {
      checkTime(time);
      if (!saved().on) { keep({ time }); return; }
      const sub = await subscribe();
      await send(sub.endpoint, time);
      keep({ time, endpoint: sub.endpoint });
    },
    // Returns false when the project could not be told: the phone is still unsubscribed, and the project forgets it
    // the next time it tries to send.
    async turnOff() {
      const sub = supported(win) ? await current().catch(() => null) : null;
      const endpoint = (sub && sub.endpoint) || saved().endpoint;
      let told = true;
      if (endpoint) { try { await remove(endpoint); } catch { told = false; } }
      if (sub) await sub.unsubscribe().catch(() => {});
      keep({ on: false, endpoint: null });
      return told;
    },
    // Ask the project what it holds for this phone and say what will happen. null while the reminder is off.
    async next() {
      const s = saved();
      if (!s.on || !s.endpoint) return null;
      const rows = await sync.request("GET", `${TABLE}?endpoint=eq.${encodeURIComponent(s.endpoint)}&select=remind_at,timezone,last_sent_on,enabled,updated_at`);
      return whatNext(rows && rows[0], now(), (date) => store.activeOn(date));
    },
    async test() {
      let r;
      try { r = await sync.request("POST", FUNCTION, { action: "test" }); } catch (e) { e.where = "function"; throw e; }
      if (r && r.sent) return r.sent;
      return fail(r && r.checked ? "The push service did not accept the message. Turn the reminder off and on, then try again." : "Your project has no phone saved yet. Turn the reminder off and on.");
    },
    // Quietly on start: browsers can change a phone's push address, so make sure the project has the current one.
    async refresh() {
      const s = saved();
      if (!s.on || !supported(win) || !signedIn() || win.Notification.permission !== "granted") return false;
      const sub = await subscribe();
      if (sub.endpoint === s.endpoint) return false;
      if (s.endpoint) await remove(s.endpoint).catch(() => {});
      await send(sub.endpoint, s.time);
      keep({ endpoint: sub.endpoint });
      return true;
    },
  };
}
