/**
 * An idle Mac bridge asks for work every few seconds, all day. Answering "nothing" from the database kept Postgres
 * awake around the clock (it only suspends after 5 quiet minutes), so once an ask has found nothing, the next ones from
 * that device are answered from the Vercel Runtime Cache instead - until something could change the answer:
 *
 *   - a job is queued for the account, a device is removed, or the admin changes or un-allows the account (wakeBridges)
 *   - IDLE_TTL_S passes (bounds a wake-up that was lost, or a change made outside the Studio)
 *
 * The entry is kept by the token's hash (the token itself never goes into the cache). Each wake-up gives the account a
 * new generation, read before the database is asked; a cached answer is used only while that generation is still the
 * account's, so a job queued while an ask was in flight is never missed.
 * Every cache failure falls back to the database. Outside Vercel, getCache() is an in-memory cache (one server, so
 * that is fine); on Vercel without the shared cache it would be one per instance, and a wake-up on one instance would
 * not reach the others - then nothing is answered from the cache.
 */
import { createHash, randomUUID } from "node:crypto";
import { getCache } from "@vercel/functions";

/* each full ask wakes Postgres for at least 5 minutes, so the answer is kept long; everything that could change it
   wakes the bridges (wakeBridges), so this only bounds a missed wake-up */
export const IDLE_TTL_S = 60 * 60;
const cache = () => getCache({ namespace: "acs-bridge" });
const ownerTag = (owner: string) => `acs-owner:${owner}`;
const tokenKey = (authorization: string) => `idle:${createHash("sha256").update(authorization.trim()).digest("hex")}`;
const agentsKey = (agents: unknown) => JSON.stringify(Array.isArray(agents) ? agents.map(String).sort() : null);

type Idle = { owner: string; device: string; agents: string; gen: string | null; since: number };

/** the request context getCache() itself reads the shared cache from (@vercel/functions doesn't export getContext) */
const context = () => (globalThis as { [k: symbol]: { get?: () => { cache?: unknown } } | undefined })[Symbol.for("@vercel/request-context")]?.get?.();
const shared = () => !process.env.VERCEL || !!context()?.cache || !!process.env.RUNTIME_CACHE_ENDPOINT;
function warn(what: string, e: unknown) { console.error(`bridge cache: ${what} failed`, e); }

/** true: this device's last ask found nothing and nothing has changed since - answer "no job" without the database */
export async function idleClaim(authorization: string, agents: unknown): Promise<boolean> {
  try {
    if (!shared()) return false;
    const c = cache();
    const idle = (await c.get(tokenKey(authorization))) as Idle | null;
    if (!idle || idle.agents !== agentsKey(agents) || Date.now() - idle.since > IDLE_TTL_S * 1000) return false;
    if (((await c.get(`woke:${idle.owner}`)) ?? null) !== idle.gen) return false;
    await markSeen(idle.device);
    return true;
  } catch (e) { warn("read", e); return false; }
}

/** the account's generation, read before the database is asked (null: none, or the cache can't be reached) */
export async function idleGeneration(owner: string): Promise<string | null | undefined> {
  try { return ((await cache().get(`woke:${owner}`)) as string | null) ?? null; } catch (e) { warn("read", e); return undefined; }
}

/** the ask (made in generation `gen`) found nothing: answer the next ones from the cache */
export async function rememberIdle(authorization: string, owner: string, device: string, agents: unknown, gen: string | null | undefined): Promise<void> {
  if (gen === undefined || !shared()) return;   // the generation is unknown: a wake-up could be missed
  try {
    const idle: Idle = { owner, device, agents: agentsKey(agents), gen, since: Date.now() };
    await cache().set(tokenKey(authorization), idle, { ttl: IDLE_TTL_S, tags: [ownerTag(owner)], name: "" });
  } catch (e) { warn("write", e); }
}

/** the ask was answered with a job: the next one goes to the database */
export async function forgetIdle(authorization: string): Promise<void> {
  try { await cache().delete(tokenKey(authorization)); } catch (e) { warn("delete", e); }
}

/** something changed for this account's bridges (a job queued, a device removed, the account changed): their next asks go to the database */
export async function wakeBridges(owner: string): Promise<void> {
  try {
    const c = cache();
    await c.set(`woke:${owner}`, randomUUID(), { ttl: IDLE_TTL_S * 2, name: "" });
    await c.expireTag(ownerTag(owner));
  } catch (e) { warn("wake", e); }
}

/* "last seen" of a device answered from the cache (the database's last_seen is not written then) */
const seenHere = new Map<string, number>();
async function markSeen(device: string): Promise<void> {
  if (Date.now() - (seenHere.get(device) || 0) < 30_000) return;
  seenHere.set(device, Date.now());
  await cache().set(`seen:${device}`, Date.now(), { ttl: IDLE_TTL_S * 2, name: "" });
}
export async function cachedSeen(device: string): Promise<number | null> {
  try { return Number(await cache().get(`seen:${device}`)) || null; } catch (e) { warn("read", e); return null; }
}
