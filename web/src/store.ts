import {
  applyJob,
  empty,
  migrateExamples,
  uid,
  iso,
  type State,
  type Job,
  type Task,
} from "./model";
import { seed, type Message } from "./inbox";

import { exclude, mergeMailbox, type SyncInfo, type MailStore } from "./sync";
import { parseInbox } from "./inbox";
export const hosted = import.meta.env.MODE === "hosted";
export const demo = hosted || import.meta.env.MODE === "demo";
let token = "";
import {
  timeoutSignal,
  mutate,
  request,
  readCloud,
  migrateLegacy,
  type Local,
} from "./cloud";
const key = "workspace";
const dataElement = document.getElementById("personal-seed");
export const personal = !!dataElement;
function initial(): Local {
  return {
    ...(dataElement ? seed(dataElement.textContent || "[]") : empty()),
    files: {},
  };
}
function local<T>(fn: (s: Local) => T) {
  return hosted ? mutate(fn) : browser(fn);
}
async function browser<T>(operation: (s: Local) => T): Promise<T> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(
      personal
        ? "careeros-" + dataElement?.dataset.workspace
        : "careeros-private-demo",
      1,
    );
    req.onupgradeneeded = () => req.result.createObjectStore("data");
    req.onerror = () => reject(Error("Browser storage is unavailable."));
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction("data", "readwrite"),
        store = tx.objectStore("data"),
        read = store.get(key);
      let result: T;
      read.onsuccess = () => {
        try {
          const data: Local = read.result ?? initial();
          migrateExamples(data);
          result = operation(data);
          store.put(data, key);
        } catch (e) {
          reject(e);
          tx.abort();
        }
      };
      tx.oncomplete = () => {
        db.close();
        resolve(result);
      };
      tx.onabort = () => {
        db.close();
        reject(Error("The change could not be saved. Check browser storage."));
      };
    };
  });
}
async function api(
  path: string,
  method = "GET",
  body?: unknown,
  version?: number,
  key?: string,
) {
  const h: Record<string, string> = {};
  if (method !== "GET") {
    h["X-CSRF-TOKEN"] = token;
    h["Idempotency-Key"] = key || uid();
  }
  if (version !== undefined) h["If-Match"] = String(version);
  const multi = body instanceof FormData;
  if (body !== undefined && !multi) h["Content-Type"] = "application/json";
  const r = await fetch("/api/" + path, {
    method,
    headers: h,
    body: multi ? body : JSON.stringify(body),
  });
  if (!r.ok)
    throw Error(
      (
        {
          401: "Session expired. Sign in again.",
          409: "Record in use or already exists.",
          412: "Another tab changed this item. Refresh and try again.",
          413: "Upload exceeds 3 MB.",
          429: "Limit reached. Try again later.",
        } as Record<number, string>
      )[r.status] ||
        (await r.json().catch(() => ({}))).detail ||
        "Could not save. Check your connection and try again.",
    );
  return r;
}
export async function load(): Promise<State | null> {
  if (hosted) return (await readCloud()).state ?? empty();
  if (demo) return local(({ files, ...s }) => s);
  const session = await (await api("session")).json();
  token = session.token;
  return session.signedIn ? (await api("workspace")).json() : null;
}
export const saveJob = (job: Job) =>
  demo
    ? local((s) => applyJob(s, job))
    : api("jobs/" + job.id, "PUT", job, job.version);
export const saveTask = (task: Task) =>
  demo
    ? local((s) => {
        let j = s.jobs.find((j) => j.id === task.job);
        if (!j || j.archived || j.stage === "Closed")
          throw Error("Choose an active job.");
        if (
          (s.tasks.find((t) => t.id === task.id)?.version ?? 0) !== task.version
        )
          throw Error("Reminder was changed. Refresh and try again.");
        s.tasks = [
          { ...task, version: task.version + 1 },
          ...s.tasks.filter((t) => t.id !== task.id),
        ];
      })
    : api("reminders/" + task.id, "PUT", task, task.version);
export const remove = (
  kind: "jobs" | "reminders" | "files",
  id: string,
  v?: number,
) =>
  demo
    ? local((s) => {
        if (kind === "jobs") {
          if (s.jobs.find((j) => j.id === id)?.version !== v)
            throw Error("Reload before deleting.");
          exclude(
            s,
            s.jobs.find((j) => j.id === id)!,
          );
          s.jobs = s.jobs.filter((j) => j.id !== id);
          s.submissions = (s.submissions || []).filter((x) => x.job !== id);
          s.tasks = s.tasks.filter((t) => t.job !== id);
          s.history = s.history.filter((t) => t.job !== id);
        }
        if (kind === "reminders") {
          if (s.tasks.find((t) => t.id === id)?.version !== v)
            throw Error("Reload before deleting.");
          if (s.tasks.find((t) => t.id === id)?.version !== v)
            throw Error("Reminder changed. Refresh and retry.");
          s.tasks = s.tasks.filter((t) => t.id !== id);
        }
        if (kind === "files") {
          if (s.jobs.some((j) => j.resume === id))
            throw Error("This résumé is attached to a submission.");
          s.docs = s.docs.filter((d) => d.id !== id);
          delete s.files[id];
        }
      })
    : api(kind + "/" + id, "DELETE", undefined, v);
export async function upload(file: File) {
  if (file.size > 3145728 || (await file.slice(0, 5).text()) !== "%PDF-")
    throw Error("Select a PDF up to 3 MB.");
  const id = uid(),
    form = new FormData();
  form.append("file", file);
  if (demo)
    await local((s) => {
      s.files[id] = file;
      s.docs.unshift({ id, name: file.name, size: file.size, created: iso() });
    });
  else await api("files/" + id, "POST", form);
  return id;
}
function download(b: Blob, name: string) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(b);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
}
export const fileData = async (id: string) =>
  hosted
    ? (await request("files/" + id)).blob()
    : demo
      ? local((s) => s.files[id])
      : (await api("files/" + id)).blob();
export async function getFile(id: string, name: string) {
  download(await fileData(id), name);
}
export async function exportAll(s: State, legacy?: Local) {
  const { zipSync, strToU8 } = await import("fflate");
  let data: Record<string, Uint8Array> = {
    "tracker.json": strToU8(JSON.stringify(s, null, 2)),
  };
  for (let d of s.docs)
    data["resumes/" + d.id + ".pdf"] = new Uint8Array(
      await (legacy ? legacy.files[d.id] : await fileData(d.id)).arrayBuffer(),
    );
  download(
    new Blob([new Uint8Array(zipSync(data, { level: 0 }))]),
    "CareerOS-export.zip",
  );
}
export async function reset() {
  if (hosted)
    return mutate((s) => {
      Object.assign(s, empty(), { excluded: [] });
    });
  if (demo)
    return local((s) => Object.assign(s, empty(), { files: {}, excluded: [] }));
  await api("account", "DELETE");
}
export async function logout() {
  await api("logout", "POST");
  location.reload();
}

export async function saveBatch(jobs: Job[]) {
  if (demo)
    return local((s) => {
      for (const job of jobs) applyJob(s, job);
    });
  for (const job of jobs) await saveJob(job);
}
export async function scanGmail(
  page: string,
): Promise<{ messages: Message[]; next: string }> {
  return (await api("inbox/scan", "POST", { page })).json();
}

export async function pullMailbox(): Promise<SyncInfo> {
  // Capture before fetching mail so erasure invalidates an in-flight refresh.
  const snapshot = await readCloud();
  const r = await fetch("/sync/mail", {
    cache: "no-store",
    signal: timeoutSignal(20000),
  });
  if (!r.ok)
    throw Error(
      "Unable to retrieve the synced inbox. Reload to sign in again.",
    );
  const data = await r.json();
  if (!Array.isArray(data.rows)) throw Error("Invalid inbox response");
  const rows = data.rows.flatMap((x: unknown) =>
    parseInbox(JSON.stringify([x])),
  );
  await mutate((s) => mergeMailbox(s, rows), snapshot);
  const { checked, paused, groups, messages } = data;
  return { checked, paused, groups, messages };
}
export async function syncSettings(action: "pause" | "resume" | "erase") {
  const r = await fetch("/sync/settings", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CareerOS-Settings": "1" },
    body: JSON.stringify({ action }),
  });
  if (!r.ok) throw Error("Could not change Gmail updates.");
}

export async function legacySummary() {
  const old = await browser((s) => s);
  if (
    !old.jobs.length &&
    !old.docs.length &&
    !old.tasks.length &&
    !old.excluded?.length
  )
    return "";
  return (
    old.jobs.length +
    " jobs, " +
    old.tasks.length +
    " reminders and " +
    old.docs.length +
    " PDFs"
  );
}
export async function downloadLegacy() {
  const old = await browser((s) => s),
    { files, ...snapshot } = old;
  await exportAll(snapshot, old);
}
export async function importLegacy() {
  const old = await browser((s) => s);
  for (const doc of old.docs) {
    await mutate((s) => {
      if (s.docs.some((d) => d.id === doc.id)) return;
      if (!old.files[doc.id])
        throw Error("Missing local PDF. Keep this browser copy.");
      s.docs.push(doc);
      s.files[doc.id] = old.files[doc.id];
    });
  }
  return mutate((s) => migrateLegacy(s, old));
}
export function alreadyImported() {
  try {
    return localStorage.getItem("careeros-v04-imported") === "yes";
  } catch {
    return false;
  }
}
export async function connectGmail() {
  await api("inbox/connect", "POST");
  location.assign("/oauth2/authorization/gmail");
}
export const disconnectGmail = () => api("inbox/connect", "DELETE");
export const reminderEmail = (enabled: boolean) =>
  api("reminder-email", "PUT", enabled);
