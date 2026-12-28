import { requirements } from "./coverage.ts";
import type { Job } from "./model.ts";
export function reviewAnswer(job: Job, index: number, text: string) {
  const response = text.trim(),
    terms = requirements(job.description),
    mentions = requirements(response);
  const example =
    /\b(when|during|while|once|project|problem|challenge|faced|needed|tasked|had to|responsible|incident)\b/i.test(
      response,
    );
  const action =
    /\bI(?:'ve|’ve)?\s+(?:personally\s+)?(?:[a-z]+ed|built|took|led|made|wrote|ran|chose|drove|set|cut|grew|found|brought|spoke|saw|met|got|did|put)\b/i.test(
      response,
    );
  const outcome =
    /\b(result|outcome|reduced|increased|improved|saved|prevented|learned|avoided|grew|cut|achieved|resolved|shipped|delivered|measured|feedback)\b/i.test(
      response,
    );
  const tradeoff =
    /\b(instead|because|alternative|option|trade.off|risk|chose|versus|compared|constraint|decided)\b/i.test(
      response,
    );
  const role = terms.find((k) => mentions.includes(k));
  const company =
    job.company.trim() &&
    response.toLowerCase().includes(job.company.trim().toLowerCase());
  const checks: [boolean, string, string][] =
    index === 0
      ? [
          [
            !!company,
            "Company mentioned",
            "What specifically attracts you to " + job.company + "?",
          ],
          [
            !!role || /\b(role|work|team|product|position)\b/i.test(response),
            "Connection to the role",
            "Which responsibility interests you most, and why?",
          ],
          [
            action,
            "Personal example",
            "What have you done that prepares you for this role?",
          ],
        ]
      : index === 4
        ? [
            [
              response.includes("?"),
              "Direct question",
              "What would you ask the interviewer directly?",
            ],
            [
              /\b(how|what|why|which)\b/i.test(response),
              "Open-ended wording",
              "How could you invite a specific story from the team?",
            ],
            [
              /\b(team|success|impact|priority|priorities|decision|challenge|growth|measure|product)\b/i.test(
                response,
              ),
              "Team or impact",
              "What would success look like in your first 90 days?",
            ],
          ]
        : [
            [
              example,
              "Context",
              "What problem were you facing, and who was affected?",
            ],
            [
              action,
              "Personal contribution",
              "What did you personally change, and how did you do it?",
            ],
            [
              tradeoff,
              "Decision or trade-off",
              "Which alternative did you consider and why did you reject it?",
            ],
            [
              outcome,
              "Result or learning",
              "What changed after your work? Give an outcome you can verify.",
            ],
          ];
  return {
    found: checks.filter((c) => c[0]).map((c) => c[1]),
    next:
      checks.find((c) => !c[0])?.[2] ??
      (role
        ? "What would you change about your use of " +
          role +
          " if you did this again?"
        : "What would you do differently next time?"),
    long: response.split(/\s+/).length > 260,
  };
}
