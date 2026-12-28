import { test } from "node:test";
import assert from "node:assert/strict";
import {
  group,
  extract,
  readFiles,
  parseInbox,
  plan,
  seed,
  thread,
  evidence,
  needsAction,
} from "../src/inbox.ts";
const receipt = {
  id: "1234aaaabbbb",
  at: "2026-12-13T01:00:00Z",
  subject: "Your application was sent to Example",
  from: "LinkedIn <jobs@linkedin.com>",
  text: "Your application was sent to Example Systems Engineer Example London View job",
};
const rejection = {
  ...receipt,
  id: "1234aaaacccc",
  at: "2026-12-15T00:00:00Z",
  subject: "Your application to Systems Engineer at Example",
  text: "Unfortunately, we will not be moving forward with your application.",
};
test("notifications match the original role, preserve links, and replay without duplication", () => {
  const rows = group([rejection, receipt]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].stage, "Closed");
  const s = seed(JSON.stringify(rows));
  assert.equal(evidence(s.jobs[0]).length, 2);
  assert.equal(plan(rows, s.jobs).length, 0);
  assert.match(thread(rows[0].events[0])!, /mail.google.com/);
});
test("a follow-up proposes an unselected update and keeps notes and manually entered dates", () => {
  const old = seed(JSON.stringify(group([receipt]))).jobs[0];
  old.notes = "Check in";
  old.applied = "2026-12-11";
  const choices = plan(group([rejection]), [old]);
  assert.equal(choices[0].selected, false);
  assert.equal(choices[0].job.notes, "Check in");
  assert.equal(choices[0].job.applied, "2026-12-11");
  assert.equal(choices[0].job.stage, "Closed");
  assert.equal(old.stage, "Applied");
});
test("exclude incomplete submissions, finance and marketing", () => {
  for (const subject of [
    "IPO application received",
    "Job alert",
    "Complete your application",
    "Your loan application",
    "5 jobs you haven't applied to",
  ])
    assert.equal(extract({ ...receipt, subject, text: "" }), undefined);
});
test("dates and links are validated before creating a job", () => {
  const rows = group([receipt]);
  rows[0].events[0].id = "javascript:alert()";
  assert.throws(() => parseInbox(JSON.stringify(rows)));
});
test("an exported message is deduplicated, does not keep its body and does not invent a date", async () => {
  const f = new File(
    [
      "From: Talent <hr@example.org>\r\nSubject: Thank you for applying to Example\r\nDate: Sat, 12 Dec 2026 00:15:00 +0000\r\n\r\nWe received your application for Data Engineer. Your assessments are ready. confidential text",
    ],
    "example.eml",
  );
  const r = await readFiles([f, f]);
  const s = seed(JSON.stringify(r));
  assert.equal(s.jobs.length, 1);
  assert.equal(s.jobs[0].applied, "");
  assert.ok(needsAction(s.jobs[0]));
  assert.doesNotMatch(JSON.stringify(s), /confidential/);
});
