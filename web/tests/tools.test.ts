import { test } from "node:test";
import assert from "node:assert/strict";
import { parseClip } from "../src/clip.ts";
import { plainDraft, writingNotes } from "../src/writing.ts";
import { googleEvent } from "../src/calendar.ts";
import { resumeText } from "../src/resume.ts";
import { readFileSync } from "node:fs";
test("Clip import only projects editable posting fields", () => {
  const base = {
    format: "careeros-job-v1",
    company: " Example ",
    title: "Developer",
    description: "Java",
    location: "Remote",
    stage: "Applied",
    notes: "private",
    resume: "file",
  };
  const parse = (url: string) => parseClip(JSON.stringify({ ...base, url }));
  for (const url of [
    "javascript:alert(1)",
    "https://name@host.test",
    "http://example.org",
  ])
    assert.throws(() => parse(url));
  assert.deepEqual(parse("https://example.org/job"), {
    company: "Example",
    title: "Developer",
    url: "https://example.org/job",
    location: "Remote",
    description: "Java",
  });
  const manifest = JSON.parse(readFileSync("extension/manifest.json", "utf8"));
  assert.deepEqual(manifest.permissions, ["activeTab", "scripting"]);
  assert.ok(!manifest.host_permissions);
});
test("Wording changes only drafts and preserves dates and quantities", () => {
  const raw =
    "2022 \u2014 2025\nUtilized Java \u2014 processed 17 events in order to test retries.";
  const draft = plainDraft(raw);
  assert.equal(
    draft,
    "2022 to 2025\nUsed Java, processed 17 events to test retries.",
  );
  assert.equal(plainDraft(draft), draft);
  assert.ok(writingNotes(raw).length > 0);
  assert.ok(
    writingNotes("Results-driven engineer responsible for testing.").length >=
      2,
  );
});
test("Calendar template excludes job names, notes, identifiers and addresses", () => {
  const url = new URL(
    googleEvent({
      id: "sensitive",
      title: "sensitive",
      job: "sensitive",
      version: 1,
      done: false,
      due: "2026-12-31T09:00:00+05:30",
    }),
  );
  assert.equal(url.host, "calendar.google.com");
  assert.equal(
    url.searchParams.get("dates"),
    "20261231T033000Z/20261231T034500Z",
  );
  assert.ok(!url.href.includes("sensitive"));
});
test("Local resume import checks input length and rejects invalid archives", async () => {
  assert.equal(
    await resumeText(new Blob([" Built APIs "]), "cv.TXT"),
    "Built APIs",
  );
  await assert.rejects(resumeText(new Blob(["bad"]), "cv.docx"));
  await assert.rejects(resumeText(new Blob(["x".repeat(60001)]), "cv.txt"));
});
import { indiaRegion } from "../src/jobs.ts";
test("Region filter distinguishes US remote and India without inferring work authorization", () => {
  for (const city of [
    "Remote, USA",
    "Remote, EMEA",
    "Indianapolis",
    "Indiana",
    "London",
  ])
    assert.equal(indiaRegion(city), false);
  for (const city of ["Bangalore", "Remote, India", "Anywhere", "Remote, APAC"])
    assert.equal(indiaRegion(city), true);
});
