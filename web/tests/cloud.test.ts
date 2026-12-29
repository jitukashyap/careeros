import { test } from "node:test";
import assert from "node:assert/strict";
import { migrateLegacy, mutate, readCloud, request } from "../src/cloud.ts";
import { applyJob, empty, blank, uid, iso } from "../src/model.ts";
import { mergeMailbox } from "../src/sync.ts";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
// @ts-ignore JS Worker with platform bindings
import { handler } from "../worker/index.js";
function fixture() {
  const d = new DatabaseSync(":memory:");
  for (const f of fs
    .readdirSync("drizzle")
    .filter((x) => x.endsWith(".sql"))
    .sort())
    d.exec(fs.readFileSync("drizzle/" + f, "utf8"));
  const db = {
    prepare(sql: string) {
      const q = d.prepare(sql);
      let p: any[] = [];
      return {
        bind(...args: any[]) {
          p = args;
          return this;
        },
        first: () => q.get(...p),
        all: () => ({ results: q.all(...p) }),
        run: () => ({ meta: q.run(...p) }),
      };
    },
    batch(ops: any[]) {
      d.exec("BEGIN");
      try {
        const results = ops.map((x) => x.run());
        d.exec("COMMIT");
        return results;
      } catch (e) {
        d.exec("ROLLBACK");
        throw e;
      }
    },
  };
  const objects = new Map<string, ArrayBuffer>();
  const bucket = {
    get: (k: string) => (objects.has(k) ? { body: objects.get(k) } : null),
    put: (k: string, v: ArrayBuffer) => objects.set(k, v),
    delete: (ks: string[]) => ks.forEach((k) => objects.delete(k)),
  };
  const worker = handler({});
  const call = async (
    path: string,
    init: RequestInit = {},
    member = "a",
    origin = "https://test.example",
  ) => {
    const headers = new Headers(init.headers);
    if (member) {
      headers.set("oai-authenticated-user-id", member);
      headers.set("oai-authenticated-user-email", "owner@example.org");
    }
    if (init.method === "POST") headers.set("Origin", origin);
    return worker.fetch(
      new Request("https://test.example" + path, { ...init, headers }),
      { DB: db, BUCKET: bucket, TRACKER_OWNER: "owner@example.org" },
    );
  };
  return { call, objects, bucket };
}
const w = "/sync/workspace";
const post = (s: object, rev = "new") => ({
  method: "POST",
  body: JSON.stringify(s),
  headers: {
    "Content-Type": "application/json",
    "X-CareerOS-Workspace": "1",
    "If-Match": rev,
  },
});
test("Private workspace rejects anonymous, cross-origin, stale and invalid writes", async () => {
  const { call } = fixture();
  assert.equal((await call(w, {}, "")).status, 403);
  assert.equal(
    (await call(w, post(empty()), "a", "https://elsewhere.example")).status,
    403,
  );
  assert.equal((await call(w, post({}))).status, 400);
  assert.equal(
    (await call(w, post({ ...empty(), name: "first" }))).status,
    200,
  );
  assert.equal((await call(w, post(empty()))).status, 409);
  assert.equal((await (await call(w)).json()).state.name, "first");
  assert.equal((await (await call(w, {}, "b")).json()).state, null);
  const first = await (await call(w)).json();
  const writes = await Promise.all(
    ["one", "two"].map((name) =>
      call(w, post({ ...empty(), name }, first.revision)),
    ),
  );
  assert.deepEqual(writes.map((r: Response) => r.status).sort(), [200, 409]);
});
test("Two clients share jobs, reminders, drafts and PDFs, recover from a failed upload and remove files", async (t) => {
  const { call, objects, bucket } = fixture();
  t.mock.method(globalThis, "fetch", call);
  const job = {
    ...blank(),
    company: "Sample",
    title: "Developer",
    practice: '{"Example":"Answer"}',
  };
  await mutate((s) => {
    applyJob(s, job);
    s.tasks.push({
      id: uid(),
      job: job.id,
      title: "Call",
      version: 1,
      done: false,
      due: iso(),
    });
  });
  const saved = (await readCloud()).state!;
  assert.equal(saved.jobs[0].practice, job.practice);
  assert.equal(saved.tasks.length, 1);
  const id = uid();
  const upload = (body: string) =>
    mutate((s) => {
      s.files[id] = new Blob([body]);
      s.docs.push({
        id,
        name: "cv.pdf",
        size: s.files[id].size,
        created: iso(),
      });
    });
  await assert.rejects(upload("bad"));
  const savedPut = bucket.put;
  bucket.put = () => {
    throw Error("Storage unavailable");
  };
  await assert.rejects(upload("%PDF-1.5"));
  assert.equal((await readCloud()).state?.docs.length, 0);
  bucket.put = savedPut;
  await upload("%PDF-1.5");
  assert.equal(await (await request("files/" + id)).text(), "%PDF-1.5");
  assert.equal((await call("/sync/files/" + id, {}, "b")).status, 404);
  await mutate((s) => applyJob(s, { ...s.jobs[0], resume: id }));
  await assert.rejects(
    mutate((s) => {
      s.submissions[0].snapshot = "changed";
    }),
  );
  await mutate((s) => Object.assign(s, empty()));
  assert.equal(objects.size, 0);
  assert.equal((await call("/sync/files/" + id)).status, 404);
});
test("Legacy migration matches Gmail IDs and preserves existing edits across replays", () => {
  const a = empty(),
    b = empty();
  for (const s of [a, b])
    mergeMailbox(s, [
      {
        company: "Sample",
        title: "Engineer",
        applied: "",
        stage: "Applied",
        location: "",
        events: [
          { id: "abcde123456789", at: iso(), source: "Gmail", kind: "Sent" },
        ],
      },
    ]);
  const id = b.jobs[0].id;
  applyJob(a, { ...a.jobs[0], notes: "device" });
  a.tasks.push({
    job: a.jobs[0].id,
    id: uid(),
    done: false,
    due: iso(),
    version: 1,
    title: "Call",
  });
  assert.equal(migrateLegacy(b, a), 0);
  assert.equal(b.jobs.length, 1);
  assert.equal(b.tasks[0].job, id);
  assert.equal(b.jobs[0].notes, "device");
  applyJob(b, { ...b.jobs[0], notes: "server" });
  migrateLegacy(b, a);
  assert.equal(b.jobs[0].notes, "server");
  assert.equal(b.tasks.length, 1);
});
test("Erase invalidates pending inbox merges and removes PDF references", async (t) => {
  const { call, objects } = fixture();
  t.mock.method(globalThis, "fetch", call);
  const pdf = uid();
  await mutate((s) => {
    applyJob(s, { ...blank(), title: "Role", company: "Co" });
    s.docs.push({ id: pdf, name: "cv.pdf", size: 5, created: iso() });
    s.files[pdf] = new Blob(["%PDF-"]);
  });
  const pending = await readCloud();
  const response = await call("/sync/settings", {
    method: "POST",
    headers: { "X-CareerOS-Settings": "1", "Content-Type": "application/json" },
    body: JSON.stringify({ action: "erase" }),
  });
  assert.equal(response.status, 200);
  await assert.rejects(
    mutate((s) => {
      s.name = "stale";
    }, pending),
  );
  assert.equal((await readCloud()).state?.jobs.length, 0);
  assert.equal(objects.size, 0);
  assert.equal((await call("/sync/files/" + pdf)).status, 404);
});
test("Invalid answer structure and unsupported links are rejected", async () => {
  const { call } = fixture();
  for (const change of [
    { practice: '{"q":1}' },
    { url: "file:///etc/example" },
  ]) {
    const s = empty();
    applyJob(s, {
      ...blank(),
      title: "Developer",
      company: "Sample",
      ...change,
    });
    assert.equal((await call(w, post(s))).status, 400);
  }
});
test("Private contact and offer fields round trip, invalid deadlines fail", async () => {
  const { call } = fixture();
  const s = empty();
  applyJob(s, {
    ...blank(),
    company: "Example",
    title: "Engineer",
    contact: "Sam",
    referral: "Former colleague",
    offer: "Annual bonus",
    deadline: "2027-02-29",
  });
  assert.equal((await call(w, post(s))).status, 400);
  s.jobs[0].deadline = "2027-02-28";
  assert.equal((await call(w, post(s))).status, 200);
  const after = await (await call(w)).json();
  assert.equal(after.state.jobs[0].offer, "Annual bonus");
  assert.equal(after.state.jobs[0].contact, "Sam");
});
