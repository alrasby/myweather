import copy
import unittest
from nree_measure import measure, compare

SHA = "a"*40
def record(run_id=1, seconds=10):
    expected = dict(id=run_id, run_attempt=1, workflow_id=5, head_sha=SHA,
                    repository="alrasby/Kashif", event="push", scope="debug-unit-lint-build",
                    required_jobs=["verify"])
    run = dict(expected, repository={"full_name":"alrasby/Kashif"}, status="completed",
               conclusion="success")
    job = dict(id=run_id*10, name="verify", run_id=run_id, run_attempt=1,
               head_sha=SHA, status="completed", conclusion="success",
               started_at="2026-12-22T00:00:00Z", completed_at=f"2026-12-22T00:00:{seconds:02d}Z",
               labels=["ubuntu-latest"])
    return {"expected":expected, "run":run, "jobs":{"total_count":1,"jobs":[job]}}

class EvidenceTests(unittest.TestCase):
    def test_success(self):
        v=measure(record())
        self.assertTrue(v["declared_job_gates_passed"])
        self.assertEqual(v["runner_seconds"],10)
    def test_compare(self):
        v=compare(measure(record()),measure(record(2,8)))
        self.assertEqual(v["observed_delta_percent"],20)
    def test_failed_job_counts_but_not_comparable(self):
        r=record()
        r["jobs"]["jobs"][0]["conclusion"]="failure"
        r["run"]["conclusion"]="failure"
        v=measure(r)
        self.assertEqual(v["runner_seconds"],10)
        self.assertFalse(v["declared_job_gates_passed"])
        with self.assertRaises(ValueError): compare(v,measure(record(2)))
    def test_required_skipped_is_not_success(self):
        r=record()
        r["jobs"]["jobs"][0]["conclusion"]="skipped"
        self.assertFalse(measure(r)["declared_job_gates_passed"])
    def test_optional_skip_and_parallel_sum(self):
        r=record()
        jobs=r["jobs"]["jobs"]
        jobs.append(dict(jobs[0],id=21,name="prepare"))
        jobs.append(dict(jobs[0],id=22,name="publish",conclusion="skipped",
                         started_at=None,completed_at=None))
        r["jobs"]["total_count"]=3
        self.assertEqual(measure(r)["runner_seconds"],20)
    def test_new_required_prepare(self):
        r=record(2,8)
        r["expected"]["extra_required_jobs"]=["prepare"]
        r["jobs"]["jobs"].append(dict(r["jobs"]["jobs"][0],id=21,name="prepare",
                                      completed_at="2026-12-22T00:00:01Z"))
        r["jobs"]["total_count"]=2
        self.assertEqual(compare(measure(record()),measure(r))["observed_delta_seconds"],1)
        r["jobs"]["jobs"][1]["conclusion"]="skipped"
        self.assertFalse(measure(r)["declared_job_gates_passed"])
    def test_missing_page(self):
        r=record(); r["jobs"]["total_count"]=2
        with self.assertRaises(ValueError): measure(r)
    def test_wrong_run_head(self):
        r=record(); r["run"]["head_sha"]="b"*40
        with self.assertRaises(ValueError): measure(r)
    def test_wrong_job_head(self):
        r=record(); r["jobs"]["jobs"][0]["head_sha"]="b"*40
        with self.assertRaises(ValueError): measure(r)
    def test_wrong_attempt(self):
        r=record(); r["jobs"]["jobs"][0]["run_attempt"]=2
        with self.assertRaises(ValueError): measure(r)
    def test_wrong_repo(self):
        r=record(); r["run"]["repository"]["full_name"]="someone/else"
        with self.assertRaises(ValueError): measure(r)
    def test_duplicate_job(self):
        r=record(); r["jobs"]["jobs"].append(copy.deepcopy(r["jobs"]["jobs"][0])); r["jobs"]["total_count"]=2
        with self.assertRaises(ValueError): measure(r)
    def test_missing_required(self):
        r=record(); r["expected"]["required_jobs"].append("sign")
        with self.assertRaises(ValueError): measure(r)
    def test_missing_timestamps(self):
        r=record(); r["jobs"]["jobs"][0]["started_at"]=None
        with self.assertRaises(ValueError): measure(r)
    def test_incomplete(self):
        r=record(); r["run"]["status"]="in_progress"
        with self.assertRaises(ValueError): measure(r)
    def test_scope_mismatch(self):
        r=record(2); r["expected"]["scope"]="release"
        with self.assertRaises(ValueError): compare(measure(record()),measure(r))
    def test_runner_mismatch(self):
        r=record(2); r["jobs"]["jobs"][0]["labels"]=["windows-latest"]
        with self.assertRaises(ValueError): compare(measure(record()),measure(r))
    def test_same_attempt(self):
        with self.assertRaises(ValueError): compare(measure(record()),measure(record()))
    def test_regression_is_negative(self):
        self.assertEqual(compare(measure(record()),measure(record(2,12)))["observed_delta_percent"],-20)
    def test_negative_time(self):
        r=record(); r["jobs"]["jobs"][0]["completed_at"]="2026-12-21T00:00:00Z"
        with self.assertRaises(ValueError): measure(r)

if __name__ == "__main__": unittest.main()
