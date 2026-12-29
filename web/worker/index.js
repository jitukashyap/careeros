import { mailPreference, dispatchMail } from "./mail.js";
import { coachRequest, listings, serviceCatalog } from "./portals.js";
import { workspace } from "./workspace.js";
// Only the private Sites gateway may invoke the service endpoint. It consumes
// the service token before dispatch. No API here accepts a client-chosen owner.
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Cross-Origin-Resource-Policy": "same-origin",
};
const reply = (obj, status = 200) => Response.json(obj, { status, headers });
const stages = new Set(["Applied", "Interview", "Closed", "Offer"]);
function validate(v, max, required = false) {
  if (
    typeof v !== "string" ||
    v.length > max ||
    (required && !v.trim()) ||
    /[\r\n<>@]|https?:\/\//i.test(v)
  )
    throw Error("invalid");
  return v.trim();
}
function normalize(rows) {
  if (!Array.isArray(rows) || rows.length > 500) throw Error("invalid");
  return rows.flatMap((r) => {
    const company = validate(r.company, 240, true),
      title = validate(r.title, 240, true),
      location = validate(r.location ?? "", 240),
      applied = validate(r.applied ?? "", 10);
    if (
      applied &&
      (!/^\d{4}-\d\d-\d\d$/.test(applied) ||
        new Date(applied).toISOString().slice(0, 10) !== applied)
    )
      throw Error("invalid");
    if (
      !stages.has(r.stage) ||
      !Array.isArray(r.events) ||
      !r.events.length ||
      r.events.length > 60
    )
      throw Error("invalid");
    return r.events.map((e) => {
      if (
        typeof e.id !== "string" ||
        !/^[0-9a-f]{10,32}$/.test(e.id) ||
        typeof e.at !== "string"
      )
        throw Error("invalid");
      const event = {
        id: e.id,
        at: new Date(e.at).toISOString(),
        kind: validate(e.kind, 60, true),
        source: validate(e.source, 40, true),
      };
      return {
        id: event.id,
        key: r.events[0].id,
        at: event.at,
        record: JSON.stringify({
          company,
          title,
          location,
          applied,
          stage: r.stage,
          events: [event],
        }),
      };
    });
  });
}
async function stats(db) {
  const count = await db
    .prepare(
      "SELECT count(*) AS messages, count(distinct batch_key) AS groups FROM mailbox",
    )
    .first();
  const state = await db
    .prepare("SELECT last_check AS checked, paused FROM sync_state WHERE id=1")
    .first();
  return { ...count, ...state };
}
async function api(req, env, path) {
  const db = env.DB,
    h = req.headers,
    visitor = h.get("oai-authenticated-user-id"),
    email = h.get("oai-authenticated-user-email");
  const owner = env.TRACKER_OWNER?.toLowerCase();
  if (!db || !owner) return reply({ error: "Not configured" }, 503);
  if (path === "/sync/ingest") {
    if (
      req.method !== "POST" ||
      visitor ||
      email ||
      h.has("Origin") ||
      h.get("X-CareerOS-Sync") !== "1" ||
      !h.get("Content-Type")?.startsWith("application/json")
    )
      return reply({ error: "Access denied" }, 403);
    const raw = await req.text();
    if (raw.length > 700000) return reply({ error: "Payload too large" }, 413);
    let data, rows;
    try {
      data = JSON.parse(raw);
      if (data.action === "status") return reply(await stats(db));
      if (["catalog", "scan"].includes(data.action))
        return reply(await serviceCatalog(db, data));
      if (data.action !== "update" || data.account?.toLowerCase() !== owner)
        return reply({ error: "Check mailbox" }, 403);
      rows = normalize(data.rows);
    } catch {
      return reply({ error: "Invalid update" }, 400);
    }
    const before = await stats(db);
    if (before.paused) return reply({ paused: true });
    const guard = " NOT EXISTS(SELECT 1 FROM sync_state WHERE paused=1)";
    const writes = [];
    for (let i = 0; i < rows.length; i += 70) {
      writes.push(
        db
          .prepare(
            "INSERT OR IGNORE INTO mailbox (message_id,batch_key,event_time,record) SELECT json_extract(value,'$.id'), json_extract(value,'$.key'), json_extract(value,'$.at'), json_extract(value,'$.record') FROM json_each(?) WHERE " +
              guard,
          )
          .bind(JSON.stringify(rows.slice(i, i + 70))),
      );
    }
    writes.push(
      db
        .prepare(
          "INSERT INTO sync_state(id,last_check) SELECT 1,? WHERE " +
            guard +
            " ON CONFLICT(id) DO UPDATE SET last_check=excluded.last_check",
        )
        .bind(new Date().toISOString()),
    );
    await db.batch(writes);
    await dispatchMail(env).catch(() => {});
    return reply(await stats(db));
  }
  if (!visitor || !email || email.toLowerCase() !== owner)
    return reply({ error: "Owner access required" }, 403);
  if (path === "/sync/reminder-email")
    return mailPreference(req, env, visitor, reply);
  if (path === "/sync/profile" && req.method === "GET") {
    let name = h.get("oai-authenticated-user-full-name") || "";
    if (
      h.get("oai-authenticated-user-full-name-encoding") ===
      "percent-encoded-utf-8"
    )
      try {
        name = decodeURIComponent(name);
      } catch {
        name = "";
      }
    return reply({
      name: env.PROFILE_NAME || name || email.split("@")[0],
      email,
      community: !!env.COMMUNITY_FREE_KEY,
      openai: !!(env.OPENAI_API_KEY && env.OPENAI_MODEL),
    });
  }
  if (path === "/sync/discover" && req.method === "GET")
    return reply(await listings(db));
  if (path === "/sync/review") return coachRequest(req, env, reply);
  if (path === "/sync/workspace" || path.startsWith("/sync/files/"))
    return workspace(req, env, path, visitor, reply, headers, stages);
  if (path === "/sync/mail" && req.method === "GET") {
    const state = await stats(db);
    const grouped = new Map();
    const { results } = await db
      .prepare(
        "SELECT batch_key,record FROM mailbox ORDER BY event_time DESC, message_id",
      )
      .all();
    for (const row of results) {
      const record = JSON.parse(row.record);
      if (grouped.has(row.batch_key))
        grouped.get(row.batch_key).events.push(record.events[0]);
      else grouped.set(row.batch_key, record);
    }
    return reply({ ...state, rows: [...grouped.values()] });
  }
  if (path === "/sync/settings" && req.method === "POST") {
    if (
      h.get("Origin") !== new URL(req.url).origin ||
      h.get("X-CareerOS-Settings") !== "1"
    )
      return reply({ error: "Invalid origin" }, 403);
    const { action } = await req.json();
    if (!["pause", "resume", "erase"].includes(action))
      return reply({ error: "Invalid operation" }, 400);
    const steps = [
      db
        .prepare(
          "INSERT INTO sync_state(id,last_check,paused) VALUES(1,'',?) ON CONFLICT(id) DO UPDATE SET paused=excluded.paused",
        )
        .bind(action === "resume" ? 0 : 1),
    ];
    if (action === "erase")
      steps.push(
        db
          .prepare(
            "INSERT OR IGNORE INTO object_cleanup(member,object_key,due) SELECT member,value,0 FROM workspace,json_each(workspace.objects) WHERE member=?",
          )
          .bind(visitor),
        db
          .prepare(
            "INSERT INTO workspace(member,revision,body,objects,modified) VALUES(?,?,?,?,?) ON CONFLICT(member) DO UPDATE SET revision=excluded.revision,body=excluded.body,objects=excluded.objects,modified=excluded.modified",
          )
          .bind(
            visitor,
            crypto.randomUUID(),
            JSON.stringify({
              name: "My workspace",
              jobs: [],
              docs: [],
              tasks: [],
              submissions: [],
              history: [],
              emailEnabled: false,
            }),
            "{}",
            new Date().toISOString(),
          ),
        db
          .prepare("DELETE FROM reminder_preferences WHERE member=?")
          .bind(visitor),
        db
          .prepare("DELETE FROM reminder_receipts WHERE member=?")
          .bind(visitor),
        db.prepare("DELETE FROM mailbox"),
        db.prepare("UPDATE sync_state SET last_check='' WHERE id=1"),
      );
    await db.batch(steps);
    return reply(await stats(db));
  }
  return reply({}, 404);
}
export function handler(assets) {
  return {
    async fetch(req, env) {
      const path = new URL(req.url).pathname;
      if (path.startsWith("/sync/")) {
        try {
          return await api(req, env, path);
        } catch {
          return reply({ error: "Sync unavailable" }, 503);
        }
      }
      const item = Object.hasOwn(assets, path) ? assets[path] : null;
      if (!item) return new Response("Not found", { status: 404 });
      const [type, body] = item;
      return new Response(
        type === "font/woff2" || type === "application/zip"
          ? Uint8Array.from(atob(body), (c) => c.charCodeAt(0))
          : body,
        {
          headers: {
            ...headers,
            "Content-Type": type,
            ...(path.startsWith("/assets/") &&
            /-[A-Za-z0-9_-]{8}\.(js|mjs|css|woff2)$/.test(path)
              ? { "Cache-Control": "private, max-age=31536000, immutable" }
              : {}),
            ...(path === "/careeros-offline.html"
              ? {
                  "Content-Disposition":
                    "attachment; filename=careeros-offline.html",
                }
              : {}),
            "Content-Security-Policy":
              "default-src 'self'; style-src 'self' 'unsafe-inline'; worker-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'",
          },
        },
      );
    },
  };
}
