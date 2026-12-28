import { applyJob, type State, type Job } from "./model.ts";
import { evidence, plan, type Candidate, latest } from "./inbox.ts";
export type SyncInfo = {
  checked?: string;
  paused?: number;
  groups?: number;
  messages?: number;
};
export type MailStore = State & { excluded?: string[] };
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
export function mergeMailbox(s: MailStore, rows: Candidate[]) {
  const hidden = new Set(s.excluded ?? []);
  const seen = new Set(hidden);
  const index = new Map<string, Map<string, Job>>();
  const byMessage = new Map<string, Job>();
  const key = (j: { company: string; title: string }) =>
    JSON.stringify([norm(j.company), norm(j.title)]);
  function register(job: Job) {
    const group = index.get(key(job)) ?? new Map<string, Job>();
    group.set(job.id, job);
    index.set(key(job), group);
    for (const e of evidence(job)) {
      byMessage.set(e.id, job);
      seen.add(e.id);
    }
  }
  s.jobs.forEach(register);
  let added = 0,
    updated = 0;
  const sorted = rows
    .slice()
    .sort((a, b) =>
      a.events[a.events.length - 1].at.localeCompare(
        b.events[b.events.length - 1].at,
      ),
    );
  for (const row of sorted) {
    const fresh = row.events.filter((e) => !seen.has(e.id));
    if (!fresh.length) continue;
    if (row.events.some((e) => hidden.has(e.id))) continue;
    const matches = [...(index.get(key(row))?.values() ?? [])];
    const linked = [
      ...new Set(
        row.events.map((e) => byMessage.get(e.id)).filter((x): x is Job => !!x),
      ),
    ];
    const isResponse = fresh.some((e) =>
      /invited|rejected|viewed|requested|reminder|offer|review|feedback/i.test(
        e.kind,
      ),
    );
    const unique =
      matches.length === 1 &&
      !!matches[0].mail &&
      matches[0].title !== "Role unspecified" &&
      row.company !== "Company unspecified";
    const safeMatch =
      unique &&
      isResponse &&
      (!row.applied ||
        !matches[0].applied ||
        row.applied === matches[0].applied) &&
      (!row.location ||
        !matches[0].location ||
        norm(row.location) === norm(matches[0].location));
    const [choice] = plan(
      [row],
      linked.length ? linked : safeMatch ? matches : [],
    );
    if (!choice) continue;
    const j = choice.job;
    if (j.version) {
      const prior = s.jobs.find((x) => x.id === j.id)!;
      // Avoid changing decisions, completing tasks or reopening a closed role in the background.
      if (
        row.stage !== "Applied" &&
        row.stage !== prior.stage &&
        fresh.some((e) => e.id === latest(j)?.id)
      )
        j.suggested = row.stage;
      j.stage = prior.stage;
      updated++;
    } else {
      if (
        (matches.length &&
          (!row.applied || matches.some((x) => x.applied === row.applied))) ||
        (isResponse &&
          row.events.length === 1 &&
          !row.applied &&
          row.stage === "Closed")
      )
        j.uncertain = true;
      added++;
    }
    applyJob(s, j);
    register(s.jobs[0]);
  }
  return { added, updated };
}
export function exclude(s: MailStore, j: Job) {
  s.excluded = [
    ...new Set([...(s.excluded || []), ...evidence(j).map((e) => e.id)]),
  ];
}
