import { test } from "node:test";
import assert from "node:assert/strict";
import { empty, samples, applyJob, blank, safeLink } from "../src/model.ts";
test("saved role has one initial event and rejects stale writes", () => {
  const s = empty(),
    j = blank();
  applyJob(s, j);
  assert.equal(s.history.length, 1);
  assert.throws(() => applyJob(s, j));
  applyJob(s, { ...s.jobs[0], notes: "changed" });
  assert.equal(s.history.length, 1);
  applyJob(s, { ...s.jobs[0], stage: "Interview" });
  assert.equal(s.history.length, 2);
});
test("submission cannot be replaced and snapshot cannot drift", () => {
  const s = empty();
  applyJob(s, { ...blank(), title: "Old", resume: "a", stage: "Applied" });
  assert.throws(() => applyJob(s, { ...s.jobs[0], resume: "b" }));
  applyJob(s, { ...s.jobs[0], title: "New" });
  assert.equal(JSON.parse(s.submissions[0].snapshot).title, "Old");
});
test("closing a job cancels pending tasks without touching other jobs", () => {
  const s = samples();
  applyJob(s, { ...s.jobs[0], stage: "Closed" });
  assert.equal(s.tasks.filter((t) => t.done).length, 1);
});
test("only web links are accepted", () => {
  assert.ok(safeLink("https://example.org"));
  assert.ok(!safeLink("file:///test"));
  assert.ok(!safeLink("bad url"));
});
import { migrateExamples } from "../src/model.ts";
test("a mixed pilot workspace keeps custom data and archives only untouched templates", () => {
  const s = samples();
  s.name = "Alex Morgan";
  const userJob = { ...blank(), company: "Example", title: "Engineer" };
  applyJob(s, userJob);
  applyJob(s, { ...s.jobs[1], notes: "Real note" });
  migrateExamples(s);
  assert.equal(s.jobs.filter((x) => !x.archived).length, 2);
  assert.ok(s.jobs.some((x) => !x.archived && x.id === userJob.id));
  assert.ok(s.jobs.some((x) => !x.archived && x.notes === "Real note"));
  assert.ok(s.tasks.filter((t) => !t.done).length === 1);
});
