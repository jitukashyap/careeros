import { test } from "node:test";
import assert from "node:assert/strict";
import { reviewAnswer } from "../src/reviewAnswer.ts";
import { blank } from "../src/model.ts";
const job = {
  ...blank(),
  company: "Example",
  description: "Run services on Kubernetes",
};
test("A follow-up targets the first gap, then the skill in a complete example", () => {
  assert.match(
    reviewAnswer(job, 2, "During an incident we fixed it").next,
    /personally/,
  );
  assert.match(
    reviewAnswer(
      job,
      2,
      "During an incident I chose K8s because of capacity and reduced failures.",
    ).next,
    /Kubernetes/,
  );
  assert.match(reviewAnswer(job, 0, "I like this role.").next, /Example/);
});
test("Questions to ask the team get a different review", () => {
  assert.equal(
    reviewAnswer(job, 4, "How does the team measure success?").found.length,
    3,
  );
  assert.equal(reviewAnswer(job, 1, "word ".repeat(261)).long, true);
});
