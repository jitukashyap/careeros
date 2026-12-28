import test from "node:test";
import assert from "node:assert/strict";
import { compareText, extractHighlights, requirements } from "../src/coverage.ts";
test("Exact skill boundaries, aliases and compound terms", () => {
  const skills = requirements(
    "JavaScript, Spring Boot, C++, C#, AWS, Node.js and K8s",
  );
  assert.ok(!skills.includes("Java"));
  assert.ok(!skills.includes("Spring"));
  assert.ok(skills.includes("C++"));
  assert.equal(
    compareText("Kubernetes, Amazon Web Services, C#, NodeJS", skills).matched
      .length,
    4,
  );
  assert.equal(compareText("JavaScript and NoSQL", ["Java", "SQL"]).percent, 0);
  assert.equal(compareText("Nothing", []).percent, null);
});
test("Tailoring only selects original lines and never inserts missing terms", () => {
  const cv =
    "Maintained monitoring.\nMigrated Java services to AWS.\nEducation";
  assert.deepEqual(
    extractHighlights(cv, ["Java", "AWS", "Kafka", "Monitoring"]),
    ["Migrated Java services to AWS.", "Maintained monitoring."],
  );
  assert.deepEqual(extractHighlights(cv, ["Kafka"]), []);
});
