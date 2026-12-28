import test from "node:test";
import assert from "node:assert/strict";
import { fit } from "../src/fit.ts";
import { rank, market, type Posting } from "../src/jobs.ts";
import { blank } from "../src/model.ts";
test("Weights required examples over mentions and treats preferred items separately", () => {
  const r = fit(
    "Built a Java service for checkout.\nSkills: AWS\nLearning Kafka",
    "Required: Java and Kafka\nPreferred: AWS",
  );
  assert.equal(r.score, 49);
  assert.equal(r.gaps[0].term, "Kafka");
  assert.equal(r.weak[0].term, "AWS");
  assert.equal(r.proven[0].term, "Java");
  assert.deepEqual(r.top, ["Built a Java service for checkout."]);
  assert.equal(r.focus, "Backend");
});
test("Synonyms and custom skills match only real words", () => {
  const r = fit(
    "Implemented an API with Postgres.\nSkills: JavaScript, NoSQL, StorageX",
    "Must have PostgreSQL, SQL, Java, StorageX",
    ["PostgreSQL", "SQL", "Java", "StorageX"],
  );
  assert.equal(r.proven[0].term, "PostgreSQL");
  assert.deepEqual(
    r.gaps.map((x) => x.term),
    ["SQL", "Java"],
  );
  assert.equal(r.weak[0].term, "StorageX");
  assert.equal(fit("foo", "Unknown").score, null);
});
test("Discovery ranks skill evidence, deduplicates URLs, flags previously tracked roles and stretch roles", () => {
  const a: Posting = {
    title: "Java developer",
    description: "Built a Java service",
    location: "Bangalore",
    experience: "2-3 years",
    posted: "2026-12-11",
    company: "Example",
    source: "Lever",
    url: "https://jobs.lever.co/a",
    mode: "",
  };
  const b = {
    ...a,
    url: "https://jobs.lever.co/b",
    title: "Senior engineer",
    experience: "6+ years",
  };
  const c = { ...a, url: "https://jobs.lever.co/c", company: "Another" };
  const rows = rank(
    [b, c, a, a, { ...a, url: "javascript:void(0)" }],
    [{ ...blank(), url: c.url }],
    ["Java"],
    "developer,engineer",
    "Bengaluru",
    "Lever",
    3,
  );
  assert.equal(rows.length, 3);
  assert.equal(rows[0].p, a);
  assert.equal(rows[1].stretch, true);
  assert.ok(rows[2].tracked);
  assert.equal(market([a, b], ["Java"]).count, 2);
});
test("Machine learning and deep learning work are evidence, learning a new skill is not", () => {
  const r = fit(
    "Built machine learning pipelines for recommendations.\nDeveloped deep learning models for text.\nCurrently learning Java",
    "Machine learning, deep learning, Java",
  );
  assert.equal(r.proven.length, 2);
  assert.equal(r.gaps[0].term, "Java");
});
test("An example in the selected résumé ranks ahead of a skills list mention", () => {
  const a: Posting = {
    title: "Engineer",
    description: "Kafka",
    location: "India",
    experience: "",
    posted: "",
    company: "Example",
    source: "Lever",
    url: "https://jobs.lever.co/a",
    mode: "",
  };
  const b = { ...a, url: "https://jobs.lever.co/b", description: "Java" };
  const ranked = rank(
    [a, b],
    [],
    ["Java", "Kafka"],
    "",
    "",
    "",
    -1,
    "Skills: Kafka\nDeveloped a Java service to reconcile payments.",
  );
  assert.equal(ranked[0].p, b);
  assert.deepEqual(ranked[0].demonstrated, ["Java"]);
});
