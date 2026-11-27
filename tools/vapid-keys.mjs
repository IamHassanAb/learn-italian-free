// Makes the secrets the daily reminder needs, on your own computer:   node tools/vapid-keys.mjs
// Paste the three lines into Supabase (Edge Functions -> Secrets). Never put them in the repository, a chat or an email.
// Running it again makes new keys: every phone then has to turn the reminder off and on.
import { webcrypto as crypto, randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";

const url64 = (bytes) => Buffer.from(bytes).toString("base64url");

export async function makeSecrets() {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const publicKey = await crypto.subtle.exportKey("raw", pair.publicKey);
  const { d } = await crypto.subtle.exportKey("jwk", pair.privateKey);
  return { VAPID_PUBLIC_KEY: url64(publicKey), VAPID_PRIVATE_KEY: d, CRON_SECRET: url64(randomBytes(32)) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [name, value] of Object.entries(await makeSecrets())) console.log(`${name}=${value}`);
  console.error("\nPaste the three lines above into Supabase: Edge Functions -> Secrets. You need CRON_SECRET once more for supabase/reminder-cron.sql.");
}
