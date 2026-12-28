import { test } from "node:test";
import assert from "node:assert/strict";
import { blank, type Job, type Task } from "../src/model.ts";
import {
  defaultFilters,
  indexTracker,
  searchTracker,
  views,
} from "../src/tracker.ts";
const viewed = JSON.stringify([
  {
    id: "0123456789",
    at: "2026-10-22T03:00:00Z",
    source: "Portal",
    kind: "Viewed",
  },
]);
const j: Job = {
  ...blank(),
  company: "Alpha",
  title: "Engineer",
  mode: "Hybrid",
  stage: "Interview",
  mail: viewed,
};
const rows = [
  j,
  { ...j, id: "2", stage: "Closed" as const },
  { ...j, id: "3", archived: true },
  {
    ...j,
    id: "4",
    company: "Beta",
    stage: "Applied" as const,
    mail: viewed.replace("Viewed", "Interview invited"),
  },
];
const tasks: Task[] = ["2026-09-21", "2026-09-12", "2026-09-01"].map(
  (due, i) => ({
    title: "Call",
    job: "4",
    id: String(i),
    done: i === 2,
    version: 1,
    due,
  }),
);
const index = indexTracker(rows, tasks);
test("Every tab total matches visible rows, closed and archived views stay separate", () => {
  for (const tab of views)
    assert.equal(
      searchTracker(index, tab, "", defaultFilters, "Last updated").length,
      index.counts[tab],
    );
  assert.deepEqual(index.counts, {
    Active: 2,
    All: 3,
    Closed: 1,
    Review: 0,
    Requests: 1,
    Viewed: 1,
    Archived: 1,
  });
  assert.equal(index.stages.Interview, 1);
});
test("Search includes the mail source and filters intersect with current stage", () => {
  const value = searchTracker(
    index,
    "All",
    " Portal ",
    { ...defaultFilters, stage: "Interview", mode: "Hybrid" },
    "Company",
  );
  assert.deepEqual(
    value.map((x) => x.job.id),
    [j.id],
  );
  assert.equal(
    searchTracker(
      index,
      "All",
      "alpha",
      { ...defaultFilters, hasTask: true },
      "Company",
    ).length,
    0,
  );
});
test("Next reminder sort excludes completed tasks and preserves input", () => {
  assert.equal(index.pending.get("4")?.due, "2026-09-12");
  assert.equal(
    searchTracker(index, "All", "", defaultFilters, "Next reminder")[0].job
      .company,
    "Beta",
  );
  assert.equal(tasks[0].due, "2026-09-21");
});
