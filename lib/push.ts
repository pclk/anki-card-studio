/**
 * Web Push: a notification on the user's phone or computer when a Mac bridge job ends, even with the Studio closed
 * (on an iPhone: the app added to the home screen, iOS 16.4 or later).
 *
 * Needs a VAPID key pair on the server: ACS_VAPID_PUBLIC_KEY and ACS_VAPID_PRIVATE_KEY (`npx web-push
 * generate-vapid-keys`), and optionally ACS_VAPID_SUBJECT (a mailto: or https: address the push services can contact).
 * Without them the Studio doesn't offer notifications.
 *
 * A subscription is the browser's push endpoint and its keys; a notification holds only the job's title and outcome,
 * never cards or files. The push services answer 404/410 for a subscription that has gone (the app was removed,
 * notifications were turned off): it is deleted.
 */
import webpush from "web-push";
import { db, ensureSchema } from "./db";
import { HttpError } from "./store";

export const MAX_SUBSCRIPTIONS = 10;
const SEND_MS = 5000;

export function vapidPublicKey(): string | null {
  return process.env.ACS_VAPID_PUBLIC_KEY && process.env.ACS_VAPID_PRIVATE_KEY ? process.env.ACS_VAPID_PUBLIC_KEY : null;
}

type Sub = { endpoint: string; keys: { p256dh: string; auth: string } };
const B64URL = /^[A-Za-z0-9_-]+=*$/;

/** a PushSubscription's JSON, checked: an https endpoint and its two keys */
export function checkSubscription(raw: unknown): Sub {
  const s = (raw || {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  const endpoint = String(s.endpoint || ""), p256dh = String(s.keys?.p256dh || ""), auth = String(s.keys?.auth || "");
  let url: URL;
  try { url = new URL(endpoint); } catch { throw new HttpError(400, "not a push subscription"); }
  if (url.protocol !== "https:" || endpoint.length > 1000) throw new HttpError(400, "not a push subscription");
  if (!B64URL.test(p256dh) || p256dh.length > 200 || !B64URL.test(auth) || auth.length > 100) throw new HttpError(400, "not a push subscription");
  return { endpoint, keys: { p256dh, auth } };
}

export async function hasSubscription(owner: string, endpoint: string): Promise<boolean> {
  await ensureSchema();
  const r = await db()("select 1 from acs_push where owner = $1 and endpoint = $2", [owner, endpoint]);
  return r.length > 0;
}

export async function subscribe(owner: string, raw: unknown): Promise<void> {
  if (!vapidPublicKey()) throw new HttpError(400, "notifications aren't set up on this server");
  const s = checkSubscription(raw);
  await ensureSchema();
  // an endpoint belongs to one browser: whoever subscribed it last gets its notifications
  await db()("delete from acs_push where endpoint = $1 and owner <> $2", [s.endpoint, owner]);
  await db()(`insert into acs_push (owner, endpoint, keys) values ($1, $2, $3)
    on conflict (owner, endpoint) do update set keys = excluded.keys, created = now()`, [owner, s.endpoint, JSON.stringify(s.keys)]);
  const [n] = await db()<{ n: string }>("select count(*) as n from acs_push where owner = $1", [owner]);
  if (Number(n.n) > MAX_SUBSCRIPTIONS)   // the oldest browsers make room
    await db()(`delete from acs_push where owner = $1 and endpoint not in
      (select endpoint from acs_push where owner = $1 order by created desc limit $2)`, [owner, MAX_SUBSCRIPTIONS]);
}

export async function unsubscribe(owner: string, endpoint: unknown): Promise<void> {
  await ensureSchema();
  await db()("delete from acs_push where owner = $1 and endpoint = $2", [owner, String(endpoint || "")]);
}

/** send to every browser of the account; never throws (a notification is a nicety, the job's outcome stands) */
export async function notify(owner: string, payload: { title: string; body: string; tag?: string }): Promise<number> {
  const pub = vapidPublicKey();
  if (!pub) return 0;
  try {
    await ensureSchema();
    const subs = await db()<{ endpoint: string; keys: string }>("select endpoint, keys from acs_push where owner = $1", [owner]);
    const options = {
      vapidDetails: { subject: process.env.ACS_VAPID_SUBJECT || "mailto:admin@localhost", publicKey: pub, privateKey: process.env.ACS_VAPID_PRIVATE_KEY! },
      TTL: 24 * 3600, timeout: SEND_MS, urgency: "normal" as const,
    };
    const body = JSON.stringify(payload);
    let sent = 0;
    await Promise.all(subs.map(async (s) => {
      try { await webpush.sendNotification({ endpoint: s.endpoint, keys: JSON.parse(s.keys) }, body, options); sent++; }
      catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db()("delete from acs_push where owner = $1 and endpoint = $2", [owner, s.endpoint]).catch(() => {});
        else console.error("push failed", code ?? (e as Error).message);
      }
    }));
    return sent;
  } catch (e) {
    console.error("push failed", e);
    return 0;
  }
}
