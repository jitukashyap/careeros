import type { State, Job } from "./model.ts";
import { evidence } from "./inbox.ts";
import { requirements, compareText } from "./coverage.ts";
export function cohort(s: State, days: number, now = Date.now()) {
  const pool = s.jobs.filter((j) => !j.archived && j.stage !== "Saved");
  const history = new Map<string, Set<string>>();
  for (const h of s.history) {
    const set = history.get(h.job) ?? new Set<string>();
    set.add(h.stage);
    history.set(h.job, set);
  }
  const unknown = pool.filter((j) => !j.applied).length;
  const roles = pool.filter(
    (j) =>
      !days ||
      (j.applied &&
        Date.parse(j.applied) >= now - days * 86400000 &&
        Date.parse(j.applied) <= now),
  );
  const reached = (stage: string) =>
    roles.filter((j) => j.stage === stage || history.get(j.id)?.has(stage))
      .length;
  const rejected = roles.filter(
    (j) =>
      j.stage === "Closed" && evidence(j).some((e) => e.kind === "Rejected"),
  ).length;
  const covered = roles.filter((j) => j.description.trim());
  const counts = new Map<string, number>();
  for (const j of covered)
    for (const skill of requirements(j.description))
      counts.set(skill, (counts.get(skill) ?? 0) + 1);
  const common = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 6);
  return {
    total: roles.length,
    unknown,
    interview: reached("Interview"),
    offer: reached("Offer"),
    rejected,
    closed: roles.filter((j) => j.stage === "Closed").length,
    common,
    descriptions: covered.length,
  };
}
export function discover(jobs: Job[], terms: string[]) {
  if (!terms.length) return [];
  return jobs
    .filter((j) => j.stage === "Saved" && !j.archived)
    .map((j) => ({
      j,
      matched: compareText(
        [j.title, j.company, j.location, j.mode, j.description].join("\n"),
        terms,
      ).matched.map((x) => x.term),
    }))
    .filter((x) => x.matched.length)
    .sort((a, b) => b.matched.length - a.matched.length);
}
