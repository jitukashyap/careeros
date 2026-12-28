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
  const seen = new Set([
    ...(s.excluded || []),
    ...s.jobs.flatMap((j) => evidence(j).map((e) => e.id)),
  ]);
  let added = 0,
    updated = 0;
  const sorted = rows
    .slice()
    .sort((a, b) => a.events.at(-1)!.at.localeCompare(b.events.at(-1)!.at));
  for (const row of sorted) {
    const fresh = row.events.filter((e) => !seen.has(e.id));
    if (!fresh.length) continue;
    if (row.events.some((e) => s.excluded?.includes(e.id))) continue;
    const matches = s.jobs.filter(
      (j) =>
        norm(j.company) === norm(row.company) &&
        norm(j.title) === norm(row.title),
    );
    const hasLink = s.jobs.some((j) =>
      evidence(j).some((e) => row.events.some((f) => e.id === f.id)),
    );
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
    const [choice] = plan([row], hasLink || safeMatch ? s.jobs : []);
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
    fresh.forEach((e) => seen.add(e.id));
  }
  return { added, updated };
}
export function exclude(s: MailStore, j: Job) {
  s.excluded = [
    ...new Set([...(s.excluded || []), ...evidence(j).map((e) => e.id)]),
  ];
}
