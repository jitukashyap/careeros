"""Read-only local MCP tools. Only a user-selected tracker.json can be opened."""
import json
import math
import os
import re
from collections import Counter
from pathlib import Path

from mcp.server.fastmcp import FastMCP
from mcp.types import ToolAnnotations

server = FastMCP("CareerOS local")
read_only = ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False)


def snapshot():
    path = Path(os.environ["CAREEROS_EXPORT"])
    if not path.is_absolute() or path.name != "tracker.json" or path.is_symlink():
        raise ValueError("Select an absolute path to an extracted tracker.json")
    if path.stat().st_size > 64 * 1024 * 1024:
        raise ValueError("Export exceeds 64 MB")
    data = json.loads(path.read_text(encoding="utf-8"))
    jobs = {j["id"]: j for j in data["jobs"] if not j.get("archived")}
    return jobs, data["tasks"]


def labels(job):
    return {k: str(job.get(k, ""))[:240] for k in ("company", "title", "stage", "location")}


def tokens(text):
    return Counter(re.findall(r"[\w+#.]+", text.casefold().replace(".", " ")))


@server.tool(annotations=read_only)
def find_roles(query: str) -> list[dict]:
    """Search saved roles by title, company, location and description using TF-IDF. Returns labels only."""
    if not query.strip() or len(query) > 200:
        raise ValueError("Supply 1 to 200 characters")
    jobs, _ = snapshot()
    terms = tokens(query)
    matches = []
    frequency = Counter()
    for job in jobs.values():
        words = tokens(" ".join(labels(job).values()) + " " + job.get("description", ""))
        hits = words.keys() & terms.keys()
        if hits:
            frequency.update(hits)
            matches.append((job, {word: words[word] for word in hits}))
    def score(pair):
        return sum((1 + math.log(n)) * (1 + math.log((1 + len(jobs)) / (1 + frequency[word])))
                   for word, n in pair[1].items())
    return [labels(job) for job, _ in sorted(matches, key=score, reverse=True)[:10]]


@server.tool(annotations=read_only)
def open_reminders() -> list[dict]:
    """Show the next 20 outstanding due times and role labels. Omits reminder text."""
    jobs, tasks = snapshot()
    rows = []
    for item in tasks:
        job = jobs.get(item["job"])
        if job and not item["done"] and job["stage"] != "Closed":
            rows.append({**labels(job), "due": item["due"]})
    return sorted(rows, key=lambda row: row["due"])[:20]


@server.tool(annotations=read_only)
def stage_counts() -> dict[str, int]:
    """Count non-archived jobs by their current stage."""
    jobs, _ = snapshot()
    return dict(Counter(job["stage"] for job in jobs.values()))


if __name__ == "__main__":
    server.run(transport="stdio")
