import test from "node:test";
import assert from "node:assert/strict";
import { applyJob, empty, blank } from "../src/model.ts";
import { cohort, discover } from "../src/outcomes.ts";
test("Count a reached stage once, separate closures and handle missing dates", () => {
  const s = empty();
  applyJob(s, {
    ...blank(),
    stage: "Interview",
    applied: "2026-12-15",
    description: "AWS and Java, Java",
  });
  for (const stage of ["Applied", "Interview", "Closed"] as const)
    applyJob(s, { ...s.jobs[0], stage });
  applyJob(s, { ...blank(), stage: "Closed" });
  const x = cohort(s, 0);
  assert.equal(x.interview, 1);
  assert.equal(x.closed, 2);
  assert.equal(x.rejected, 0);
  assert.equal(x.unknown, 1);
  assert.equal(x.common.find(([k]) => k === "Java")?.[1], 1);
  assert.equal(cohort(s, 30, Date.parse("2026-12-29")).total, 1);
});
test("Saved matches exclude archived, applied and unrelated roles", () => {
  const j = { ...blank(), title: "Java developer" };
  assert.equal(
    discover(
      [
        j,
        { ...j, stage: "Applied" },
        { ...j, archived: true },
        { ...j, title: "JavaScript engineer" },
      ],
      ["java"],
    ).length,
    1,
  );
});
