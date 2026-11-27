// The reminder function (supabase/functions/reminder) and the key script, with a fake database and push service.
import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { handle, runSchedule, vapidHeader, sendPush, allowedEndpoint, localNow, isDue, practised, readEnv } from "../../supabase/functions/reminder/index.ts";
import { makeSecrets } from "../../tools/vapid-keys.mjs";

const keys = await makeSecrets();
const env = { url: "https://proj.supabase.co", serviceKey: "sb_secret_test", publicApiKey: "sb_publishable_test", publicKey: keys.VAPID_PUBLIC_KEY, privateKey: keys.VAPID_PRIVATE_KEY, cronSecret: keys.CRON_SECRET, subject: "https://proj.supabase.co" };
const NOW = Date.parse("2026-12-01T20:05:00Z");              // 21:05 in Italy in winter
const phone = (user, tail, extra = {}) => ({ user_id: user, endpoint: "https://fcm.googleapis.com/fcm/send/" + tail, remind_at: "21:00", timezone: "Europe/Rome", enabled: true, last_sent_on: null, ...extra });

// A pretend project: the two tables the function touches, the sign-in check and the push service.
function world({ subs = [], daily = {}, push = {}, users = { "good-token": "u1" } } = {}) {
  const calls = { pushed: [], patched: [], deleted: [], headers: [] };
  const json = (status, body) => new Response(JSON.stringify(body), { status });
  const fetchImpl = async (url, o = {}) => {
    const u = new URL(url), method = o.method || "GET";
    if (u.host !== "proj.supabase.co") {
      calls.pushed.push(u.pathname.split("/").pop()); calls.headers.push(o.headers);
      const status = push[u.pathname.split("/").pop()] ?? 201; if (status === "boom") throw new Error("network");
      return new Response(null, { status });
    }
    if (u.pathname === "/auth/v1/user") { const id = users[o.headers.Authorization.replace("Bearer ", "")]; return id ? json(200, { id }) : json(401, {}); }
    const table = u.pathname.split("/").pop(), eq = (k) => (u.searchParams.get(k) || "").replace(/^eq\./, "");
    if (table === "italiano_daily") { const d = daily[`${eq("user_id")}|${eq("day")}`]; return json(200, d ? [d] : []); }
    if (method === "GET") return json(200, subs.filter((s) => (!eq("user_id") || s.user_id === eq("user_id")) && (!u.searchParams.get("enabled") || s.enabled)));
    (method === "PATCH" ? calls.patched : calls.deleted).push({ user: eq("user_id"), endpoint: eq("endpoint"), body: o.body && JSON.parse(o.body) });
    return new Response(null, { status: 204 });
  };
  return { calls, fetchImpl };
}

test("the key script makes a usable pair and a long secret, different every time", async () => {
  assert.equal(Buffer.from(keys.VAPID_PUBLIC_KEY, "base64url").length, 65); assert.equal(Buffer.from(keys.VAPID_PRIVATE_KEY, "base64url").length, 32);
  assert.ok(keys.CRON_SECRET.length >= 40); assert.notEqual((await makeSecrets()).CRON_SECRET, keys.CRON_SECRET);
});

test("the push is signed so the push service can check it with the public key", async () => {
  const header = await vapidHeader("https://fcm.googleapis.com/fcm/send/abc", env, NOW);
  const [, jwt, k] = header.match(/^vapid t=([^,]+), k=(.+)$/); assert.equal(k, env.publicKey);
  const [head, body, signature] = jwt.split("."), read = (s) => JSON.parse(Buffer.from(s, "base64url").toString());
  assert.deepEqual(read(head), { typ: "JWT", alg: "ES256" });
  assert.deepEqual(read(body), { aud: "https://fcm.googleapis.com", exp: NOW / 1000 + 43200, sub: env.subject });
  const key = await webcrypto.subtle.importKey("raw", Buffer.from(env.publicKey, "base64url"), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  assert.equal(await webcrypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, Buffer.from(signature, "base64url"), Buffer.from(`${head}.${body}`)), true);
});

test("only real push services are ever called", async () => {
  for (const ok of ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/abc", "https://updates.push.services.mozilla.com/wpush/v2/x"]) assert.equal(allowedEndpoint(ok), true, ok);
  for (const bad of ["http://fcm.googleapis.com/x", "https://evil.example/x", "https://fcm.googleapis.com.evil.example/x", "https://push.apple.com.evil.example/", "https://localhost/x", "nonsense"]) assert.equal(allowedEndpoint(bad), false, bad);
  const w = world(); assert.equal(await sendPush("https://169.254.169.254/latest", env, w.fetchImpl, NOW), "refused"); assert.equal(w.calls.pushed.length, 0);
});

test("the time is the phone's local time, in winter and summer", () => {
  assert.deepEqual(localNow("Europe/Rome", Date.parse("2026-12-01T20:05:00Z")), { date: "2026-12-01", minutes: 1265 });
  assert.deepEqual(localNow("Europe/Rome", Date.parse("2027-07-01T19:05:00Z")), { date: "2027-07-01", minutes: 1265 });
  assert.deepEqual(localNow("Europe/Rome", Date.parse("2026-12-01T23:30:00Z")), { date: "2026-12-02", minutes: 30 });
  assert.equal(localNow("Not/AZone", NOW).minutes, 1265);
});

test("due from the chosen time for two hours, once a day, only while switched on", () => {
  const at = (minutes, extra) => isDue(phone("u1", "a", extra), { date: "2026-12-01", minutes });
  assert.equal(at(21 * 60 - 1), false); assert.equal(at(21 * 60), true); assert.equal(at(22 * 60 + 59), true); assert.equal(at(23 * 60), false);
  assert.equal(at(21 * 60, { last_sent_on: "2026-12-01" }), false); assert.equal(at(21 * 60, { last_sent_on: "2026-11-30" }), true); assert.equal(at(21 * 60, { enabled: false }), false);
});

test("practised means what keeps the streak", () => {
  const d = (extra) => ({ reviewed: 0, drills: 0, retells: 0, blocks: [], ...extra });
  assert.equal(practised(undefined), false); assert.equal(practised(d({ reviewed: 4 })), false);
  for (const x of [{ reviewed: 5 }, { drills: 1 }, { retells: 1 }, { blocks: ["read"] }]) assert.equal(practised(d(x)), true, JSON.stringify(x));
});

test("the schedule sends to those who are due and have not practised, and records it", async () => {
  const w = world({ subs: [phone("u1", "due"), phone("u2", "practised"), phone("u3", "later", { remind_at: "22:00" }), phone("u4", "sent", { last_sent_on: "2026-12-01" }), phone("u5", "gone"), phone("u6", "boom"), phone("u7", "after-boom")],
    daily: { "u2|2026-12-01": { reviewed: 10, drills: 0, retells: 0, blocks: [] }, "u1|2026-12-01": { reviewed: 2, drills: 0, retells: 0, blocks: [] } }, push: { gone: 410, boom: "boom" } });
  const r = await runSchedule(env, w.fetchImpl, NOW);
  assert.deepEqual(w.calls.pushed, ["due", "gone", "boom", "after-boom"]);
  assert.deepEqual(r, { checked: 7, sent: 2, practised: 1, gone: 1, refused: 0, failed: 1 });
  assert.deepEqual(w.calls.patched.map((p) => [p.user, p.body.last_sent_on]), [["u1", "2026-12-01"], ["u7", "2026-12-01"]]);
  assert.deepEqual(w.calls.deleted.map((p) => p.user), ["u5"]);
  assert.equal(w.calls.headers[0].TTL, "7200"); assert.ok(!("body" in w.calls.headers[0]));
});

const ask = (method, headers = {}, body) => new Request("https://proj.supabase.co/functions/v1/reminder", { method, headers, body: body && JSON.stringify(body) });

test("anyone can read the public key, and the browser is allowed to call", async () => {
  const r = await handle(ask("GET"), env, world().fetchImpl, NOW); assert.deepEqual(await r.json(), { publicKey: env.publicKey }); assert.equal(r.headers.get("access-control-allow-origin"), "*");
  assert.equal((await handle(ask("OPTIONS"), env, world().fetchImpl, NOW)).status, 204);
  assert.equal((await handle(ask("GET"), { ...env, publicKey: "" }, world().fetchImpl, NOW)).status, 500);
});

test("the schedule needs the secret", async () => {
  const w = world({ subs: [phone("u1", "due")] });
  for (const headers of [{}, { "x-cron-secret": "wrong" }, { "x-cron-secret": "" }, { "x-cron-secret": env.cronSecret.slice(0, -1) }]) assert.equal((await handle(ask("POST", headers), env, w.fetchImpl, NOW)).status, 401);
  assert.equal((await handle(ask("POST", { "x-cron-secret": "" }), { ...env, cronSecret: "" }, w.fetchImpl, NOW)).status, 401, "no secret set: nobody gets in");
  assert.equal(w.calls.pushed.length, 0);
  assert.equal((await (await handle(ask("POST", { "x-cron-secret": env.cronSecret }), env, w.fetchImpl, NOW)).json()).sent, 1);
});

test("a test notification goes only to the signed-in user's phones", async () => {
  const w = world({ subs: [phone("u1", "mine", { remind_at: "09:00" }), phone("u2", "theirs")] });
  assert.equal((await handle(ask("POST", { authorization: "Bearer bad" }, { action: "test" }), env, w.fetchImpl, NOW)).status, 401);
  assert.equal((await handle(ask("POST", { authorization: "Bearer good-token" }, { action: "other" }), env, w.fetchImpl, NOW)).status, 400);
  const r = await (await handle(ask("POST", { authorization: "Bearer good-token" }, { action: "test" }), env, w.fetchImpl, NOW)).json();
  assert.equal(r.sent, 1); assert.deepEqual(w.calls.pushed, ["mine"]); assert.equal(w.calls.patched.length, 0, "a test does not use up today's reminder");
});

test("a database problem is reported without any secret", async () => {
  const r = await handle(ask("POST", { "x-cron-secret": env.cronSecret }), env, async () => new Response("{}", { status: 500 }), NOW);
  const text = await r.text(); assert.equal(r.status, 500); assert.ok(!text.includes(env.serviceKey) && !text.includes(env.cronSecret) && !text.includes(env.privateKey));
});

test("keys are read from the new or the old Supabase variables", () => {
  const read = (vars) => readEnv((n) => vars[n]);
  assert.equal(read({ SUPABASE_SECRET_KEYS: '{"default":"sb_secret_a"}', SUPABASE_SERVICE_ROLE_KEY: "old" }).serviceKey, "sb_secret_a");
  assert.equal(read({ SUPABASE_SERVICE_ROLE_KEY: "old" }).serviceKey, "old");
  assert.equal(read({ SUPABASE_SECRET_KEYS: "not json", SUPABASE_SERVICE_ROLE_KEY: "old" }).serviceKey, "old");
  assert.equal(read({ SUPABASE_URL: "https://x" }).subject, "https://x");
});
