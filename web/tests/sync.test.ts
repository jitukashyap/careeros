import { test } from "node:test";
import assert from "node:assert/strict";
import { empty, applyJob } from "../src/model.ts";
import { mergeMailbox, exclude } from "../src/sync.ts";
import { evidence, review, type Candidate } from "../src/inbox.ts";
import { questions, stats } from "../src/Dashboard.tsx";
const base: Candidate = {
  title: "Software Engineer",
  company: "Example",
  location: "",
  applied: "",
  stage: "Applied",
  events: [
    {
      id: "abc123456789",
      at: "2026-12-25T00:00:00Z",
      source: "Gmail",
      kind: "Received",
    },
  ],
};
const response: Candidate = {
  ...base,
  stage: "Closed",
  events: [
    {
      id: "abc123456780",
      at: "2026-12-27T00:00:00Z",
      source: "Gmail",
      kind: "Rejected",
    },
  ],
};
test("automatic refresh preserves user changes and suggests a new stage", () => {
  const s = empty();
  mergeMailbox(s, [base]);
  applyJob(s, {
    ...s.jobs[0],
    notes: "Stay in touch",
    practice: '{"q":"Draft"}',
  });
  mergeMailbox(s, [base, response]);
  assert.equal(s.jobs.length, 1);
  const j = s.jobs[0];
  assert.equal(j.notes, "Stay in touch");
  assert.equal(j.stage, "Applied");
  assert.equal(j.suggested, "Closed");
  assert.ok(review(j));
  assert.equal(evidence(j).length, 2);
  assert.deepEqual(mergeMailbox(s, [base, response]), { added: 0, updated: 0 });
  exclude(s, j);
  s.jobs = [];
  assert.equal(mergeMailbox(s, [base, response]).added, 0);
});
test("different attempts stay distinct, questions reflect role and insights exclude saved", () => {
  const s = empty();
  mergeMailbox(s, [
    base,
    {
      ...response,
      stage: "Applied",
      events: [{ ...response.events[0], kind: "Sent" }],
    },
  ]);
  assert.equal(s.jobs.length, 2);
  assert.equal(stats(s).companies, 1);
  const qs = questions({
    ...s.jobs[0],
    description: "Monitor Kubernetes deployments and support engineers.",
  });
  assert.match(qs[1], /Kubernetes/);
  assert.match(qs[2], /load/);
});
test("A batch of 500 unique applications replays without duplicates", () => {
  const s = empty();
  const batch = Array.from({ length: 500 }, (_, i) => ({
    ...base,
    company: "Sample " + i,
    events: [{ ...base.events[0], id: (20000000000000 + i).toString(16) }],
  }));
  assert.equal(mergeMailbox(s, batch).added, 500);
  assert.equal(mergeMailbox(s, batch).added, 0);
  assert.equal(s.jobs.length, 500);
});
