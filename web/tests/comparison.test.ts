import test from "node:test";
import assert from "node:assert/strict";
import { assess, versionRows } from "../src/comparison.ts";
import { generate, checkModel, summaryFor } from "../src/plan.ts";
import { fit } from "../src/fit.ts";
const cv = "Built Java services with Kafka at ExampleCorp.\nSkills: AWS";
const roles = [
  "Required: Java and Kafka. Preferred: AWS.",
  "Required: Python and AWS.",
];
test("Distinguishes priority changes, shared skills and evidence", () => {
  const a = assess(roles, cv);
  assert.deepEqual(a.winners, ["A"]);
  assert.deepEqual(
    a.skills.filter((x) => x.common).map((x) => x.term),
    ["AWS"],
  );
  assert.equal(a.skills.find((x) => x.term === "AWS")?.different, true);
  assert.equal(a.skills.find((x) => x.term === "Java")?.cells[1], undefined);
  assert.deepEqual(
    a.reports.map((x) => x.score),
    [91, 20],
  );
  assert.ok(!a.overview.includes("ExampleCorp"));
  assert.ok(!summaryFor(a.reports[0]).includes("Built"));
});
test("No winner for incomplete jobs or absent CV, ties preserved, five roles supported", () => {
  assert.deepEqual(assess(roles, "").winners, []);
  assert.deepEqual(assess([...roles, ""], cv).winners, []);
  assert.deepEqual(assess([...roles, roles[0], ...roles], cv).winners, [
    "A",
    "C",
    "D",
  ]);
  assert.equal(assess(["No skills found"], cv).reports[0].score, null);
});
test("Version table joins requirements by name after score sorting", () => {
  const rows = versionRows([fit(cv, roles[0]), fit("Skills: Java", roles[0])]);
  assert.ok(rows.every((x) => x.cells.every((c) => c.term === x.row.term)));
  assert.equal(rows.find((x) => x.row.term === "Java")?.different, true);
});
test("Free browser model uses only approved input and releases sessions on success and error", async () => {
  let destroyed = 0,
    progress = 0;
  const model = {
    availability: async () => "available" as const,
    create: async ({ monitor }: { monitor: (t: EventTarget) => void }) => {
      const t = new EventTarget();
      monitor(t);
      t.dispatchEvent(
        Object.assign(new Event("downloadprogress"), { loaded: 0.5 }),
      );
      return {
        prompt: async (s: string) => {
          assert.match(s, /Java/);
          if (s.includes("fail")) throw Error();
          return "Practice Java";
        },
        destroy: () => {
          destroyed++;
        },
      };
    },
  };
  const signal = new AbortController().signal;
  assert.equal(await checkModel(model), "available");
  assert.equal(
    await generate("Java", signal, (n) => (progress = n), model),
    "Practice Java",
  );
  assert.equal(progress, 50);
  await assert.rejects(generate("Java fail", signal, () => {}, model));
  assert.equal(destroyed, 2);
  assert.equal(
    await checkModel({
      ...model,
      availability: async () => {
        throw Error();
      },
    }),
    "unavailable",
  );
});
import { checklist } from "../src/plan.ts";
test("Device fallback distinguishes absent, partial and demonstrated skills", () => {
  assert.deepEqual(checklist(fit(cv, "")), []);
  const mixed = checklist(fit(cv, "Required: Java and AWS"));
  assert.match(mixed[0], /Java example/);
  assert.match(mixed[1], /AWS from a mention/);
  assert.match(checklist(fit(cv, "Python"))[1], /keep it off/);
  assert.match(checklist(fit(cv, "Java"))[1], /experience/);
});
