import test from "node:test";
import assert from "node:assert/strict";
import { calendar, alertsDue } from "../src/calendar.ts";
import { uid } from "../src/model.ts";
const task = {
  id: uid(),
  title: "Interview, Bengaluru; A\nSUMMARY:extra " + "नमस्ते".repeat(20),
  done: false,
  job: uid(),
  due: "2026-12-28T15:00:00+05:30",
  version: 1,
};
test("Calendar export uses UTC, folds long UTF-8 safely and excludes completed tasks", () => {
  const result = calendar([task, { ...task, id: uid(), done: true }]);
  assert.ok(result.includes("DTSTART:20261228T093000Z"));
  assert.equal(result.match(/BEGIN:VEVENT/g)?.length, 1);
  assert.equal(result.match(/\r\nSUMMARY:/g)?.length, 1);
  assert.ok(
    result.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75),
  );
  assert.ok(result.includes("Interview\\, Bengaluru\\;"));
  assert.ok(!result.includes(task.job));
});
test("Alerts only fire once per due reminder version", () => {
  const now = Date.parse(task.due),
    seen = new Set([task.id + "/1"]);
  assert.deepEqual(alertsDue([task], now - 1, new Set()), []);
  assert.deepEqual(alertsDue([task], now, seen), []);
  assert.equal(alertsDue([{ ...task, version: 2 }], now, seen).length, 1);
  assert.deepEqual(alertsDue([{ ...task, done: true }], now, new Set()), []);
});
