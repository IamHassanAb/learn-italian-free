// The daily reminder on this phone: subscribe it, tell your Supabase project when to remind it, test it, switch it off.
// The project does the sending (supabase/functions/reminder). The browser parts are passed in, so this is unit-tested.
export const DEFAULT_TIME = "21:00";
const TABLE = "rest/v1/italiano_push_subscriptions";
const FUNCTION = "functions/v1/reminder";
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const supported = (win) => !!(win.navigator.serviceWorker && win.PushManager && win.Notification);
export const keyBytes = (text) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const sameBytes = (a, b) => !!a && a.byteLength === b.length && new Uint8Array(a).every((x, i) => x === b[i]);
const fail = (message) => { throw new Error(message); };

// Turn what went wrong into what to do about it.
export function explain(e) {
  if (e.code === "PGRST205" || e.code === "42P01") return "Your Supabase project needs the newest tables: run supabase/schema.sql in its SQL editor.";
  if (e.where === "function" && (e.status === 404 || e.status === undefined)) return "Could not reach the reminder function. Check you are online and that it is deployed in your project (supabase/REMINDER.md).";
  if (e.where === "function" && e.status === 401) return "The reminder function refused the request. In its settings, turn JWT verification off, then sign in again.";
  return e.message || "Something went wrong.";
}

export function createReminder({ win, sync, store, zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Rome" }) {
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
      if (!TIME.test(time)) fail("Choose a time.");
      const sub = await subscribe();
      await send(sub.endpoint, time);
      keep({ on: true, time, endpoint: sub.endpoint });
    },
    async setTime(time) {
      if (!TIME.test(time)) fail("Choose a time.");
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
