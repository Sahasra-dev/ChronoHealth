import json
import os
import pathlib
import time
import pytest


RESULTS_DIR = pathlib.Path(__file__).resolve().parent / "results"
RESULTS_DIR.mkdir(parents=True, exist_ok=True)


def _infer_suite(nodeid: str) -> str:
    norm = nodeid.replace("\\", "/")
    if "/selenium/" in norm:
        return "selenium"
    if "/appium/" in norm:
        return "appium"
    if "/vulnerability/" in norm:
        return "vulnerability"
    if "/load/" in norm:
        return "load"
    return "other"


class JsonResultCollector:
    def __init__(self) -> None:
        self.records: dict[str, list[dict]] = {}
        self.durations: dict[str, float] = {}

    @pytest.hookimpl(hookwrapper=True)
    def pytest_runtest_makereport(self, item, call):
        outcome = yield
        report = outcome.get_result()
        if report.when == "setup" and report.failed:
            self._record(item, "FAIL", report.duration * 1000, str(report.longrepr))
        elif report.when == "call":
            status = "PASS" if report.passed else ("SKIP" if report.skipped else "FAIL")
            details = ""
            if hasattr(item, "user_properties"):
                for k, v in item.user_properties:
                    if k == "detail":
                        details = str(v)
            if report.failed:
                details = str(report.longrepr).splitlines()[-1] if report.longrepr else "Failed"
            self._record(item, status, report.duration * 1000, details)

    def _record(self, item, status: str, duration_ms: float, details: str) -> None:
        suite = _infer_suite(item.nodeid)
        props = dict(getattr(item, "user_properties", []))
        entry = {
            "id": props.get("tc_id", item.name),
            "suite": suite,
            "category": props.get("category", suite.title()),
            "name": props.get("tc_name", item.name),
            "target": props.get("target", item.nodeid),
            "status": status,
            "duration_ms": round(duration_ms, 2),
            "details": details or props.get("detail", "Assertion passed"),
        }
        self.records.setdefault(suite, []).append(entry)

    def pytest_sessionfinish(self, session, exitstatus):
        for suite, items in self.records.items():
            out_file = RESULTS_DIR / f"{suite}.json"
            payload = {
                "suite": suite,
                "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "total": len(items),
                "passed": sum(1 for x in items if x["status"] == "PASS"),
                "failed": sum(1 for x in items if x["status"] == "FAIL"),
                "skipped": sum(1 for x in items if x["status"] == "SKIP"),
                "cases": items,
            }
            out_file.write_text(json.dumps(payload, indent=2), encoding="utf-8")


def pytest_configure(config):
    if not config.pluginmanager.has_plugin("chronohealth_json_collector"):
        config.pluginmanager.register(JsonResultCollector(), "chronohealth_json_collector")


@pytest.fixture
def record_meta(request):
    def _set(tc_id: str, category: str, tc_name: str, target: str, detail: str = ""):
        request.node.user_properties.append(("tc_id", tc_id))
        request.node.user_properties.append(("category", category))
        request.node.user_properties.append(("tc_name", tc_name))
        request.node.user_properties.append(("target", target))
        if detail:
            request.node.user_properties.append(("detail", detail))
    return _set
