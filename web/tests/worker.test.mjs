import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import { handler } from "../worker/index.js";
function fixture() {
  const d = new DatabaseSync(":memory:");
  d.exec(fs.readFileSync("drizzle/0000_inbox.sql", "utf8"));
  d.exec(fs.readFileSync("drizzle/0001_workspace.sql", "utf8"));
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
        stmts.forEach((s) => s.run());
        d.exec("commit");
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
      { DB: db, TRACKER_OWNER: "user@example.org" },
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
