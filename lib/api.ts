/**
 * The Studio's storage API, the same routes as local/acs.py so the page works unchanged against either:
 *
 *   GET  /api/ping                               -> {ok, version, hosted, user}
 *   GET|PUT /api/settings
 *   GET|PUT /api/projects                        (PUT merges by id, returns the merged list)
 *   GET|PUT|DELETE /api/project/<id>             (PUT honours X-ACS-Base-Rev -> 409 on conflict)
 *   GET  /api/project/<id>/rev
 *   GET  /api/project/<id>/(media|sources)       -> [names]
 *   GET|PUT|DELETE /api/project/<id>/(media|sources)/<name>
 *        large files travel in pieces: PUT ?chunk=i&chunks=n; GET answers {chunked, chunks, size, type}
 *        (header X-ACS-Chunked: 1) and each piece is fetched with ?chunk=i
 *   GET  /api/fetch?url=...                      readable text of a public web page (or a PDF up to 4 MB)
 *
 * The Mac bridge (lib/bridge.ts). Signed-in Studio:
 *   GET|POST /api/devices, DELETE /api/devices/<id>      device tokens (POST answers the token, once)
 *   GET  /api/jobs[?project=<id>], POST /api/jobs        {project, kind, agent, title, files: [{name, size}], meta}
 *   GET|DELETE /api/jobs/<id>; POST /api/jobs/<id>/(queue|cancel|imported); GET /api/jobs/<id>/events?after=n
 *   PUT  /api/jobs/<id>/in/<name>   (chunked like media)  the job's files, while it is uploading
 *   GET  /api/jobs/<id>/out/<name>                        the result the bridge uploaded
 *   GET  /api/push[?endpoint=…] -> {publicKey, subscribed}; POST /api/push {subscription}; DELETE /api/push {endpoint}
 *        notifications when a job ends (lib/push.ts)
 * The bridge itself, with "Authorization: Bearer acsd_…" (a device token reaches these and nothing else):
 *   POST /api/bridge/hello {version, agents}; POST /api/bridge/claim {agents} -> {job | null}
 *   GET  /api/bridge/jobs/<id>/in/<name>; POST /api/bridge/jobs/<id>/events [{type, text}] -> {cancel}
 *   PUT  /api/bridge/jobs/<id>/out/<name> (anki_bundle.json, anki_revision.json, anki_actions.json, anki_explanations.md, reply.md);
 *   POST /api/bridge/jobs/<id>/finish {ok, error}
 *
 * Kept free of Next.js so the tests can call it directly.
 */
import { db, transaction } from "./db";
import { gunzipSync } from "node:zlib";
import * as st from "./store";
import { HttpError } from "./store";
import { fetchReadable } from "./fetch-readable";
import type { User } from "./user";
import { envLogins, adminLogins, forgetAllowedCache, allowedLogins } from "./allow";
import * as us from "./users";
import * as br from "./bridge";
import { forgetIdle, idleGeneration, rememberIdle, wakeBridges } from "./bridge-cache";
import * as push from "./push";

export const API_VERSION = "2";

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });

const bytes = (b: Buffer, type: string, headers: Record<string, string> = {}) =>
  new Response(new Uint8Array(b), { status: 200, headers: { "Content-Type": type, "Cache-Control": "private, no-store", ...headers } });

/** cookie-authenticated writes must come from this site (defence in depth on top of SameSite cookies) */
function sameOrigin(req: Request): boolean {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return true;
  const origin = req.headers.get("origin");
  if (!origin) return req.headers.get("sec-fetch-site") !== "cross-site";
  try {
    const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || new URL(req.url).host;
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

async function handleApiInner(req: Request, parts: string[], user: User | null): Promise<Response> {
  try {
    if (!user) return json(401, { ok: false, error: "sign in required", signIn: "/api/auth/signin?callbackUrl=/" });
    if (!sameOrigin(req)) return json(403, { ok: false, error: "cross-site request refused" });
    const m = req.method;
    const url = new URL(req.url);
    const p = parts.map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
    const o = user.owner;

    // the Mac bridge signs in with a device token: the bridge endpoints and nothing else
    if (user.device) {
      if (p[0] !== "bridge") return json(403, { ok: false, error: "a device token only works for the bridge" });
      if (user.status === "readonly" && m !== "GET") return json(403, { ok: false, readonly: true, error: "this account is read-only (set by the admin)" });
      return await bridgeDeviceApi(req, p.slice(1), user);
    }
    if (p[0] === "bridge") return json(403, { ok: false, error: "the bridge endpoints need a device token" });

    if (p.length === 1 && p[0] === "ping")
      return json(200, { ok: true, version: API_VERSION, hosted: true, dataDir: "", user: { login: user.login, name: user.name ?? null, image: user.image ?? null, admin: !!user.admin, status: user.status || "active" } });

    // the admin's controls on this account
    if (user.status === "disabled") return json(403, { ok: false, disabled: true, error: "this account has been disabled by the admin" });
    if (user.status === "readonly" && !["GET", "HEAD"].includes(m) && p[0] !== "fetch")
      return json(403, { ok: false, readonly: true, error: "this account is read-only (set by the admin) - changes are not saved" });

    if (p[0] === "admin") {
      if (!user.admin) return json(403, { ok: false, error: "admins only" });
      return await adminApi(req, p.slice(1), user);
    }

    // who may sign in: admins only (ACS_ADMIN_GITHUB, default pclk)
    if (p[0] === "people") {
      if (!user.admin) return json(403, { ok: false, error: "only the admin can manage who signs in" });
      const list = async () => {
        const added = await st.listAllowed(), env = envLogins(), admins = adminLogins();
        return { env, admins, added: added.filter((r) => !env.includes(r.login) && !admins.includes(r.login)) };
      };
      if (p.length === 1 && m === "GET") return json(200, await list());
      if (p.length === 1 && m === "POST") {
        const { login } = JSON.parse(await req.text() || "{}");
        await st.addAllowed(String(login || "").trim().replace(/^@/, ""), user.login);
        forgetAllowedCache();
        return json(200, await list());
      }
      if (p.length === 2 && m === "DELETE") {
        const login = p[1].toLowerCase();
        if (adminLogins().includes(login)) return json(400, { ok: false, error: "the admin can't be removed" });
        if (envLogins().includes(login)) return json(400, { ok: false, error: "this username is set in ACS_ALLOWED_GITHUB on Vercel - remove it there" });
        await st.removeAllowed(login);
        forgetAllowedCache();
        // its Mac bridges are refused on their next ask, not when their cached answer runs out
        for (const r of await db()<{ owner: string }>("select owner from acs_users where login = $1", [login])) await wakeBridges(r.owner);
        return json(200, await list());
      }
    }

    if (p[0] === "devices") {
      if (p.length === 1 && m === "GET") return json(200, await br.listDevices(o));
      if (p.length === 1 && m === "POST") return json(200, await br.addDevice(o, JSON.parse((await req.text()) || "{}").name));
      if (p.length === 2 && m === "DELETE") { await br.revokeDevice(o, p[1]); return json(200, { ok: true }); }
    }

    if (p[0] === "jobs") {
      if (p.length === 1 && m === "GET") return json(200, await br.listJobs(o, url.searchParams.get("project")));
      if (p.length === 1 && m === "POST") return json(200, await br.createJob(o, JSON.parse((await req.text()) || "{}")));
      const id = p[1] ? br.checkJobId(p[1]) : "";
      if (p.length === 2 && m === "GET") return json(200, await br.jobView(o, id));
      if (p.length === 2 && m === "DELETE") { await br.deleteJob(o, id); return json(200, { ok: true }); }
      if (p.length === 3 && m === "POST" && p[2] === "queue") return json(200, await br.queueJob(o, id));
      if (p.length === 3 && m === "POST" && p[2] === "cancel") return json(200, await br.cancelJob(o, id));
      if (p.length === 3 && m === "POST" && p[2] === "imported") return json(200, { ok: true, first: await br.claimImport(o, id) });
      if (p.length === 3 && m === "GET" && p[2] === "events") return json(200, await br.jobEvents(o, id, Number(url.searchParams.get("after") || 0)));
      if (p.length === 4 && p[2] === "in" && m === "PUT") {
        const c = chunkArgs(req, url); await br.putJobInput(o, id, p[3], c.type, c.idx, c.total, Buffer.from(await req.arrayBuffer()), c.upload);
        return json(200, { ok: true });
      }
      if (p.length === 4 && p[2] === "out" && m === "GET") {
        const j = await br.jobView(o, id);
        if (!j.outputs.includes(p[3])) return json(404, { ok: false, error: "not found" });
        return await fileResponse(req, url, o, id, "jobout", st.checkName(p[3]));
      }
    }

    if (p.length === 1 && p[0] === "push") {
      if (m === "GET") { const ep = url.searchParams.get("endpoint"); return json(200, { publicKey: push.vapidPublicKey(), subscribed: !!ep && await push.hasSubscription(o, ep) }); }
      if (m === "POST") { await push.subscribe(o, JSON.parse((await req.text()) || "{}").subscription); return json(200, { ok: true }); }
      if (m === "DELETE") { await push.unsubscribe(o, JSON.parse((await req.text()) || "{}").endpoint); return json(200, { ok: true }); }
    }

    if (p.length === 1 && p[0] === "settings") {
      if (m === "GET") return json(200, await st.getSettings(o));
      if (m === "PUT") { await st.putSettings(o, await req.text()); return json(200, { ok: true }); }
    }

    if (p.length === 1 && p[0] === "projects") {
      if (m === "GET") return json(200, (await st.getIndex(o)) ?? null);
      if (m === "PUT") return json(200, await st.putIndex(o, JSON.parse(await req.text() || "[]")));
    }

    if (p.length === 1 && p[0] === "fetch" && m === "GET") {
      const r = await fetchReadable(url.searchParams.get("url") || "");
      if (r.kind === "pdf")
        return bytes(r.bytes, "application/pdf", {
          "X-ACS-Title": encodeURIComponent(r.title), "X-ACS-Url": encodeURIComponent(r.url),
          "Access-Control-Expose-Headers": "X-ACS-Title, X-ACS-Url",
        });
      return json(200, r);
    }

    if (p.length >= 2 && p[0] === "project") {
      const id = st.checkId(p[1]);
      if (p.length === 3 && p[2] === "rev" && m === "GET") {
        const r = await st.getRev(o, id);
        return r ? json(200, r) : json(404, { ok: false, error: "not found" });
      }
      if (p.length === 2) {
        if (m === "GET") {
          const d = await st.getProject(o, id);
          return d == null ? json(404, { ok: false, error: "not found" }) : json(200, d);
        }
        if (m === "PUT") {
          // the Studio gzips big projects (X-ACS-Encoding: gzip); at most 64 MB unpacked
          const raw = Buffer.from(await req.arrayBuffer());
          const text = req.headers.get("x-acs-encoding") === "gzip" ? gunzipSync(raw, { maxOutputLength: 64 * 1024 * 1024 }).toString("utf8") : raw.toString("utf8");
          return json(200, await st.putProject(o, id, text, req.headers.get("x-acs-base-rev"), req.headers.get("x-acs-restore") === "1"));
        }
        if (m === "DELETE") { await st.deleteProject(o, id); return json(200, { ok: true }); }
      }
      if (p.length === 3 && st.KINDS.has(p[2]) && m === "GET") return json(200, await st.listFiles(o, id, p[2]));
      if (p.length === 4 && st.KINDS.has(p[2])) {
        const kind = p[2], name = st.checkName(p[3]);
        if (m === "GET") return await fileResponse(req, url, o, id, kind, name);
        if (m === "PUT") {
          const c = chunkArgs(req, url);
          await st.writeChunk(o, id, kind, name, c.type, c.idx, c.total, Buffer.from(await req.arrayBuffer()), c.upload);
          return json(200, { ok: true });
        }
        if (m === "DELETE") { await st.deleteFile(o, id, kind, name); return json(200, { ok: true }); }
      }
    }
    return json(404, { ok: false, error: "unknown endpoint" });
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, e.body ?? { ok: false, error: e.message });
    if (e instanceof SyntaxError) return json(400, { ok: false, error: "invalid JSON" });
    const code = String((e as { code?: string })?.code || "");
    if (code.startsWith("Z_") || code === "ERR_BUFFER_TOO_LARGE") return json(400, { ok: false, error: "bad or too large compressed body" });
    console.error(e);
    return json(500, { ok: false, error: "server error" });
  }
}

/** a stored file, or one piece of it (?chunk=i); big files first answer how many pieces there are */
async function fileResponse(req: Request, url: URL, o: string, id: string, kind: string, name: string): Promise<Response> {
  const f = await st.fileMeta(o, id, kind, name);
  if (!f) return json(404, { ok: false, error: "not found" });
  const ci = url.searchParams.get("chunk");
  if (ci != null && (!/^\d+$/.test(ci) || !Number.isSafeInteger(Number(ci)) || Number(ci) >= f.chunks))
    return json(400, { ok: false, error: "bad chunk number" });
  // the browser keeps images; asking again costs a tiny "not modified" (304) when nothing changed
  const etag = ci == null ? f.etag : f.etag.replace(/"$/, `-${ci}"`);
  if (req.headers.get("if-none-match") === etag)
    return new Response(null, { status: 304, headers: { ETag: etag, "Cache-Control": "private, no-cache" } });
  if (f.chunks > 1 && ci == null)
    return json(200, { chunked: true, chunks: f.chunks, size: f.size, type: f.mime }, { "X-ACS-Chunked": "1" });
  const b = await st.readChunk(o, id, kind, name, ci == null ? 0 : Number(ci));
  return b ? bytes(b, f.mime, { ETag: etag, "Cache-Control": "private, no-cache" }) : json(404, { ok: false, error: "not found" });
}
const chunkArgs = (req: Request, url: URL) => ({
  idx: Number(url.searchParams.get("chunk") ?? 0), total: Number(url.searchParams.get("chunks") ?? 1),
  type: (req.headers.get("content-type") || "application/octet-stream").split(";")[0], upload: url.searchParams.get("upload") || "",
});

/* the bridge's own endpoints (device token only - see the top of this file) */
async function bridgeDeviceApi(req: Request, p: string[], user: User): Promise<Response> {
  const m = req.method, url = new URL(req.url);
  const body = async () => JSON.parse((await req.text()) || "{}");
  if (p.length === 1 && p[0] === "hello" && m === "POST") return json(200, await br.hello(user, await body()));
  if (p.length === 1 && p[0] === "claim" && m === "POST") {
    const gen = await idleGeneration(user.owner), { agents } = await body(), job = await br.claimJob(user, agents), auth = req.headers.get("authorization") || "";
    if (job) await forgetIdle(auth); else if (user.device) await rememberIdle(auth, user.owner, user.device, agents, gen);
    return json(200, { ok: true, job });
  }
  if (p[0] === "jobs" && p[1]) {
    const id = br.checkJobId(p[1]);
    if (p.length === 4 && p[2] === "in" && m === "GET") {
      const name = st.checkName(p[3]);
      if (!(await br.deviceInputMeta(user, id, name))) return json(404, { ok: false, error: "not found" });
      return await fileResponse(req, url, user.owner, id, "jobin", name);
    }
    if (p.length === 3 && p[2] === "events" && m === "POST") return json(200, { ok: true, ...(await br.postEvents(user, id, await body())) });
    if (p.length === 4 && p[2] === "out" && m === "PUT") {
      const c = chunkArgs(req, url); await br.putJobOutput(user, id, st.checkName(p[3]), c.type, c.idx, c.total, Buffer.from(await req.arrayBuffer()), c.upload);
      return json(200, { ok: true });
    }
    if (p.length === 3 && p[2] === "finish" && m === "POST") return json(200, { ok: true, job: await br.finishJob(user, id, await body()) });
  }
  return json(404, { ok: false, error: "unknown bridge endpoint" });
}

/*
 * Admin API (admins only): every account and its data.
 *   GET    admin/users                                   accounts + usage, and allowed usernames not signed in yet
 *   PATCH  admin/users/<owner>                           {role, status, quota_mb, signOut}
 *   DELETE admin/users/<owner>[?forget=1]                delete all of the account's data (and its row)
 *   GET    admin/users/<owner>/projects                  projects incl. deleted ones, sizes, history counts
 *   GET|PUT|DELETE admin/users/<owner>/settings
 *   GET|PUT|PATCH|DELETE admin/users/<owner>/project/<id>   raw JSON / replace / {name} rename / delete
 *   POST   admin/users/<owner>/project/<id>/restore      bring back a deleted project
 *   GET    admin/users/<owner>/project/<id>/history      saved copies; POST .../history {at} puts one back
 *   GET    admin/users/<owner>/project/<id>/files        media and source files
 *   GET|DELETE admin/users/<owner>/project/<id>/files/<kind>/<name>
 */
const OWNER_RE = /^(gh|dev):[A-Za-z0-9_.-]{1,64}$/;

async function adminApi(req: Request, p: string[], me: User): Promise<Response> {
  const m = req.method, url = new URL(req.url);
  const envAdmins = adminLogins();
  if (p.length === 1 && p[0] === "users" && m === "GET") return json(200, await us.listUsers(await allowedLogins(true), envAdmins));
  if (p[0] !== "users" || p.length < 2) return json(404, { ok: false, error: "unknown admin endpoint" });
  const owner = p[1];
  if (!OWNER_RE.test(owner)) return json(400, { ok: false, error: "bad account id" });
  if (!(await us.getUserRow(owner, true))) return json(404, { ok: false, error: "no such account" });
  const body = async () => JSON.parse((await req.text()) || "{}");

  if (p.length === 2) {
    if (m === "PATCH") return json(200, { ok: true, user: await us.updateUser(owner, await body(), envAdmins, me.owner) });
    if (m === "DELETE") {
      const target = await us.getUserRow(owner, true);
      if (target && envAdmins.includes(target.login)) return json(400, { ok: false, error: "environment admin cannot be deleted" });
      if (owner === me.owner) return json(400, { ok: false, error: "you can't delete your own account here" });
      await us.wipeUser(owner, url.searchParams.get("forget") === "1");
      return json(200, { ok: true });
    }
  }
  if (p.length === 3 && p[2] === "projects" && m === "GET") return json(200, await us.userProjects(owner));
  if (p.length === 3 && p[2] === "settings") {
    if (m === "GET") return json(200, await st.getSettings(owner));
    if (m === "PUT") { await st.putSettings(owner, await req.text()); return json(200, { ok: true }); }
    if (m === "DELETE") { await st.putSettings(owner, "null"); return json(200, { ok: true }); }
  }
  if (p.length >= 4 && p[2] === "project") {
    const id = st.checkId(p[3]);
    if (p.length === 4) {
      if (m === "GET") {
        const d = await st.getProject(owner, id);
        return d == null ? json(404, { ok: false, error: "not found" }) : json(200, d);
      }
      if (m === "PUT") {
        // replace the stored project; the revision goes up so the owner's open windows pick the change up
        const j = JSON.parse(await req.text());
        if (!j || typeof j !== "object" || Array.isArray(j)) return json(400, { ok: false, error: "a project is a JSON object" });
        const cur = await st.getRev(owner, id);
        j.rev = (cur?.rev || 0) + 1; j.savedAt = Date.now(); j.savedBy = "admin";
        const r = await st.putProject(owner, id, JSON.stringify(j), null);
        await st.putIndex(owner, [{ id, name: j.projectName || j.deck || "Untitled", cards: Array.isArray(j.cards) ? j.cards.length : 0, updated: Date.now() }]);
        return json(200, r);
      }
      if (m === "PATCH") { await us.renameProject(owner, id, (await body()).name); return json(200, { ok: true }); }
      if (m === "DELETE") { await st.deleteProject(owner, id); return json(200, { ok: true }); }
    }
    if (p.length === 5 && p[4] === "restore" && m === "POST") { await us.restoreProject(owner, id); return json(200, { ok: true }); }
    if (p.length === 5 && p[4] === "history") {
      if (m === "GET") return json(200, await us.projectHistory(owner, id));
      if (m === "POST") { await us.restoreRevision(owner, id, String((await body()).at || "")); return json(200, { ok: true }); }
    }
    if (p.length === 5 && p[4] === "files" && m === "GET") return json(200, await us.projectFiles(owner, id));
    if (p.length === 7 && p[4] === "files" && st.KINDS.has(p[5])) {
      const kind = p[5], name = st.checkName(p[6]);
      if (m === "DELETE") { await st.deleteFile(owner, id, kind, name); return json(200, { ok: true }); }
      if (m === "GET") {
        const f = await st.fileMeta(owner, id, kind, name);
        if (!f) return json(404, { ok: false, error: "not found" });
        const parts: Buffer[] = [];
        for (let i = 0; i < f.chunks; i++) { const b = await st.readChunk(owner, id, kind, name, i); if (!b) throw new Error("Missing file chunk"); parts.push(b); }
        if (parts.reduce((n,b)=>n+b.length,0) !== f.size) throw new Error("File size mismatch");
        return bytes(Buffer.concat(parts), f.mime, { "Content-Disposition": `attachment; filename="${name.replace(/"/g, "")}"` });
      }
    }
  }
  return json(404, { ok: false, error: "unknown admin endpoint" });
}

/** Serialize writes per account and roll back errors, including quota failures. */
export async function handleApi(req: Request, parts: string[], user: User | null): Promise<Response> {
  if (!user || !sameOrigin(req) || ["GET", "HEAD", "OPTIONS"].includes(req.method))
    return handleApiInner(req, parts, user);
  let owner = user.owner;
  if (user.admin && parts[0] === "admin" && parts[1] === "users" && parts[2]) {
    try { owner = decodeURIComponent(parts[2]); } catch { /* handler validates it */ }
  }
  try {
    return await transaction(owner, async () => {
      // an account without a storage limit (the usual case) needs no usage totals: they are 3 queries each, on every write
      const row = await us.getUserRow(owner, true);
      const before = row?.quota_mb != null ? await us.usage(owner) : null;
      const response = await handleApiInner(req, parts, user);
      if (!response.ok) throw response;
      await us.trimHistory(owner, parts[0] === "admin" ? undefined : row);   // the admin may just have changed the limit
      if (before && (await us.usage(owner)).total > before.total) await us.checkQuota(owner, 0);
      return response;
    });
  } catch (e) {
    if (e instanceof Response) return e;
    if (e instanceof HttpError) return json(e.status, e.body ?? { ok: false, error: e.message });
    console.error(e);
    return json(503, { ok: false, error: "storage temporarily unavailable" });
  }
}
