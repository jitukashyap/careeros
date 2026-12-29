import { requirements, hasTerm } from "./coverage.ts";
const impact =
  /\b(built|delivered|designed|implemented|maintained|developed|scaled|owned|deployed|improved|reduced|integrated|created|resolved|automated|launched|led|refactored|optimized|drove|migrated|managed|trained|tested|built|debugged|shipped|supported|operated|wrote|introduced|used|configured|streamlined)\b/i;
const optional =
  /preferred|nice to have|nice-to-have|bonus|desirable|a plus|advantage|optional|good to have/i;
const mandatory =
  /required|requirements|minimum|must.have|must\b|essential|mandatory|basic qualifications/i;
const negative =
  /\b(no (?:prior )?experience (?:in|with)|not familiar with|haven.t used|never used|currently learning|learning|planned to learn)\b/i;
const strip = (s: string) => s.trim().replace(/^[•*\-]+\s*/, "");
export const jobLines = (s: string) =>
  s
    .replace(/([.!?])\s+/g, "$1\n")
    .split(/\n|[•;]/)
    .map(strip)
    .filter(Boolean);
export function classify(text: string) {
  let band = "Core";
  return jobLines(text).map((line) => {
    if (
      line.length <= 70 &&
      /^(?:(?:our|the|your) )?(?:minimum|basic|preferred|desired|additional|key|nice.to.have|optional|bonus|what you|requirements|qualifications|must.have|required|responsibilities|skills)/i.test(
        line,
      )
    ) {
      band =
        optional.test(line) || /^desired/i.test(line)
          ? "Preferred"
          : mandatory.test(line)
            ? "Required"
            : "Core";
    }
    return {
      line,
      level: optional.test(line)
        ? "Preferred"
        : mandatory.test(line)
          ? "Required"
          : band,
    };
  });
}
const weight = (level: string) =>
  level === "Required" ? 3 : level === "Core" ? 2 : 1;
export function fit(cv: string, jd: string, terms = requirements(jd)) {
  const lines = classify(jd),
    bullets = cv
      .split(/\r?\n|•/)
      .map(strip)
      .filter(Boolean);
  const skills = [...new Set(terms.filter(Boolean))].slice(0, 60);
  const rows = skills
    .map((term) => {
      const spec = lines
        .filter((l) => hasTerm(l.line, term))
        .sort((a, b) => weight(b.level) - weight(a.level))[0];
      const evidence = bullets.filter(
        (l) =>
          hasTerm(l, term) &&
          !negative.test(
            l.replace(/\b(?:machine|deep|reinforcement) learning\b/gi, ""),
          ),
      );
      const strong = evidence.find(
        (l) =>
          impact.test(l) &&
          l.length >= 24 &&
          !/^(skills|technologies|stack)\s*:/i.test(l),
      );
      const line = strong || evidence[0] || "";
      const level = spec?.level ?? "Core";
      return {
        term,
        level,
        need: spec?.line || "Added for this review",
        line,
        quality: strong ? 1 : line ? 0.4 : 0,
      };
    })
    .sort((a, b) => weight(b.level) - weight(a.level) || a.quality - b.quality);
  const total = rows.reduce((s, x) => s + weight(x.level), 0);
  const score = total
    ? Math.round(
        (rows.reduce((s, x) => s + x.quality * weight(x.level), 0) * 100) /
          total,
      )
    : null;
  const exp =
    jd.match(
      /\b(\d{1,2})\s*(?:\+|[-–]\s*\d+)?\s*(?:years?|yrs?)\b(?:\s+of)?[^.\n]{0,64}/i,
    )?.[0] || "";
  const gaps = rows.filter((x) => !x.quality),
    weak = rows.filter((x) => x.quality === 0.4),
    proven = rows.filter((x) => x.quality === 1);
  const profile = (categories: string[]) =>
    categories.filter((c) => skills.includes(c)).length;
  const options: [string, number][] = [
    [
      "AI engineering",
      profile([
        "Machine learning",
        "LLM",
        "AI agents",
        "Generative AI",
        "MCP",
        "RAG",
        "Embeddings",
        "LangChain",
        "LangGraph",
        "PyTorch",
        "TensorFlow",
        "LLM evaluation",
      ]),
    ],
    [
      "Frontend",
      profile([
        "React",
        "Next.js",
        "Angular",
        "Vue",
        "CSS",
        "HTML",
        "TypeScript",
        "JavaScript",
      ]),
    ],
    [
      "Backend",
      profile([
        "Spring Boot",
        "Microservices",
        "Java",
        "Go",
        "Kafka",
        "REST",
        "Distributed systems",
        "PostgreSQL",
        "API design",
        "Redis",
        "Node.js",
        "Python",
        "DynamoDB",
      ]),
    ],
    [
      "Cloud & reliability",
      profile([
        "Kubernetes",
        "AWS",
        "Azure",
        "GCP",
        "Terraform",
        "Observability",
        "Incident response",
        "CI/CD",
        "Docker",
        "Linux",
      ]),
    ],
    [
      "Data engineering",
      profile([
        "Airflow",
        "Data pipelines",
        "Spark",
        "Data modeling",
        "SQL",
        "Data analysis",
        "Tableau",
      ]),
    ],
  ];
  const focus =
    options[1][1] >= 2 && options[2][1] >= 2
      ? "Full-stack"
      : options.sort((a, b) => b[1] - a[1]).find((x) => x[1])?.[0] ||
        "Role-specific";
  const top = [...new Set(proven.map((x) => x.line))].sort(
    (a, b) =>
      proven.filter((x) => x.line === b).length -
      proven.filter((x) => x.line === a).length,
  );
  return { score, rows, gaps, weak, proven, exp, focus, top };
}
export type Fit = ReturnType<typeof fit>;
export function suggestion(term: string, quality: number) {
  const goal =
    /Kafka|Retries|Idempoten|Microservices|REST|gRPC|API design/.test(term)
      ? "Describe one request or event you owned, how you handled failure and how you checked the outcome."
      : /AWS|Azure|GCP|Kubernetes|Docker|ECS|Terraform|CI\/CD/.test(term)
        ? "Name a deployment you owned, your rollout or rollback choice and the reliability result."
        : /LLM|MCP|GenAI|AI agents|RAG|embedd/i.test(term)
          ? "Show the workflow, how you evaluated output and a failure case you fixed."
          : /Java|Python|Spring|Node/.test(term)
            ? "Name a service you built, the change you made and how you tested it."
            : "Give an example of your contribution, the constraint and an outcome you can verify.";
  return quality === 1
    ? ""
    : quality === 0
      ? "No evidence found. If you have used " +
        term +
        ", add a real example. " +
        goal
      : "Mentioned only. Move " +
        term +
        " into a project or experience bullet. " +
        goal;
}
export function comparisonText(r: Fit) {
  return [
    r.focus + " resume · " + (r.score ?? "No") + "% evidence score",
    ...r.rows.map((x) =>
      [
        x.level +
          " · " +
          x.term +
          " · " +
          (x.quality === 1
            ? "Demonstrated"
            : x.quality
              ? "Mentioned"
              : "Missing"),
        x.need,
        x.line,
        suggestion(x.term, x.quality),
      ]
        .filter(Boolean)
        .join("\n"),
    ),
  ].join("\n\n");
}
