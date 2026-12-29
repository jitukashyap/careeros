// Apply only to drafts. Original lines remain available for attribution.
export function plainDraft(input: string) {
  return input
    .replace(/(\d)[ \t]*\u2014[ \t]*(?=\d)/g, "$1 to ")
    .replace(/^[ \t]*\u2014[ \t]*/gm, "- ")
    .replace(/[ \t]*\u2014[ \t]*/g, ", ")
    .replace(/\butilized\b/gi, (word) =>
      word.startsWith("U") ? "Used" : "used",
    )
    .replace(/\bin order to\b/gi, "to")

    .replace(/[ \t]+$/gm, "");
}
export function writingNotes(input: string) {
  const notes: string[] = [];
  if (/\u2014/.test(input))
    notes.push(
      "Check the long dashes. A comma or a new sentence may read better.",
    );
  if (
    /\b(results[- ]driven|passionate|highly motivated|seasoned|cutting[- ]edge|best[- ]in[- ]class|world[- ]class|robust|seamlessly|leveraged|spearheaded)\b/i.test(
      input,
    )
  )
    notes.push("Replace broad claims with the specific change you made.");
  if (/\b(responsible for|worked on|helped with)\b/i.test(input))
    notes.push(
      "Name your part in the work. What did you build, fix or decide?",
    );
  if (input.split("\n").some((s) => s.trim().split(/\s+/).length > 36))
    notes.push(
      "One line is over 36 words. Try separating the work from the result.",
    );
  return notes;
}
