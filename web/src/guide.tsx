import { BookOpen } from "lucide-react";
const instructions = [
  [
    "Add a job or import application emails. Check the employer, role and date before saving.",
    "Open the job to add the full description and the resume you submitted. Update the stage as you hear back.",
    "Select a stage card to filter active jobs. Its ring shows the share of active jobs at that stage. Select it again to return to all jobs.",
    "Switch between list and board without losing filters. Drag a card to another stage or open a job and change Stage.",
    "Use Compare roles to weigh another opening, or Practice to prepare for this one.",
  ],
  [
    "Choose Add reminder, select an active application and enter a task.",
    "Set the due time in your local time zone and save. A calendar download is a one-time copy.",
    "Mark the task done after following up, or edit it to reschedule.",
  ],
  [
    "Select a review mode and read its guide. Choose a saved job or paste the description.",
    "Correct the skill list, then paste your resume or add up to five PDF, DOCX or TXT files.",
    "Compare versions. Open a skill to check the source lines, then save the report or request a plan.",
  ],
  [
    "Choose Jobs to weigh openings or Resume versions to pick a document for one job.",
    "For Jobs, select two to five tracked roles or paste descriptions. Optionally add one resume to score every role.",
    "Run the comparison. Filter to differences and expand a skill for its source. Use Review resume to work on a single role.",
  ],
  [
    "Choose a tracked role and select an interview question.",
    "Draft your response, then choose Review my answer. Check the wording feedback and answer the follow-up.",
    "Record the interview round and save your answers before changing roles. The review checks structure only.",
  ],
  [
    "Check the date coverage and the number of tracked applications.",
    "Use the stage breakdown to see where applications stand. Read common skills alongside the number of descriptions available.",
    "Open an overdue application or choose Remind me to plan a follow-up.",
  ],
  [
    "Choose your role, skills, location and experience. You can add a resume to prioritize skills with examples.",
    "Review the source and date. Open the original listing to confirm eligibility.",
    "Compare resume to inspect gaps, or Save job and select the role in Compare. Switch out of Offline to load feeds.",
  ],
];
export function Guide({ title, steps }: { title: string; steps: string[] }) {
  return (
    <details className="how">
      <summary>
        <BookOpen aria-hidden="true" />
        {title}
      </summary>
      <ol>
        {steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
    </details>
  );
}
export function PageGuide({ page, name }: { page: number; name: string }) {
  return (
    <ol className="helpSteps" aria-label={name}>
      {instructions[page].map((s) => (
        <li key={s}>{s}</li>
      ))}
    </ol>
  );
}
