// Italiano ogni giorno: the daily reminder. One Supabase Edge Function, for YOUR project. Setup: supabase/REMINDER.md.
//
// Turn JWT verification OFF for this function: it checks every caller itself.
//   GET                          -> the public VAPID key (public by design), so the app can subscribe a phone
//   POST with x-cron-secret      -> the schedule: send to every phone whose time has come and who has not practised today
//   POST with the user's token and {"action":"test"} -> send one test to that user's own phones
// Secrets it needs: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, CRON_SECRET (made by tools/vapid-keys.mjs). Optional: VAPID_SUBJECT.
// A push carries no data at all: the app's service worker shows a fixed message. Nothing personal passes through the
// browser's push service.

export const WINDOW_MINUTES = 120; // a run this long after the chosen time still sends; later than that, it waits for tomorrow
const TABLE = "italiano_push_subscriptions";
const HOSTS = ["fcm.googleapis.com", "android.googleapis.com", "updates.push.services.mozilla.com"];
const HOST_ENDINGS = [".push.apple.com", ".notify.windows.com"];
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

// Only real browser push services are ever called, whatever a row in the table says.
export function allowedEndpoint(endpoint) {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && (HOSTS.includes(u.hostname) || HOST_ENDINGS.some((e) => u.hostname.endsWith(e)));
  } catch {
    return false;
  }
}

// The date and the minutes after midnight where the phone is.
export function localNow(timeZone, now) {
  const format = (tz) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  let f;
  try { f = format(timeZone); } catch { f = format("Europe/Rome"); }
  const p = Object.fromEntries(f.formatToParts(new Date(now)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

export function isDue(sub, local) {
  const [h, m] = String(sub.remind_at).split(":").map(Number), at = h * 60 + m;
  return !!sub.enabled && sub.last_sent_on !== local.date && local.minutes >= at && local.minutes < at + WINDOW_MINUTES;
}

// The same rule the app uses for the streak.
export const practised = (d) => !!d && (d.reviewed >= 5 || d.drills > 0 || d.retells > 0 || (d.blocks || []).length > 0);

const encode = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const decode = (text) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const utf8 = (s) => new TextEncoder().encode(s);

// The signature a push service asks for (VAPID, RFC 8292): a short-lived token signed with your private key.
export async function vapidHeader(endpoint, env, now) {
  const pub = decode(env.publicKey);
  const jwk = { kty: "EC", crv: "P-256", x: encode(pub.slice(1, 33)), y: encode(pub.slice(33, 65)), d: env.privateKey };
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const head = encode(utf8(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = encode(utf8(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: env.subject })));
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, utf8(`${head}.${body}`));
  return `vapid t=${head}.${body}.${encode(signature)}, k=${env.publicKey}`;
}

// -> "sent", "gone" (the phone unsubscribed: forget it), "refused" (not a push service) or "failed"
export async function sendPush(endpoint, env, fetchImpl, now) {
  if (!allowedEndpoint(endpoint)) return "refused";
  const res = await fetchImpl(endpoint, { method: "POST", headers: { Authorization: await vapidHeader(endpoint, env, now), TTL: String(WINDOW_MINUTES * 60), Urgency: "normal" } });
  if (res.status === 404 || res.status === 410) return "gone";
  return res.status >= 200 && res.status < 300 ? "sent" : "failed";
}

// New secret keys go in the apikey header only; the old service_role key is a token and goes in both.
const adminHeaders = (key) => ({ apikey: key, "Content-Type": "application/json", ...(key.startsWith("sb_") ? {} : { Authorization: `Bearer ${key}` }) });

async function db(env, fetchImpl, method, path, body) {
  const res = await fetchImpl(`${env.url}/rest/v1/${path}`, { method, headers: { ...adminHeaders(env.serviceKey), Prefer: "return=minimal" }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!res.ok) throw new Error(`Database request failed (${res.status})`);
  return method === "GET" ? res.json() : null;
}
const row = (sub) => `${TABLE}?user_id=eq.${encodeURIComponent(sub.user_id)}&endpoint=eq.${encodeURIComponent(sub.endpoint)}`;

async function deliver(sub, env, fetchImpl, now) {
  const result = await sendPush(sub.endpoint, env, fetchImpl, now);
  if (result === "gone") await db(env, fetchImpl, "DELETE", row(sub));
  return result;
}

export async function runSchedule(env, fetchImpl, now) {
  const subs = await db(env, fetchImpl, "GET", `${TABLE}?enabled=is.true&select=*`);
  const done = { checked: subs.length, sent: 0, practised: 0, gone: 0, refused: 0, failed: 0 };
  for (const sub of subs) {
    try { // one bad phone must not stop the others
      const local = localNow(sub.timezone, now);
      if (!isDue(sub, local)) continue;
      const [day] = await db(env, fetchImpl, "GET", `italiano_daily?user_id=eq.${encodeURIComponent(sub.user_id)}&day=eq.${local.date}&select=reviewed,drills,retells,blocks`);
      if (practised(day)) { done.practised++; continue; }
      const result = await deliver(sub, env, fetchImpl, now);
      done[result]++;
      if (result === "sent") await db(env, fetchImpl, "PATCH", row(sub), { last_sent_on: local.date });
    } catch {
      done.failed++;
    }
  }
  return done;
}

async function sendTest(userId, env, fetchImpl, now) {
  const subs = await db(env, fetchImpl, "GET", `${TABLE}?user_id=eq.${encodeURIComponent(userId)}&select=*`);
  const done = { checked: subs.length, sent: 0, gone: 0, refused: 0, failed: 0 };
  for (const sub of subs.slice(0, 5)) {
    try { done[await deliver(sub, env, fetchImpl, now)]++; } catch { done.failed++; }
  }
  return done;
}

const same = (a, b) => { let diff = a.length ^ b.length; for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1)); return diff === 0; };
const reply = (status, body) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

export async function handle(request, env, fetchImpl = fetch, now = Date.now()) {
  try {
    if (request.method === "OPTIONS") return reply(204, null);
    if (!env.publicKey || !env.privateKey) return reply(500, { error: "The VAPID keys are not set in this function's secrets." });
    if (request.method === "GET") return reply(200, { publicKey: env.publicKey });
    if (request.method !== "POST") return reply(405, { error: "Use GET or POST." });
    const secret = request.headers.get("x-cron-secret");
    if (secret !== null) {
      if (!env.cronSecret || !same(secret, env.cronSecret)) return reply(401, { error: "Wrong schedule secret." });
      return reply(200, await runSchedule(env, fetchImpl, now));
    }
    const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return reply(401, { error: "Sign in first." });
    const who = await fetchImpl(`${env.url}/auth/v1/user`, { headers: { apikey: env.publicApiKey, Authorization: `Bearer ${token}` } });
    const user = who.ok ? await who.json() : null;
    if (!user || !user.id) return reply(401, { error: "Sign in again." });
    const body = await request.json().catch(() => ({}));
    if (body.action !== "test") return reply(400, { error: "Unknown request." });
    return reply(200, await sendTest(user.id, env, fetchImpl, now));
  } catch (e) {
    return reply(500, { error: String((e && e.message) || e) });
  }
}

export function readEnv(get) {
  const key = (dictionary, legacy) => { try { return JSON.parse(get(dictionary) || "{}").default || get(legacy) || ""; } catch { return get(legacy) || ""; } };
  return {
    url: get("SUPABASE_URL"), serviceKey: key("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY"), publicApiKey: key("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY"),
    publicKey: get("VAPID_PUBLIC_KEY"), privateKey: get("VAPID_PRIVATE_KEY"), cronSecret: get("CRON_SECRET"), subject: get("VAPID_SUBJECT") || get("SUPABASE_URL"),
  };
}

const deno = globalThis["Deno"]; // absent when the tests import this file
if (deno) deno.serve((request) => handle(request, readEnv((name) => deno.env.get(name))));
