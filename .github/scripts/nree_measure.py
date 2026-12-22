#!/usr/bin/env python3
"""Offline, advisory runner-time accounting for one finished GitHub Actions attempt.

Inputs are an independently reviewed scope/identity manifest and complete raw REST
run + attempt-jobs exports. Never dispatches Actions or authorizes artifact reuse.
"""
import argparse
import datetime as dt
import json
import re
import sys
from pathlib import Path


def require(condition, message):
    if not condition:
        raise ValueError(message)


def instant(value):
    require(isinstance(value, str), "missing timestamp")
    result = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
    require(result.tzinfo is not None, "timestamp must have timezone")
    return result


def measure(record):
    want, run, response = (record[k] for k in ("expected", "run", "jobs"))
    for key in ("id", "run_attempt", "workflow_id"):
        require(type(want[key]) is int and want[key] > 0, f"invalid expected {key}")
        require(run[key] == want[key], f"run {key} mismatch")
    require(re.fullmatch(r"[0-9a-f]{40}", want["head_sha"]) is not None,
            "expected exact source SHA")
    require(run["head_sha"] == want["head_sha"], "run source SHA mismatch")
    require(run["repository"]["full_name"].casefold() == want["repository"].casefold(),
            "repository mismatch")
    require(run["event"] == want["event"], "event mismatch")
    require(isinstance(want["scope"], str) and want["scope"].strip(), "missing reviewed scope")
    require(run["status"] == "completed", "run is not completed")
    required = want["required_jobs"]
    require(isinstance(required, list) and required and
            all(isinstance(x, str) and x for x in required) and len(set(required)) == len(required),
            "invalid required job list")
    extra = want.get("extra_required_jobs", [])
    require(isinstance(extra, list) and all(isinstance(x, str) and x for x in extra)
            and len(set(extra)) == len(extra) and not set(extra) & set(required),
            "invalid extra required job list")
    all_required = set(required + extra)
    jobs = response["jobs"]
    require(type(response["total_count"]) is int and response["total_count"] == len(jobs)
            and jobs, "jobs list missing or incomplete; fetch all pages of exact attempt")
    ids, names, rows = set(), set(), []
    for job in jobs:
        require(type(job["id"]) is int and job["id"] > 0 and job["id"] not in ids,
                "invalid or duplicate job ID")
        require(job["name"] not in names, "ambiguous duplicate job name")
        ids.add(job["id"])
        names.add(job["name"])
        require(job["run_id"] == want["id"] and job["run_attempt"] == want["run_attempt"]
                and job["head_sha"] == want["head_sha"], "job identity mismatch")
        require(job["status"] == "completed", "job not completed")
        conclusion = job["conclusion"]
        require(isinstance(conclusion, str) and conclusion, "missing job conclusion")
        if conclusion == "skipped":
            seconds = 0.0
            labels = []
        else:
            seconds = (instant(job["completed_at"]) - instant(job["started_at"])).total_seconds()
            require(seconds >= 0, "negative job duration")
            require(isinstance(job["labels"], list) and job["labels"]
                    and all(isinstance(x, str) and x for x in job["labels"]), "missing runner labels")
            labels = sorted(job["labels"])
        rows.append({"name": job["name"], "conclusion": conclusion, "seconds": seconds,
                     "runner_labels": labels})
    require(all_required <= names, "required job absent")
    passed = (run["conclusion"] == "success" and
              all(j["conclusion"] in ("success", "skipped") for j in rows) and
              all(j["conclusion"] == "success" for j in rows if j["name"] in all_required))
    return {"repository": want["repository"], "run_id": want["id"],
            "attempt": want["run_attempt"], "head_sha": want["head_sha"],
            "event": want["event"], "workflow_id": want["workflow_id"],
            "scope": want["scope"], "required_jobs": sorted(required), "extra_required_jobs": sorted(extra),
            "conclusion": run["conclusion"], "declared_job_gates_passed": passed,
            "runner_seconds": sum(j["seconds"] for j in rows), "jobs": rows,
            "note": "Sum of started/completed job durations, not billing or release eligibility."}


def compare(baseline, current):
    for key in ("repository", "workflow_id", "event", "scope", "required_jobs"):
        require(baseline[key] == current[key], f"not comparable: {key} differs")
    require((baseline["run_id"], baseline["attempt"]) != (current["run_id"], current["attempt"]),
            "same attempt is not a comparison")
    require(baseline["declared_job_gates_passed"] and current["declared_job_gates_passed"],
            "cannot compare savings: declared job gates did not pass on both runs")
    def label_sets(r):
        return {tuple(j["runner_labels"]) for j in r["jobs"] if j["conclusion"] != "skipped"}
    require(label_sets(baseline) == label_sets(current), "runner label sets differ")
    # Required job runner configurations must remain identical; allow a preparation
    # job to be added or retired, but a human must independently review gate content.
    for name in baseline["required_jobs"]:
        old = next(j for j in baseline["jobs"] if j["name"] == name)
        new = next(j for j in current["jobs"] if j["name"] == name)
        require(old["runner_labels"] == new["runner_labels"], f"runner changed for {name}")
    b, c = baseline["runner_seconds"], current["runner_seconds"]
    require(b > 0, "zero baseline duration")
    return {"baseline": baseline, "current": current,
            "observed_delta_seconds": b - c, "observed_delta_percent": round((b-c)/b*100, 2),
            "note": "Positive delta = lower observed duration. Single pair; not causal, "
                    "not billed savings. Review equal test scope, variants, toolchains, "
                    "cache state, signatures and upgrade evidence independently."}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("record", type=Path)
    parser.add_argument("--compare", type=Path, metavar="CURRENT")
    args = parser.parse_args()
    try:
        first = measure(json.loads(args.record.read_text(encoding="utf-8")))
        result = compare(first, measure(json.loads(args.compare.read_text(encoding="utf-8")))) if args.compare else first
        print(json.dumps(result, indent=2, ensure_ascii=False))
        return 0
    except (ValueError, KeyError, TypeError, OSError, AttributeError) as e:
        print(f"NREE measurement rejected: {e}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
