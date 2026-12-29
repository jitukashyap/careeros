export const stages = [
  "Saved",
  "Applied",
  "Interview",
  "Offer",
  "Closed",
] as const;
export type Stage = (typeof stages)[number];
export type Job = {
  contact?: string;
  referral?: string;
  offer?: string;
  deadline?: string;
  mail?: string;
  suggested?: Stage;
  uncertain?: boolean;
  practice?: string;
  id: string;
  version: number;
  company: string;
  title: string;
  location: string;
  mode: string;
  salary: string;
  url: string;
  notes: string;
  description: string;
  stage: Stage;
  applied: string;
  resume: string;
  archived: boolean;
  created: string;
  updated: string;
};
export type Task = {
  id: string;
  version: number;
  job: string;
  title: string;
  due: string;
  done: boolean;
};
export type History = { job: string; stage: Stage; at: string };
export type Document = {
  id: string;
  name: string;
  size: number;
  created: string;
};
export type State = {
  gmailEnabled?: boolean;
  gmailConnected?: boolean;
  emailAvailable?: boolean;
  name: string;
  submissions: {
    job: string;
    resume: string;
    recorded: string;
    snapshot: string;
  }[];
  jobs: Job[];
  tasks: Task[];
  docs: Document[];
  history: History[];
  emailEnabled: boolean;
};
export const uid = () => crypto.randomUUID();
export const iso = () => new Date().toISOString();
export function localDate(t: Date) {
  return new Date(+t - t.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
export const today = () => localDate(new Date()).slice(0, 10);
export function blank(): Job {
  return {
    id: uid(),
    version: 0,
    company: "",
    title: "",
    location: "",
    mode: "",
    salary: "",
    url: "",
    notes: "",
    description: "",
    stage: "Saved",
    applied: "",
    resume: "",
    archived: false,
    created: iso(),
    updated: iso(),
  };
}
export function empty(): State {
  return {
    name: "My workspace",
    submissions: [],
    jobs: [],
    tasks: [],
    docs: [],
    history: [],
    emailEnabled: false,
  };
}
export function samples() {
  const s = empty();
  const entries = [
    [
      "Linear",
      "Product Designer",
      "San Francisco, CA",
      "Hybrid",
      "Saved",
      "$155k – $195k",
    ],
    [
      "Notion",
      "Design Engineer",
      "New York, NY",
      "On-site",
      "Saved",
      "$140k – $185k",
    ],
    [
      "Spotify",
      "UX Researcher",
      "Remote, US",
      "Remote",
      "Saved",
      "$125k – $160k",
    ],
    [
      "Figma",
      "Product Designer",
      "New York, NY",
      "Hybrid",
      "Applied",
      "$145k – $190k",
    ],
    [
      "Stripe",
      "Frontend Engineer",
      "Remote, US",
      "Remote",
      "Applied",
      "$160k – $210k",
    ],
    [
      "Vercel",
      "Design Engineer",
      "Remote, US",
      "Remote",
      "Applied",
      "$145k – $190k",
    ],
    [
      "Airbnb",
      "Senior Product Designer",
      "San Francisco, CA",
      "Hybrid",
      "Interview",
      "$175k – $215k",
    ],
    [
      "Dropbox",
      "Product Designer",
      "Remote, US",
      "Remote",
      "Interview",
      "$155k – $200k",
    ],
    [
      "Framer",
      "Product Designer",
      "Amsterdam, NL",
      "Hybrid",
      "Offer",
      "€90k – €115k",
    ],
  ];
  const date = (days: number) => {
    let d = new Date();
    d.setDate(d.getDate() + days);
    d.setHours(14, 0, 0, 0);
    return d;
  };
  entries.forEach(([company, title, location, mode, stage, salary], i) => {
    let updated = new Date(Date.now() - (i + 1) * 86400000).toISOString(),
      created = new Date(
        +new Date(updated) - stages.indexOf(stage as Stage) * 86400000,
      ).toISOString();
    let j = {
      ...blank(),
      version: 1,
      company,
      title,
      location,
      mode,
      stage: stage as Stage,
      salary,
      created,
      updated,
      applied:
        i < 3
          ? ""
          : localDate(new Date(+new Date(created) + 86400000)).slice(0, 10),
    };
    s.jobs.push(j);
    stages.slice(0, stages.indexOf(j.stage) + 1).forEach((stage, k) =>
      s.history.push({
        job: j.id,
        stage,
        at: new Date(+new Date(created) + 86400000 * k).toISOString(),
      }),
    );
    if ([0, 3, 6, 8].includes(i))
      s.tasks.push({
        id: uid(),
        version: 1,
        job: j.id,
        done: false,
        title: (
          {
            0: "Tailor resume",
            3: "Follow up",
            6: "Portfolio review",
            8: "Review offer",
          } as Record<number, string>
        )[i],
        due: date(
          ({ 0: 2, 3: 1, 6: 0, 8: 3 } as Record<number, number>)[i],
        ).toISOString(),
      });
  });
  return s;
}
export function applyJob(s: State, j: Job) {
  let old = s.jobs.find((a) => a.id === j.id);
  if ((old?.version ?? 0) !== j.version)
    throw Error("This job changed. Refresh to see the latest version.");
  if (old?.resume && old.resume !== j.resume)
    throw Error("A submitted resume cannot be replaced.");
  if (!old?.resume && j.resume)
    (s.submissions ??= []).push({
      job: j.id,
      resume: j.resume,
      recorded: iso(),
      snapshot: JSON.stringify(j),
    });
  if (old?.stage !== j.stage)
    s.history.push({ job: j.id, at: iso(), stage: j.stage });
  if (j.archived || j.stage === "Closed")
    s.tasks
      .filter((t) => t.job === j.id && !t.done)
      .forEach((t) => {
        t.done = true;
        t.version++;
      });
  s.jobs = [
    { ...j, version: j.version + 1, updated: iso() },
    ...s.jobs.filter((a) => a.id !== j.id),
  ];
}
export function safeLink(url: string) {
  try {
    return ["https:", "http:"].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}

// The first pilot had no sample flag. Only migrate an exact template match,
// and keep anything edited or linked to a custom reminder in the active list.
export function migrateExamples(s: State) {
  if (s.name !== "Alex Morgan") return;
  const templates = samples();
  for (const j of s.jobs) {
    const t = templates.jobs.find(
      (x) =>
        x.title === j.title &&
        x.company === j.company &&
        x.location === j.location &&
        x.mode === j.mode &&
        x.salary === j.salary &&
        x.stage === j.stage,
    );
    if (
      !t ||
      j.version !== 1 ||
      j.resume ||
      j.notes ||
      j.url ||
      j.description ||
      j.mail ||
      j.archived
    )
      continue;
    const tasks = s.tasks.filter((x) => x.job === j.id);
    const originals = templates.tasks.filter((x) => x.job === t.id);
    if (
      tasks.length !== originals.length ||
      tasks.some(
        (x) =>
          x.version !== 1 ||
          x.done ||
          !originals.some((y) => y.title === x.title),
      )
    )
      continue;
    applyJob(s, { ...j, archived: true });
  }
  s.name = "My workspace";
}
