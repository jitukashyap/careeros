import {
  blank,
  stages,
  type Job,
  type Stage,
  type State,
  empty,
  applyJob,
} from "./model.ts";

export type Evidence = {
  handled?: boolean;
  id: string;
  at: string;
  kind: string;
  source: string;
};
export type Candidate = {
  company: string;
  title: string;
  location: string;
  applied: string;
  stage: Stage;
  events: Evidence[];
};
export type Message = {
  id: string;
  at: string;
  subject: string;
  from: string;
  text: string;
};
export type Choice = { job: Job; selected: boolean; reason: string };
const gmailId = /^[a-f0-9]{10,32}$/;
export function thread(e: Evidence) {
  return gmailId.test(e.id)
    ? "https://mail.google.com/mail/u/0/#all/" + e.id
    : undefined;
}
export function evidence(j: Job): Evidence[] {
  try {
    return j.mail ? validateEvents(JSON.parse(j.mail)) : [];
  } catch {
    return [];
  }
}
function check(ok: unknown): asserts ok {
  if (!ok)
    throw Error(
      "Invalid inbox data. Select a CareerOS inbox file or export messages as .eml.",
    );
}
function value(s: unknown, max = 240) {
  check(typeof s === "string" && s.length <= max);
  return s.trim();
}
function validateEvents(raw: any): Evidence[] {
  check(Array.isArray(raw) && raw.length > 0 && raw.length <= 60);
  return raw
    .map((e) => {
      check(
        e &&
          typeof e.id === "string" &&
          (gmailId.test(e.id) || /^local-[a-f0-9]{64}$/.test(e.id)) &&
          typeof e.at === "string" &&
          Number.isFinite(Date.parse(e.at)),
      );
      return {
        id: e.id,
        at: new Date(e.at).toISOString(),
        kind: value(e.kind, 60),
        source: value(e.source, 40),
        ...(e.handled === true ? { handled: true } : {}),
      };
    })
    .sort(
      (a, b) =>
        b.at.localeCompare(a.at) || Number(signal(b)) - Number(signal(a)),
    );
}
export function parseInbox(raw: string): Candidate[] {
  const items = JSON.parse(raw);
  check(Array.isArray(items) && items.length <= 500);
  return items.map((x) => {
    check(
      x &&
        stages.includes(x.stage) &&
        x.stage !== "Saved" &&
        value(x.company) &&
        value(x.title),
    );
    const applied = value(x.applied, 10);
    check(
      !applied ||
        (/^\d{4}-\d{2}-\d{2}$/.test(applied) &&
          new Date(applied).toISOString().slice(0, 10) === applied),
    );
    return {
      company: x.company.trim(),
      title: x.title.trim(),
      location: value(x.location),
      applied,
      stage: x.stage,
      events: validateEvents(x.events),
    };
  });
}
const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
const signal = (e: Evidence) => /invited|requested|reminder/i.test(e.kind);
export function mailFlags(j: Job, events = evidence(j)) {
  const unhandled = !events[0]?.handled;
  return {
    request:
      unhandled &&
      !j.archived &&
      j.stage !== "Closed" &&
      signal(
        events.find((e) => e.kind !== "Similar receipt") ??
          ({ kind: "" } as Evidence),
      ),
    review:
      unhandled &&
      (j.suggested !== undefined ||
        !!j.uncertain ||
        j.title === "Role unspecified" ||
        j.company === "Company unspecified" ||
        events.some((e) =>
          /check role|similar receipt|agent reported/i.test(e.kind),
        )),
  };
}
export const needsAction = (j: Job) => mailFlags(j).request;
export const review = (j: Job) => mailFlags(j).review;
export const latest = (j: Job) => evidence(j)[0];
export function plan(rows: Candidate[], existing: Job[]): Choice[] {
  const result: Choice[] = [];
  const linked = new Map(
    existing.flatMap((j) => evidence(j).map((e) => [e.id, j] as const)),
  );
  const pending = new Set<string>();
  for (const r of rows) {
    const matches = [
      ...new Set(
        r.events.map((e) => linked.get(e.id)).filter((x): x is Job => !!x),
      ),
    ];
    const fresh = r.events.filter(
      (e) => !linked.has(e.id) && !pending.has(e.id),
    );
    if (!fresh.length) continue;
    const same = existing.filter(
      (j) =>
        norm(j.company) === norm(r.company) &&
        norm(j.title) === norm(r.title) &&
        r.title !== "Role unspecified" &&
        r.company !== "Company unspecified",
    );
    const followUp = fresh.some((e) =>
      /viewed|rejected|invited|requested|reminder|offer/i.test(e.kind),
    );
    const old =
      matches.length === 1
        ? matches[0]
        : !matches.length && same.length === 1 && followUp
          ? same[0]
          : undefined;
    const base = old ?? blank();
    const events = validateEvents([...evidence(base), ...fresh]);
    const job: Job = {
      ...base,
      ...(!old
        ? {
            company: r.company,
            title: r.title,
            applied: r.applied,
            location: r.location,
            stage: r.stage,
          }
        : {
            stage:
              events[0].id === fresh[0].id && followUp && r.stage !== "Applied"
                ? r.stage
                : base.stage,
          }),
      mail: JSON.stringify(events),
    };
    const reason = old
      ? "Update existing"
      : matches.length || same.length
        ? "Possible match"
        : review(job)
          ? "Review details"
          : "New";
    result.push({ job, reason, selected: reason === "New" });
    fresh.forEach((e) => pending.add(e.id));
  }
  return result;
}
export function seed(raw: string) {
  const state: State = empty();
  for (const item of plan(parseInbox(raw), [])) applyJob(state, item.job);
  return state;
}
function clean(s: string) {
  return s
    .replace(
      /<style\b[^>]*>[\s\S]*?<\/style>|<script\b[^>]*>[\s\S]*?<\/script>|<[^>]*>|&nbsp;|[\u034f\u200b-\u200f\ufeff\u00ad]/gi,
      " ",
    )
    .replace(/&amp;/gi, "&")
    .replace(/&#39;|&rsquo;|’/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}
export function extract(m: Message): Candidate | undefined {
  const sub = clean(m.subject),
    body = clean(m.text).slice(0, 6000),
    msg = sub + " " + body.slice(0, 1100);
  if (
    /job alert|haven't applied|similar jobs for you|complete your (job )?application|credit card|\bipo\b|\bvisa\b|loan application|application link|verification code|one.time password/i.test(
      sub,
    )
  )
    return;
  const rejected =
    /not (?:be )?mov(?:e|ing) forward|won't be moving|not be able to proceed|other candidates at this time|decided not to proceed|unable to move forward|not selected for this role at this time/i.test(
      msg,
    );
  const viewed = /application was viewed by/i.test(sub);
  const interview =
    /interview (?:invite|invitation|scheduled|reminder)|invite you to (?:an |a )?interview|complete your interview|interview is pending/i.test(
      msg,
    );
  const assessment =
    /assessments? (?:is|are) ready|complete (?:a |your )?(?:short )?(?:video application|assessment)/i.test(
      msg,
    );
  const sent = sub.match(/application was sent to (.+)$/i)?.[1];
  if (
    !sent &&
    !viewed &&
    !rejected &&
    !interview &&
    !assessment &&
    !/thank(?:s| you) for (?:your application|applying)|application (?:received|submitted|has been (?:received|submitted)|was submitted|is moving forward)|received your (?:job )?application|your application (?:for|to)|we got your application/i.test(
      msg,
    )
  )
    return;
  const pair = sub.match(
    /(?:application to|application for|application received[: –]+|applying (?:to |for )?)(.{2,150}?) at ([^!|]{2,100})[!]?$/i,
  );
  const roleCompany = body.match(
    /applying for (?:the )?(.{2,150}?) (?:role|position) (?:at|through) ([^!.]{2,80})/i,
  );
  const company =
    sent ||
    pair?.[2] ||
    roleCompany?.[2] ||
    sub.match(
      /(?:viewed by|applying to|your application to|your interest in) (.+?)(?:!|$)/i,
    )?.[1] ||
    body.match(
      /(?:interest in (?:joining )?|applying to )([^!,]{2,65}?)(?:[!,]|\. )/i,
    )?.[1] ||
    m.from
      .replace(/<[^>]+>|\S+@\S+/g, "")
      .replace(/(?:hiring team|talent acquisition|careers|noreply)/gi, "")
      .trim() ||
    "Company unspecified";
  let title =
    pair?.[1] ||
    roleCompany?.[1] ||
    sub.match(/Your (.+?) Application is Moving Forward/i)?.[1] ||
    body.match(
      /(?:application for |applying for )(?:the )?(?:position of )?(.{2,160}?)(?: role\b| position\b|, and |\. |!)/i,
    )?.[1] ||
    sub.match(/received your application for (.+)$/i)?.[1] ||
    "Role unspecified";
  if (sent || viewed) {
    const start = body.toLowerCase().indexOf(company.toLowerCase());
    const tail = body.slice(start + company.length).trim();
    const end = tail.toLowerCase().indexOf(company.toLowerCase());
    if (
      start >= 0 &&
      end > 0 &&
      end < 170 &&
      !/viewed|sent to|hiring team/i.test(tail.slice(0, end))
    )
      title = tail.slice(0, end).trim();
  }
  const date = body.match(/Applied on ([a-z]+ \d{1,2}, \d{4})/i)?.[1];
  const stamp = date ? Date.parse(date + " UTC") : NaN;
  const stage = rejected ? "Closed" : interview ? "Interview" : "Applied";
  const kind = rejected
    ? "Rejected"
    : viewed
      ? "Viewed"
      : interview
        ? "Interview invited"
        : assessment
          ? "Assessment invited"
          : sent
            ? "Sent"
            : "Received";
  return {
    company: company.slice(0, 240),
    title: title.slice(0, 240) || "Role unspecified",
    location: "",
    applied: Number.isFinite(stamp)
      ? new Date(stamp).toISOString().slice(0, 10)
      : "",
    stage,
    events: [
      {
        id: m.id,
        at: m.at,
        kind,
        source: /linkedin\.com/i.test(m.from)
          ? "LinkedIn"
          : m.id.startsWith("local-")
            ? "Email"
            : "Gmail",
      },
    ],
  };
}
export function group(messages: Message[]) {
  const rows: Candidate[] = [];
  for (const m of [...messages].sort((a, b) => a.at.localeCompare(b.at))) {
    const r = extract(m);
    if (!r) continue;
    const matches = rows.filter(
      (x) =>
        norm(x.company) === norm(r.company) &&
        norm(x.title) === norm(r.title) &&
        x.title !== "Role unspecified" &&
        x.company !== "Company unspecified",
    );
    const previous = matches.length === 1 ? matches[0] : undefined;
    if (
      previous &&
      previous.events.length < 60 &&
      (/Viewed|Rejected|invited/.test(r.events[0].kind) ||
        (previous.events[0].source !== r.events[0].source &&
          Date.parse(m.at) - Date.parse(previous.events[0].at) < 3600000))
    ) {
      previous.events.unshift(...r.events);
      if (r.stage !== "Applied") previous.stage = r.stage;
    } else rows.push(r);
  }
  return rows.reverse();
}
export async function readFiles(files: File[]) {
  check(
    files.length <= 500 &&
      files.reduce((n, f) => n + f.size, 0) <= 30 * 1024 * 1024,
  );
  const out: Candidate[] = [],
    messages: Message[] = [];
  for (const file of files) {
    if (/\.eml$/i.test(file.name)) {
      const bytes = await file.arrayBuffer(),
        mail = await (await import("postal-mime")).default.parse(bytes);
      const hash = await crypto.subtle.digest(
        "SHA-256",
        mail.messageId ? new TextEncoder().encode(mail.messageId) : bytes,
      );
      if (!mail.date || !Number.isFinite(Date.parse(mail.date))) continue;
      const id =
        "local-" +
        Array.from(new Uint8Array(hash), (n) =>
          n.toString(16).padStart(2, "0"),
        ).join("");
      messages.push({
        id,
        at: new Date(mail.date).toISOString(),
        subject: mail.subject || "",
        from: (mail.from?.name || "") + " " + (mail.from?.address || ""),
        text: mail.text || mail.html || "",
      });
    } else {
      const raw = await file.text();
      out.push(
        ...parseInbox(
          raw.match(
            /<script id="personal-seed" type="application\/json"(?: data-workspace="[a-z0-9-]+")?>([\s\S]*?)<\/script>/,
          )?.[1] ?? raw,
        ),
      );
    }
  }
  return [...out, ...group(messages)];
}
