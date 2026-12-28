const concepts = [
  "Java|Core Java",
  "Concurrency|multithreading|concurrent programming",
  "Data modeling|data modelling|database design",
  "API design|design APIs|designing REST APIs",
  "Idempotency|idempotent",
  "Retries|retry logic|retry policies",
  "Performance tuning|performance optimization|latency optimization",
  "High availability|fault tolerance|fault-tolerant",
  "Event-driven architecture|event driven|event-driven",
  "Object-oriented programming|OOP|OOPs",
  "JVM",
  "Maven",
  "Gradle",
  "LLM evaluation|LLM evals|model evaluation",
  "LangGraph",
  "Bedrock|Amazon Bedrock",
  "Airflow",
  "Spark",
  "Pandas",
  "LLM orchestration",
  "Vector databases|vector DB",
  "Code review|code reviews",
  "Test automation|automated testing",
  "Cross-functional collaboration|cross-functional teams",
  "Customer discovery",
  "Data pipelines",
  "Selenium",
  "Playwright",
  "Technical design",
  "Architecture",
  "Debugging|troubleshooting",
  "JavaScript|JS",
  "TypeScript|TS",
  "Python",
  "C++",
  "C#",
  "Go|Golang",
  "Rust",
  "Kotlin",
  "Scala",
  "Ruby",
  "PHP",
  "Swift",
  "SQL",
  "NoSQL",
  "MySQL",
  "PostgreSQL|Postgres",
  "DynamoDB",
  "Redis",
  "MongoDB",
  "Elasticsearch",
  "Kafka|Apache Kafka",
  "RabbitMQ",
  "React|React.js|ReactJS",
  "Next.js|NextJS",
  "Angular",
  "Vue|Vue.js",
  "HTML",
  "CSS",
  "Node.js|NodeJS",
  "Spring Boot|SpringBoot",
  "Spring",
  "JPA",
  "Hibernate",
  "Django",
  "FastAPI",
  "Express.js",
  "REST|RESTful",
  "GraphQL",
  "gRPC",
  "OAuth|OAuth2",
  "Linux",
  "Git",
  "CI/CD|CI CD|continuous delivery",
  "GitHub Actions",
  "Jenkins",
  "Docker",
  "Kubernetes|K8s",
  "Terraform",
  "AWS|Amazon Web Services",
  "Azure",
  "GCP|Google Cloud",
  "Lambda",
  "ECS",
  "EC2",
  "S3",
  "SQS",
  "CDK",
  "CloudWatch",
  "Fargate",
  "Serverless",
  "Microservices|Microservice",
  "Distributed systems",
  "System design",
  "Data structures",
  "Algorithms",
  "Unit testing|Unit tests",
  "JUnit",
  "Integration testing|Integration tests",
  "Observability",
  "On-call|On call",
  "Incident response",
  "Monitoring",
  "Payments",
  "Fintech",
  "Agile",
  "Scrum",
  "Mentoring|Mentorship",
  "Communication",
  "Leadership",
  "Project management",
  "Stakeholder management",
  "Data analysis",
  "Excel",
  "Tableau",
  "Power BI",
  "Figma",
  "Product design",
  "User research",
  "Salesforce",
  "Customer support",
  "Recruiting",
  "Machine learning|ML",
  "Deep learning",
  "LLM|LLMs|Large language models",
  "AI agents|Agentic AI",
  "Generative AI|GenAI",
  "MCP|Model Context Protocol",
  "RAG|Retrieval augmented generation",
  "LangChain",
  "PyTorch",
  "TensorFlow",
  "Embeddings",
  "Vector search",
  "Prompt engineering",
].map((x) => x.split("|"));
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const aliases = new Map(
  concepts.flatMap((keys) => keys.map((k) => [k.toLowerCase(), keys] as const)),
);
const cache = new Map<string, RegExp>();
export function includes(text: string, keys: string[]) {
  return keys.some((key) => {
    if (key === "Go")
      return /\bGolang\b|\bGo(?=\s*(?:[,/)]|developer|engineer|programming|language|$))/m.test(
        text,
      );
    const existing = cache.get(key);
    if (existing) return existing.test(text);
    const pattern = new RegExp(
      "(^|[^\\p{L}\\p{N}_])" +
        escape(key).replaceAll(" ", "\\s+") +
        "(?![\\p{L}\\p{N}_])",
      "iu",
    );
    if (aliases.has(key.toLowerCase())) cache.set(key, pattern);
    return pattern.test(text);
  });
}
export function hasTerm(text: string, term: string) {
  const keys = aliases.get(term.toLowerCase()) ?? [term];
  return includes(text, keys);
}
export function requirements(text: string) {
  return concepts
    .filter((keys) => includes(text, keys))
    .map((keys) => keys[0])
    .filter(
      (k) => k !== "Spring" || !includes(text, ["Spring Boot", "SpringBoot"]),
    );
}
export function compareText(cv: string, terms: string[]) {
  const lines = cv
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean);
  const hits = [...new Set(terms)].slice(0, 60).map((term) => {
    const keys = concepts.find((ks) =>
      ks.some((k) => k.toLowerCase() === term.toLowerCase()),
    ) ?? [term];
    const linesFound = lines.filter((line) => includes(line, keys));
    return {
      term,
      line:
        linesFound.find(
          (x) => x.length >= 38 && !/^(skills|technologies)/i.test(x),
        ) ??
        linesFound[0] ??
        "",
    };
  });
  const matched = hits.filter((h) => h.line);
  return {
    hits,
    matched,
    missing: hits.filter((h) => !h.line),
    percent: hits.length
      ? Math.round((100 * matched.length) / hits.length)
      : null,
  };
}
export function extractHighlights(cv: string, terms: string[]) {
  const counts = new Map<string, number>();
  for (const { line } of compareText(cv, terms).matched)
    counts.set(line, (counts.get(line) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).map(([line]) => line);
}
export async function pdfText(file: Blob) {
  if (file.size > 3145728 || (await file.slice(0, 5).text()) !== "%PDF-")
    throw Error("Choose a PDF up to 3 MB.");
  const pdf = await import("pdfjs-dist");
  const url = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdf.GlobalWorkerOptions.workerSrc = url.default;
  const task = pdf.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    useWorkerFetch: false,
    disableFontFace: true,
    useSystemFonts: false,
  });
  try {
    const doc = await task.promise;
    if (doc.numPages > 15)
      throw Error("Select a résumé with at most 15 pages.");
    let text = "";
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      for (const item of content.items)
        if ("str" in item) text += item.str + (item.hasEOL ? "\n" : " ");
      text += "\n";
      page.cleanup();
      if (text.length > 60000) throw Error("Paste a shorter selection.");
    }
    if (!text.trim()) throw Error("No selectable text.");
    return text.trim();
  } finally {
    await task.destroy();
  }
}
