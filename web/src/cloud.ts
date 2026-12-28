import { empty, type State } from "./model.ts";
import { evidence } from "./inbox.ts";
import type { MailStore } from "./sync.ts";
export type Local = MailStore & { files: Record<string, Blob> };
export type Snapshot = {
  revision: string;
  state: MailStore | null;
  modified: string | null;
};
export function timeoutSignal(ms: number) {
  if (typeof AbortSignal.timeout === "function") return AbortSignal.timeout(ms);
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller.signal;
}
export async function request(path: string, init: RequestInit = {}) {
  const r = await fetch("/sync/" + path, {
    cache: "no-store",
    redirect: "error",
    signal: timeoutSignal(35000),
    ...init,
  });
  if (!r.ok)
    throw Error(
      r.status === 409
        ? "Another device saved changes. Refresh and retry."
        : r.status === 403 || r.status === 401
          ? "Sign in again to open your private tracker."
          : r.status === 413
            ? "Workspace too large. Export and remove older entries."
            : r.status === 400
              ? "Check your records and PDF limits. Up to 20 files of 3 MB each."
              : "Cloud unavailable. Check your connection and retry.",
    );
  return r;
}
export async function readCloud(): Promise<Snapshot> {
  return (await request("workspace")).json();
}
export async function mutate<T>(fn: (s: Local) => T, snapshot?: Snapshot) {
  const { revision, state } = snapshot ?? (await readCloud());
  const stored = state ?? empty(),
    prior = JSON.stringify(stored);
  const copy: Local = { ...stored, files: {} };
  const result = fn(copy);
  const { files, ...next } = copy,
    raw = JSON.stringify(next);
  if (prior !== raw) {
    const headers: Record<string, string> = {
      "If-Match": revision,
      "X-CareerOS-Workspace": "1",
    };
    let body: BodyInit = raw;
    const pdf = Object.values(files)[0];
    if (pdf) {
      const form = new FormData();
      form.append("state", raw);
      form.append("pdf", pdf, "resume.pdf");
      body = form;
    } else headers["Content-Type"] = "application/json";
    await request("workspace", { method: "POST", headers, body });
  }
  return result;
}
// A second browser may have imported the same messages under different job IDs.
export function migrateLegacy(target: MailStore, source: MailStore) {
  const ids = new Map<string, string>(),
    copied = new Set<string>();
  let conflicts = 0;
  for (const job of source.jobs) {
    const mail = new Set(evidence(job).map((e) => e.id));
    const hits = target.jobs.filter(
      (j) => j.id === job.id || evidence(j).some((e) => mail.has(e.id)),
    );
    const hit = hits[0];
    if (hit) {
      ids.set(job.id, hit.id);
      if (
        hits.length > 1 ||
        hit.version > 1 ||
        !mail.size ||
        hit.resume ||
        job.version === 1
      ) {
        if (job.version > 1 && hit.updated !== job.updated) conflicts++;
        continue;
      }
      const extra = evidence(hit).filter((e) => !mail.has(e.id));
      if (extra.length) {
        conflicts++;
        continue;
      }
      Object.assign(hit, job, {
        id: ids.get(job.id),
        version: job.version + 1,
      });
      target.history = target.history.filter((t) => t.job !== hit.id);
    } else {
      ids.set(job.id, job.id);
      target.jobs.push({ ...job });
    }
    copied.add(job.id);
  }
  for (const task of source.tasks) {
    const job = ids.get(task.job);
    if (job && !target.tasks.some((t) => t.id === task.id))
      target.tasks.push({ ...task, job });
  }
  for (const h of source.history)
    if (copied.has(h.job)) target.history.push({ ...h, job: ids.get(h.job)! });
  for (const a of source.submissions)
    if (copied.has(a.job))
      target.submissions.push({ ...a, job: ids.get(a.job)! });
  target.excluded = [
    ...new Set([...(target.excluded ?? []), ...(source.excluded ?? [])]),
  ];
  return conflicts;
}
