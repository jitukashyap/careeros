import { fit, comparisonText } from "./fit";
import { requirements } from "./coverage";
const field = (id: string) =>
  document.getElementById(id) as HTMLTextAreaElement;
const jd = field("job"),
  cv = field("cv"),
  out = field("report"),
  terms = field("terms");
jd.oninput = () => {
  terms.value = requirements(jd.value).join(", ");
  out.textContent = "";
};
cv.oninput = terms.oninput = () => {
  out.textContent = "";
};
field("compare").onclick = () => {
  const result = fit(
    cv.value,
    jd.value,
    terms.value.split(",").map((x) => x.trim()),
  );
  out.textContent =
    !jd.value.trim() || !cv.value.trim()
      ? "Paste both texts first."
      : result.score === null
        ? "Enter at least one skill to check."
        : comparisonText(result);
};
field("clear").onclick = () => {
  cv.value = jd.value = terms.value = out.textContent = "";
};
