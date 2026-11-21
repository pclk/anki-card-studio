/** Notifications when a Mac bridge job ends (lib/push.ts): the /api/push routes, sending when a job finishes,
    forgetting gone subscriptions, sign-out and account wipe; the service worker's push and click handlers; and the
    Export tab's share sheet. web-push's sender is replaced, so nothing leaves the test. */
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import webpush from "web-push";
import { PGlite } from "@electric-sql/pglite";
import { setDb, db } from "../lib/db";
import { handleApi } from "../lib/api";
import * as br from "../lib/bridge";
import * as us from "../lib/users";
import type { User } from "../lib/user";

const A: User = { owner: "gh:31", login: "alice" }, B: User = { owner: "gh:32", login: "bob" };
const keys = webpush.generateVAPIDKeys();
const SUB = (n: string) => ({ endpoint: `https://push.example.test/${n}`, keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" } });
let pg: PGlite;
let sent: { endpoint: string; body: unknown }[] = [], answer: (endpoint: string) => number = () => 201;
const realSend = webpush.sendNotification;

before(async () => {
  pg = new PGlite();
  setDb((async (t: string, p: unknown[] = []) => (await pg.query(t, p)).rows) as never, async (work) => pg.transaction(async (tx) => work((async (t: string, p: unknown[] = []) => (await tx.query(t, p)).rows) as never)));
  for (const u of [A, B]) await us.touchUser(u.owner, u.login);
  (webpush as { sendNotification: unknown }).sendNotification = async (s: { endpoint: string }, body: string) => {
    const code = answer(s.endpoint);
    if (code >= 400) throw Object.assign(new Error("push service said " + code), { statusCode: code });
    sent.push({ endpoint: s.endpoint, body: JSON.parse(body) });
    return { statusCode: code };
  };
});
after(async () => { (webpush as { sendNotification: unknown }).sendNotification = realSend; await pg.close(); });
beforeEach(async () => {
  process.env.ACS_VAPID_PUBLIC_KEY = keys.publicKey; process.env.ACS_VAPID_PRIVATE_KEY = keys.privateKey;
  sent = []; answer = () => 201;
  await db()("delete from acs_push").catch(() => {});
});

const call = async (user: User, method: string, path: string, body?: unknown) => {
  const r = await handleApi(new Request(`https://studio.test/api/${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { origin: "https://studio.test", host: "studio.test" } }), path.split("?")[0].split("/"), user);
  return { status: r.status, body: await r.json() };
};
async function runningJob(owner: string, title: string, kind = "cards") {
  const id = "j" + Math.random().toString(36).slice(2, 16).padEnd(14, "0");
  await db()("insert into acs_jobs (id, owner, project, kind, agent, title, status, device) values ($1, $2, 'p1', $3, 'claude', $4, 'running', 'dtest0000000001')", [id, owner, kind, title]);
  return { id, device: { ...(owner === A.owner ? A : B), device: "dtest0000000001" } as User };
}

test("the Studio learns the server's key and whether this browser is subscribed", async () => {
  assert.deepEqual((await call(A, "GET", "push")).body, { publicKey: keys.publicKey, subscribed: false });
  assert.equal((await call(A, "POST", "push", { subscription: SUB("a1") })).status, 200);
  assert.equal((await call(A, "GET", "push?endpoint=" + encodeURIComponent(SUB("a1").endpoint))).body.subscribed, true);
  assert.equal((await call(B, "GET", "push?endpoint=" + encodeURIComponent(SUB("a1").endpoint))).body.subscribed, false, "someone else's");
  assert.equal((await call(A, "DELETE", "push", { endpoint: SUB("a1").endpoint })).status, 200);
  assert.equal((await call(A, "GET", "push?endpoint=" + encodeURIComponent(SUB("a1").endpoint))).body.subscribed, false);
});

test("without VAPID keys nothing is offered, subscribing is refused and finishing a job sends nothing", async () => {
  delete process.env.ACS_VAPID_PRIVATE_KEY;
  assert.equal((await call(A, "GET", "push")).body.publicKey, null);
  assert.equal((await call(A, "POST", "push", { subscription: SUB("a1") })).status, 400);
  const { id, device } = await runningJob(A.owner, "L01");
  await br.finishJob(device, id, { ok: false, error: "boom" });
  assert.equal(sent.length, 0);
});

test("a subscription must be an https endpoint with its keys", async () => {
  for (const bad of [null, {}, { endpoint: "http://push.example.test/x", keys: SUB("x").keys }, { endpoint: "javascript:alert(1)", keys: SUB("x").keys },
    { endpoint: SUB("x").endpoint, keys: { p256dh: "not base64!", auth: "x" } }, { endpoint: SUB("x").endpoint }])
    assert.equal((await call(A, "POST", "push", { subscription: bad })).status, 400, JSON.stringify(bad));
});

test("a finished or failed job notifies every browser of its account, and only that account", async () => {
  await call(A, "POST", "push", { subscription: SUB("a1") });
  await call(A, "POST", "push", { subscription: SUB("a2") });
  await call(B, "POST", "push", { subscription: SUB("b1") });
  const ok = await runningJob(A.owner, "CS2030S L01");
  await db()("insert into acs_files (owner, project, kind, name, mime, size, complete) values ($1, $2, 'jobout', 'anki_bundle.json', 'application/json', 2, true)", [A.owner, ok.id]);
  assert.equal((await br.finishJob(ok.device, ok.id, { ok: true })).status, "done");
  assert.deepEqual(sent.map((s) => s.endpoint).sort(), [SUB("a1").endpoint, SUB("a2").endpoint]);
  assert.deepEqual(sent[0].body, { title: "Cards ready", body: "CS2030S L01", tag: ok.id });
  sent = [];
  const bad = await runningJob(A.owner, "Revision", "revision");
  await br.finishJob(bad.device, bad.id, { ok: false, error: "model overloaded" });
  assert.deepEqual(sent[0].body, { title: "Job failed", body: "Revision: model overloaded", tag: bad.id });
  sent = [];
  await br.finishJob(bad.device, bad.id, { ok: false, error: "again" });
  assert.equal(sent.length, 0, "a retried finish doesn't notify twice");
});

test("a subscription the push service says is gone is forgotten; a failing push service doesn't fail the job", async () => {
  await call(A, "POST", "push", { subscription: SUB("gone") });
  await call(A, "POST", "push", { subscription: SUB("down") });
  answer = (ep) => ep.endsWith("gone") ? 410 : 503;
  const { id, device } = await runningJob(A.owner, "L02");
  assert.equal((await br.finishJob(device, id, { ok: false, error: "x" })).status, "failed");
  const left = await db()<{ endpoint: string }>("select endpoint from acs_push where owner = $1", [A.owner]);
  assert.deepEqual(left.map((r) => r.endpoint), [SUB("down").endpoint]);
});

test("one browser belongs to whoever subscribed it last; an account keeps at most 10", async () => {
  await call(A, "POST", "push", { subscription: SUB("shared") });
  await call(B, "POST", "push", { subscription: SUB("shared") });
  assert.deepEqual((await db()("select owner from acs_push where endpoint = $1", [SUB("shared").endpoint])).map((r) => r.owner), [B.owner]);
  for (let i = 0; i < 12; i++) { await call(A, "POST", "push", { subscription: SUB("many" + i) }); await new Promise((r) => setTimeout(r, 2)); }
  const left = (await db()<{ endpoint: string }>("select endpoint from acs_push where owner = $1", [A.owner])).map((r) => r.endpoint);
  assert.equal(left.length, 10);
  assert.ok(left.includes(SUB("many11").endpoint) && !left.includes(SUB("many0").endpoint), "the newest are kept");
});

test("sign out everywhere and deleting the account remove the subscriptions", async () => {
  await call(B, "POST", "push", { subscription: SUB("b1") });
  await us.updateUser(B.owner, { signOut: true }, [], A.owner);
  assert.equal((await db()("select 1 from acs_push where owner = $1", [B.owner])).length, 0);
  await call(B, "POST", "push", { subscription: SUB("b2") });
  await us.wipeUser(B.owner, false);
  assert.equal((await db()("select 1 from acs_push where owner = $1", [B.owner])).length, 0);
});

test("the service worker shows the notification and a tap focuses an open Studio, or opens one", async () => {
  const handlers: Record<string, Function> = {}, shown: unknown[] = [], focused: string[] = [], opened: string[] = [];
  let windows: { url: string; focus: () => void }[] = [];
  vm.runInNewContext(readFileSync("public/sw.js", "utf8"), {
    self: { addEventListener: (n: string, f: Function) => (handlers[n] = f), skipWaiting() {},
      registration: { showNotification: async (t: string, o: unknown) => shown.push([t, o]) },
      clients: { claim() {}, matchAll: async () => windows, openWindow: async (u: string) => opened.push(u) } },
    location: { origin: "https://studio.test" }, URL, caches: {}, fetch,
  });
  let work: Promise<unknown> = Promise.resolve();
  const ev = (extra: object) => ({ waitUntil: (p: Promise<unknown>) => (work = p), ...extra });
  handlers.push(ev({ data: { json: () => ({ title: "Cards ready", body: "L01", tag: "j1" }) } })); await work;
  assert.deepEqual(JSON.parse(JSON.stringify(shown[0])), ["Cards ready", { body: "L01", tag: "j1", icon: "/icons/icon-192.png" }]);   // from the worker's realm
  handlers.push(ev({ data: { json: () => { throw new SyntaxError("not json"); } } })); await work;
  assert.equal((shown[1] as [string])[0], "Anki Card Studio", "an unreadable push still shows something (iOS requires it)");
  windows = [{ url: "https://other.test/", focus: () => focused.push("other") }, { url: "https://studio.test/", focus: () => focused.push("studio") }];
  handlers.notificationclick(ev({ notification: { close() {} } })); await work;
  assert.deepEqual([focused, opened], [["studio"], []]);
  windows = [];
  handlers.notificationclick(ev({ notification: { close() {} } })); await work;
  assert.deepEqual(opened, ["/"]);
});

test("Export: phones get the share sheet (after a fresh tap), computers and phones that can't share files get the download", () => {
  const src = readFileSync("studio/src/15-analytics.js", "utf8");
  const fn = (name: string) => src.slice(src.indexOf(`function ${name}(`), src.indexOf("\n}\n", src.indexOf(`function ${name}(`)) + 2);
  const run = (coarse: boolean, canShare: ((d: { files: File[] }) => boolean) | undefined) => {
    const ctx = vm.createContext({ File, navigator: { canShare }, matchMedia: () => ({ matches: coarse }) });
    vm.runInContext(fn("apkgShareFile"), ctx);
    return vm.runInContext("apkgShareFile", ctx)(new Blob(["x"]), "Deck.apkg") as File | null;
  };
  const f = run(true, () => true);
  assert.ok(f instanceof File && f.name === "Deck.apkg");
  assert.equal(run(false, () => true), null, "a mouse: download");
  assert.equal(run(true, () => false), null, "can't share an .apkg: download");
  assert.equal(run(true, undefined), null, "no Web Share: download");
  assert.equal(run(true, () => { throw new TypeError("x"); }), null);
  assert.match(src, /const shareFile = share \? apkgShareFile\(r\.blob, fname\) : null;\n  if \(!shareFile\) download\(r\.blob, fname\);/);
});
