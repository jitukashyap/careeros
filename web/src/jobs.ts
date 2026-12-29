import { requirements, hasTerm } from "./coverage.ts";
import { fit } from "./fit.ts";
import type { Job } from "./model.ts";
export type Posting = {
  title: string;
  company: string;
  url: string;
  description: string;
  source: string;
  location: string;
  experience: string;
  mode: string;
  posted: string;
  stale?: boolean;
};
export type Catalog = {
  jobs: Posting[];
  feeds: {
    key: string;
    status: string;
    count: number;
    checked: string | null;
  }[];
};
export const defaultInterest =
  "Java, Spring Boot, AWS, Microservices, Kafka, REST, AI agents, MCP";
const canon = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/bangalore/g, "bengaluru")
    .replace(/\s+/g, " ");

const clean = (s: string) => {
  try {
    const u = new URL(s);
    const id = ["gh_jid", "jobId", "currentJobId", "jk"]
      .map((k) => u.searchParams.get(k))
      .find(Boolean);
    return u.origin + u.pathname.replace(/\/$/, "") + (id ? "?id=" + id : "");
  } catch {
    return s;
  }
};
export function rank(
  postings: Posting[],
  applied: Job[],
  skills: string[],
  terms: string,
  city: string,
  source: string,
  years: number,
  cv = "",
) {
  const proof = new Set(
    cv ? fit(cv, "", skills).proven.map((x) => x.term) : [],
  );
  const seen = new Set<string>();
  const byURL = new Map<string, Job>();
  const named = new Set<string>();
  const identity = (j: { title: string; company: string }) =>
    JSON.stringify([canon(j.company), canon(j.title)]);
  for (const j of applied) {
    if (j.url && !byURL.has(clean(j.url))) byURL.set(clean(j.url), j);
    named.add(identity(j));
  }
  const result = [];
  for (const p of postings) {
    const key = clean(p.url);
    if (
      !p.url ||
      !/^https:\/\//.test(p.url) ||
      seen.has(key) ||
      (source && source !== p.source)
    )
      continue;
    if (city.trim() && !canon(p.location + " " + p.mode).includes(canon(city)))
      continue;
    if (
      terms.trim() &&
      !terms
        .split(",")
        .some(
          (t) =>
            t.trim() && canon(p.title + " " + p.company).includes(canon(t)),
        )
    )
      continue;
    seen.add(key);
    const text = p.title + "\n" + p.description;
    const matched = skills.filter((x) => hasTerm(text, x));
    const yearsMin = Number(
      (p.experience + " " + p.description).match(
        /\b(\d{1,2})\s*(?:\+|[-–]\s*\d+)?\s*(?:years?|yrs?)\b/i,
      )?.[1],
    );
    const senior =
      /\b(staff|senior|lead|director|principal|manager|sr\.?|architect|intern)\b/i.test(
        p.title,
      );
    const stretch =
      years >= 0 &&
      (Number.isFinite(yearsMin) ? yearsMin > years : senior && years < 4);
    const tracked = byURL.get(key);
    const possible = !tracked && named.has(identity(p));
    const matchesTitle = skills.filter((x) => hasTerm(p.title, x));
    const demonstrated = matched.filter((x) => proof.has(x));
    const points =
      demonstrated.length * 3 +
      matched.length * 4 +
      matchesTitle.length * 2 +
      (stretch ? -10 : 0) +
      (possible ? -5 : 0) +
      (tracked ? -40 : 0);
    result.push({
      p,
      matched,
      demonstrated,
      stretch,
      possible,
      tracked,
      points,
      yearsMin,
    });
  }
  return result.sort(
    (a, b) =>
      Number(!!a.tracked) - Number(!!b.tracked) ||
      b.points - a.points ||
      b.p.posted.localeCompare(a.p.posted),
  );
}
export function market(roles: Posting[], terms: string[]) {
  const sample = roles
    .filter(
      (p) =>
        p.description && terms.some((term) => hasTerm(p.description, term)),
    )
    .slice(0, 80);
  const counts = new Map<string, number>();
  for (const job of sample)
    for (const word of requirements(job.description))
      counts.set(word, 1 + (counts.get(word) || 0));
  return {
    count: sample.length,
    skills: [...counts].sort((a, b) => b[1] - a[1]).slice(0, 10),
  };
}
// These are location labels, never a work-authorization or visa inference.
export function indiaRegion(location: string) {
  return /\b(india|bengaluru|bangalore|hyderabad|delhi|gurugram|gurgaon|mumbai|pune|chennai|noida|kolkata|ahmedabad|kochi|anywhere|worldwide|apac|asia pacific|global)\b|,\s*IN$/i.test(
    location,
  );
}
