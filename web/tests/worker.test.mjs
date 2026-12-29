import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import { handler } from "../worker/index.js";
function fixture(extra = {}) {
  const d = new DatabaseSync(":memory:");
  d.exec(fs.readFileSync("drizzle/0000_inbox.sql", "utf8"));
  d.exec(fs.readFileSync("drizzle/0001_workspace.sql", "utf8"));
  d.exec(fs.readFileSync("drizzle/0002_discovery.sql", "utf8"));
  d.exec(fs.readFileSync("drizzle/0003_tools.sql", "utf8"));
  const db = {
    prepare(sql) {
      const q = d.prepare(sql);
      let params = [];
      return {
        bind(...args) {
          params = args;
          return this;
        },
        first() {
          return q.get(...params);
        },
        all() {
          return { results: q.all(...params) };
        },
        run() {
          return q.run(...params);
        },
      };
    },
    batch(stmts) {
      d.exec("begin");
      try {
        const results = stmts.map((s) => ({ meta: s.run() }));
        d.exec("commit");
        return results;
      } catch (e) {
        d.exec("rollback");
        throw e;
      }
    },
  };
  const w = handler({});
  return async (path, headers, body) =>
    w.fetch(
      new Request("https://example.org/sync/" + path, {
        method: body ? "POST" : "GET",
        headers,
        body: body ? JSON.stringify(body) : undefined,
      }),
      { DB: db, TRACKER_OWNER: "user@example.org", ...extra },
    );
}
const owner = {
  "oai-authenticated-user-id": "abc",
  "oai-authenticated-user-email": "user@example.org",
};
const write = { "X-CareerOS-Sync": "1", "Content-Type": "application/json" };
const control = {
  ...owner,
  Origin: "https://example.org",
  "X-CareerOS-Settings": "1",
};
const data = {
  action: "update",
  account: "user@example.org",
  rows: [
    {
      company: "Sample",
      title: "Engineer",
      stage: "Applied",
      body: "must not persist",
      events: [
        {
          id: "0123456789abc",
          at: "2026-12-14T00:00:00Z",
          source: "Gmail",
          kind: "Sent",
        },
      ],
    },
  ],
};
test("read limited to owner, service cannot read or return content", async () => {
  const call = fixture();
  for (const h of [
    {},
    write,
    { ...owner, "oai-authenticated-user-email": "other@example.org" },
  ])
    assert.equal((await call("mail", h)).status, 403);
  assert.equal(
    (await call("ingest", { ...owner, ...write }, data)).status,
    403,
  );
  assert.equal(
    (await call("ingest", write, { ...data, account: "other@example.org" }))
      .status,
    403,
  );
  for (let i = 0; i < 2; i++) {
    const output = await (await call("ingest", write, data)).json();
    assert.equal(output.messages, 1);
    assert.ok(!output.rows);
  }
  const saved = await (await call("mail", owner)).json();
  assert.equal(saved.rows.length, 1);
  assert.ok(!JSON.stringify(saved).includes("must not persist"));
});
test("origin, pause, resume, bad batches and erasure", async () => {
  const call = fixture();
  assert.equal(
    (
      await call(
        "settings",
        { ...control, Origin: "https://example.net" },
        { action: "erase" },
      )
    ).status,
    403,
  );
  assert.equal(
    (await call("ingest", write, { ...data, rows: [...data.rows, {}] })).status,
    400,
  );
  await call("settings", control, { action: "pause" });
  assert.equal((await (await call("ingest", write, data)).json()).paused, true);
  await call("settings", control, { action: "resume" });
  assert.equal((await (await call("ingest", write, data)).json()).messages, 1);
  assert.equal(
    (await (await call("settings", control, { action: "erase" })).json())
      .messages,
    0,
  );
});
test("Profile and public job inventory require owner identity", async () => {
  const call = fixture();
  assert.equal((await call("profile", {})).status, 403);
  assert.equal((await call("discover", {})).status, 403);
  const res = await call("profile", {
    ...owner,
    "oai-authenticated-user-full-name": "Test Owner",
  });
  assert.deepEqual(await res.json(), {
    name: "Test Owner",
    email: "user@example.org",
    community: false,
    openai: false,
  });
});
test("Only allowlisted portals enter discovery. Cache serves the second scan", async (t) => {
  const call = fixture();
  const row = {
    company: "Sample",
    title: "Java developer",
    url: "https://www.asaitech.in/jobs/a",
    posted: "2026-12-03",
  };
  assert.equal(
    (
      await call("ingest", write, {
        action: "catalog",
        rows: [{ ...row, url: "https://www.asaitech.in.example.org/a" }],
      })
    ).status,
    400,
  );
  assert.equal(
    (await call("ingest", write, { action: "catalog", rows: [row] })).status,
    200,
  );
  const stub = t.mock.method(globalThis, "fetch", async (address) => {
    assert.ok(!address.includes("example.org"));
    return Response.json(
      address.includes("lever.co")
        ? [
            {
              text: "Software Engineer",
              categories: { location: "Bengaluru" },
              hostedUrl: "https://jobs.lever.co/test/job",
              description: "<p>Java</p>",
            },
          ]
        : { jobs: [] },
    );
  });
  const data = await (await call("discover", owner)).json();
  assert.equal(data.jobs[0].description, "Java");
  assert.equal(data.jobs.at(-1).source, "ASAI");
  const n = stub.mock.callCount();
  assert.ok(n > 2);
  assert.equal(
    (await (await call("discover", owner)).json()).feeds[0].status,
    "cached",
  );
  assert.equal(stub.mock.callCount(), n);
});
test("Free coaching requires explicit request, correct origin and a key. No paid routing", async (t) => {
  const call = fixture(),
    headers = {
      ...owner,
      Origin: "https://example.org",
      "X-CareerOS-Review": "1",
      "Content-Type": "application/json",
    };
  const stub = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
    const body = JSON.parse(init.body);
    assert.equal(body.model, "openrouter/free");
    assert.equal(body.provider.data_collection, "deny");
    assert.equal(body.messages[1].content, "Java missing");
    assert.ok(!init.body.includes("example.org"));
    return Response.json({ choices: [{ message: { content: "Test" } }] });
  });
  const input = {
    mode: "Personal",
    key: "sk-or-" + "x".repeat(20),
    summary: "Java missing",
  };
  for (const mode of ["Offline", "Basic", "Community"])
    assert.ok(
      (await call("review", headers, { ...input, mode })).status >= 400,
    );
  assert.equal(
    (
      await call(
        "review",
        { ...headers, Origin: "https://another.example.org" },
        input,
      )
    ).status,
    403,
  );
  assert.equal(stub.mock.callCount(), 0);
  assert.equal((await call("review", headers, input)).status, 200);
  assert.equal(stub.mock.callCount(), 1);
});
test("Only fingerprinted static files are cacheable, workspace responses stay private", async () => {
  const app = handler({
    "/assets/main-Ab1c_3-d.js": ["application/javascript", "export default {}"],
    "/": ["text/html", "hello"],
  });
  for (const path of ["/", "/sync/profile", "/assets/main-Ab1c_3-d.js"]) {
    const res = await app.fetch(new Request("https://example.org" + path), {
      TRACKER_OWNER: "test@example.org",
    });
    assert.equal(
      res.headers.get("Cache-Control"),
      path.startsWith("/assets/")
        ? "private, max-age=31536000, immutable"
        : "private, no-store",
    );
  }
});
test("Paid review needs owner, credentials, Personal mode and per-request approval, capped at five", async (t) => {
  const call = fixture({ OPENAI_API_KEY: "dummy", OPENAI_MODEL: "configured" });
  const h = {
    ...owner,
    Origin: "https://example.org",
    "X-CareerOS-Review": "1",
    "Content-Type": "application/json",
  };
  const body = {
    mode: "Personal",
    provider: "openai",
    summary: "Java mentioned",
    confirmed: true,
  };
  const stub = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, "https://api.openai.com/v1/responses");
    assert.equal(init.headers.Authorization, "Bearer dummy");
    const data = JSON.parse(init.body);
    assert.equal(data.store, false);
    assert.equal(data.input, body.summary);
    assert.equal(data.model, "configured");
    return Response.json({
      status: "completed",
      output: [
        { type: "reasoning" },
        { type: "message", content: [{ type: "output_text", text: "Test" }] },
      ],
    });
  });
  assert.equal((await fixture()("review", h, body)).status, 503);
  assert.equal((await call("review", {}, body)).status, 403);
  assert.equal(
    (await call("review", h, { ...body, confirmed: false })).status,
    400,
  );
  assert.equal(
    (await call("review", h, { ...body, mode: "Community" })).status,
    400,
  );
  assert.equal(stub.mock.callCount(), 0);
  for (let i = 0; i < 5; i++)
    assert.deepEqual(await (await call("review", h, body)).json(), {
      answer: "Test",
    });
  assert.equal((await call("review", h, body)).status, 429);
  assert.equal(stub.mock.callCount(), 5);
});
test("Hosted reminder mail only goes to owner after opt-in. Retry, deduplication and erasure", async (t) => {
  const call = fixture({
    RESEND_API_KEY: "dummy",
    REMINDER_FROM: "no-reply@example.org",
  });
  const h = { ...control, "Content-Type": "application/json" };
  const pref = "reminder-email";
  assert.equal((await call(pref, owner, { enabled: true })).status, 403);
  assert.equal((await fixture()(pref, h, { enabled: true })).status, 503);
  const now = Date.now(),
    job = crypto.randomUUID();
  t.mock.method(Date, "now", () => now);
  const stub = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, "https://api.resend.com/emails");
    assert.deepEqual(JSON.parse(init.body).to, ["user@example.org"]);
    assert.ok(!init.body.includes("sensitive"));
    return stub.mock.callCount() === 0
      ? new Response("", { status: 503 })
      : Response.json({ id: "ok" });
  });
  const task = (offset, done = false) => ({
    id: crypto.randomUUID(),
    job,
    title: "sensitive",
    done,
    due: new Date(now + offset).toISOString(),
    version: 1,
  });
  const state = {
    name: "Account",
    jobs: [
      {
        id: job,
        version: 1,
        title: "sensitive",
        company: "sensitive",
        location: "",
        mode: "",
        salary: "",
        url: "",
        description: "",
        notes: "",
        applied: "",
        resume: "",
        stage: "Saved",
        archived: false,
        created: new Date(),
        updated: new Date(),
      },
    ],
    docs: [],
    history: [],
    submissions: [],
    tasks: [task(-10), task(50), task(60, true), task(5000)],
  };
  assert.equal(
    (
      await call(
        "workspace",
        { ...h, "X-CareerOS-Workspace": "1", "If-Match": "new" },
        state,
      )
    ).status,
    200,
  );
  const sync = () => call("ingest", write, { ...data, rows: [] });
  await sync();
  assert.equal(stub.mock.callCount(), 0);
  assert.equal(
    (await call(pref, h, { enabled: true, to: "other@example.org" })).status,
    200,
  );
  Date.now.mock.mockImplementation(() => now + 1000);
  await sync();
  await sync();
  await sync();
  assert.equal(stub.mock.callCount(), 2);
  const keys = stub.mock.calls.map(
    (x) => x.arguments[1].headers["Idempotency-Key"],
  );
  assert.equal(keys[0], keys[1]);
  assert.ok(keys[0].includes(state.tasks[1].id));
  await call(pref, h, { enabled: false });
  Date.now.mock.mockImplementation(() => now + 6000);
  await sync();
  assert.equal(stub.mock.callCount(), 2);
  await call(pref, h, { enabled: true });
  await call("settings", control, { action: "erase" });
  assert.equal((await (await call(pref, owner)).json()).enabled, false);
});
import { normalizePosting } from "../worker/portals.js";
test("Jobicy keeps attribution, plain text and canonical URLs, rejects expired and foreign links", () => {
  const p = {
    id: 42,
    url: "https://jobicy.com/jobs/42",
    jobGeo: "Anywhere",
    companyName: "Example",
    jobTitle: "Engineer",
    jobDescription: "<p>Java</p>",
    pubDate: "2026-01-01T00:00:00Z",
  };
  const job = normalizePosting("Jobicy", "", p);
  assert.equal(job.company, "Example");
  assert.equal(job.source, "Jobicy");
  assert.equal(job.description, "Java");
  assert.equal(job.mode, "Remote");
  assert.equal(job.url, p.url);
  assert.equal(
    normalizePosting("Jobicy", "", {
      ...p,
      url: "https://jobicy.com.example.org/",
    }),
    null,
  );
  assert.equal(
    normalizePosting("Jobicy", "", { ...p, expiryDate: "2021-01-01" }),
    null,
  );
});
test("Clipper is a downloadable ZIP with the original bytes", async () => {
  const app = handler({
    "/careeros-clipper.zip": ["application/zip", btoa("PK\u0003\u0004")],
  });
  const file = await app.fetch(
    new Request("https://example.org/careeros-clipper.zip"),
    {},
  );
  assert.equal(file.headers.get("content-type"), "application/zip");
  assert.deepEqual(
    [...new Uint8Array(await file.arrayBuffer())],
    [80, 75, 3, 4],
  );
});
