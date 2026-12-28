import type { Job, Task } from "./model.ts";
import { evidence, mailFlags } from "./inbox.ts";

export type Filters = {
  mode: string;
  company: string;
  stage: string;
  hasTask: boolean;
};
export const defaultFilters: Filters = {
  mode: "",
  company: "",
  stage: "",
  hasTask: false,
};
export const views = [
  "All",
  "Active",
  "Requests",
  "Viewed",
  "Review",
  "Closed",
  "Archived",
];
export function indexTracker(jobs: Job[], tasks: Task[]) {
  const ordered = [...tasks].sort(
    (a, b) => Number(a.done) - Number(b.done) || a.due.localeCompare(b.due),
  );
  const pending = new Map<string, Task>();
  for (const t of ordered)
    if (!t.done && !pending.has(t.job)) pending.set(t.job, t);
  const counts: Record<string, number> = Object.fromEntries(
    views.map((v) => [v, 0]),
  );
  const stages: Record<string, number> = {
    Saved: 0,
    Applied: 0,
    Interview: 0,
    Offer: 0,
    Closed: 0,
  };
  const rows = jobs.map((job) => {
    const mail = evidence(job),
      last = mail[0];
    const flags = mailFlags(job, mail);
    const tabs = job.archived
      ? ["Archived"]
      : ["All", job.stage === "Closed" ? "Closed" : "Active"];
    if (!job.archived) {
      stages[job.stage]++;
      if (flags.request) tabs.push("Requests");
      if (flags.review) tabs.push("Review");
      if (job.stage !== "Closed" && last?.kind === "Viewed")
        tabs.push("Viewed");
    }
    for (const t of tabs) counts[t]++;
    const haystack = [
      job.company,
      job.title,
      job.location,
      job.mode,
      job.notes,
      ...mail.flatMap((e) => [e.kind, e.source]),
    ]
      .join(" ")
      .toLowerCase();
    return {
      job,
      haystack,
      tabs,
      last,
      request: flags.request,
      reminder: pending.get(job.id),
    };
  });
  return { rows, counts, stages, ordered, pending };
}
export function searchTracker(
  index: ReturnType<typeof indexTracker>,
  tab: string,
  query: string,
  filters: Filters,
  sort: string,
) {
  const q = query.toLowerCase().trim();
  return index.rows
    .filter(
      ({ job: j, tabs, haystack, reminder }) =>
        tabs.includes(tab) &&
        (!q || haystack.includes(q)) &&
        (!filters.mode || j.mode === filters.mode) &&
        (!filters.stage || j.stage === filters.stage) &&
        (!filters.company || j.company === filters.company) &&
        (!filters.hasTask || reminder),
    )
    .sort((a, b) =>
      sort === "Company"
        ? a.job.company.localeCompare(b.job.company)
        : sort === "Next reminder"
          ? (a.reminder?.due ?? "z").localeCompare(b.reminder?.due ?? "z")
          : sort === "Date added"
            ? b.job.created.localeCompare(a.job.created)
            : (b.last?.at ?? b.job.updated).localeCompare(
                a.last?.at ?? a.job.updated,
              ),
    );
}
