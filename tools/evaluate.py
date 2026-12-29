"""Compare the app's evidence classifier with a literal baseline and optional predictions."""
import json
from pathlib import Path
import re
import subprocess
import sys

here = Path(__file__).resolve().parent
cases = json.loads((here / "evidence.json").read_text())
expected = {case["id"]: case["expected"] for case in cases}


def grade(name, predictions):
    if set(predictions) != set(expected) or not all(
        type(v) in (int, float) and v in (0, 0.4, 1) for v in predictions.values()
    ):
        raise ValueError("One numeric label per benchmark case is required")
    wrong = [key for key in expected if expected[key] != predictions[key]]
    overstated = [key for key in wrong if predictions[key] > expected[key]]
    print(f"{name} | {len(expected)-len(wrong)}/{len(expected)} exact | "
          f"{len(overstated)} overstated | misses {', '.join(wrong) or 'none'}")
    return wrong


if __name__ == "__main__":
    grade("literal presence", {
        c["id"]: int(bool(re.search(r"\b" + re.escape(c["skill"]) + r"\b", c["text"], re.I)))
        for c in cases
    })
    program = """
        import { fit } from './src/fit.ts';
        import { readFileSync } from 'node:fs';
        const cases=JSON.parse(readFileSync(0,'utf8'));
        console.log(JSON.stringify(Object.fromEntries(cases.map(({id,skill,text})=>
          [id,fit(text,skill,[skill]).rows[0].quality]))));
    """
    completed = subprocess.run(["node", "--import", "tsx", "--input-type=module", "-e", program],
                               input=json.dumps(cases), cwd=here.parent / "web",
                               capture_output=True, text=True, check=True)
    errors = grade("CareerOS", json.loads(completed.stdout))
    for path in sys.argv[1:]:
        grade(Path(path).stem, json.loads(Path(path).read_text()))
    sys.exit(bool(errors))
