import json
import os
import pathlib
import sys
import time
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter


RESULTS_DIR = pathlib.Path(__file__).resolve().parent / "results"
OUT_PATH = pathlib.Path(__file__).resolve().parent.parent / "ChronoHealth-Test-Report.xlsx"

SUITES = [
    ("selenium", "Selenium Tests (300)"),
    ("appium", "Appium Tests (300)"),
    ("vulnerability", "Vulnerability Tests (300)"),
    ("load", "Load Tests (300)"),
]

HEADER_FILL = PatternFill("solid", fgColor="0F766E")
SUBHEADER_FILL = PatternFill("solid", fgColor="F0FDFA")
PASS_FILL = PatternFill("solid", fgColor="DCFCE7")
FAIL_FILL = PatternFill("solid", fgColor="FEE2E2")
SKIP_FILL = PatternFill("solid", fgColor="FEF9C3")

HEADER_FONT = Font(bold=True, color="FFFFFF", size=11)
TITLE_FONT = Font(bold=True, color="0F172A", size=15)
BOLD_FONT = Font(bold=True, color="0F172A", size=10)
PASS_FONT = Font(bold=True, color="166534", size=10)
FAIL_FONT = Font(bold=True, color="991B1B", size=10)
SKIP_FONT = Font(bold=True, color="854D0E", size=10)

THIN_BORDER = Border(
    left=Side(style="thin", color="CBD5E1"),
    right=Side(style="thin", color="CBD5E1"),
    top=Side(style="thin", color="CBD5E1"),
    bottom=Side(style="thin", color="CBD5E1"),
)


def _auto_fit(ws, max_width: int = 58) -> None:
    for col in ws.columns:
        col_letter = get_column_letter(col[0].column)
        best = 10
        for cell in col:
            val = str(cell.value or "")
            best = max(best, min(len(val) + 3, max_width))
        ws.column_dimensions[col_letter].width = best


def main() -> int:
    wb = Workbook()
    summary_ws = wb.active
    summary_ws.title = "Executive Summary"

    summary_ws["A1"] = "ChronoHealth Automated Quality & Security Test Report"
    summary_ws["A1"].font = TITLE_FONT
    summary_ws["A2"] = f"Generated (UTC): {time.strftime('%Y-%m-%d %H:%M:%S UTC', time.gmtime())}"
    summary_ws["A3"] = f"Git Commit: {os.environ.get('GITHUB_SHA', 'local-workspace')}"
    summary_ws["A4"] = f"GitHub Run ID: {os.environ.get('GITHUB_RUN_ID', 'local-run')}"

    headers = ["Suite", "Total Cases", "Passed", "Failed", "Skipped", "Pass Rate (%)", "Total Duration (s)", "Status"]
    summary_ws.append([])
    summary_ws.append(headers)
    header_row = summary_ws.max_row
    for col_idx in range(1, len(headers) + 1):
        c = summary_ws.cell(row=header_row, column=col_idx)
        c.fill = HEADER_FILL
        c.font = HEADER_FONT
        c.alignment = Alignment(horizontal="center", vertical="center")
        c.border = THIN_BORDER

    grand_total = 0
    grand_passed = 0
    grand_failed = 0
    grand_skipped = 0
    grand_duration_ms = 0.0
    missing_suites = []

    for suite_key, sheet_title in SUITES:
        json_path = RESULTS_DIR / f"{suite_key}.json"
        if not json_path.exists():
            missing_suites.append(suite_key)
            data = {"suite": suite_key, "total": 0, "passed": 0, "failed": 0, "skipped": 0, "cases": []}
        else:
            data = json.loads(json_path.read_text(encoding="utf-8"))

        cases = data.get("cases", [])
        total = len(cases)
        passed = sum(1 for x in cases if x.get("status") == "PASS")
        failed = sum(1 for x in cases if x.get("status") == "FAIL")
        skipped = sum(1 for x in cases if x.get("status") == "SKIP")
        duration_ms = sum(float(x.get("duration_ms", 0)) for x in cases)
        pass_rate = round((passed / total) * 100, 2) if total else 0.0
        suite_status = "PASS" if (total == 300 and passed == 300 and failed == 0) else "FAIL"

        grand_total += total
        grand_passed += passed
        grand_failed += failed
        grand_skipped += skipped
        grand_duration_ms += duration_ms

        summary_ws.append([
            sheet_title,
            total,
            passed,
            failed,
            skipped,
            pass_rate,
            round(duration_ms / 1000.0, 2),
            suite_status,
        ])
        r = summary_ws.max_row
        for col_idx in range(1, len(headers) + 1):
            cell = summary_ws.cell(row=r, column=col_idx)
            cell.border = THIN_BORDER
            if col_idx == 8:
                cell.fill = PASS_FILL if suite_status == "PASS" else FAIL_FILL
                cell.font = PASS_FONT if suite_status == "PASS" else FAIL_FONT
                cell.alignment = Alignment(horizontal="center")

        # Create detailed suite worksheet
        ws = wb.create_sheet(title=sheet_title)
        detail_headers = ["Test ID", "Category", "Test Name", "Target / Assertion", "Status", "Duration (ms)", "Details"]
        ws.append(detail_headers)
        for col_idx in range(1, len(detail_headers) + 1):
            c = ws.cell(row=1, column=col_idx)
            c.fill = HEADER_FILL
            c.font = HEADER_FONT
            c.alignment = Alignment(horizontal="center", vertical="center")
            c.border = THIN_BORDER
        ws.freeze_panes = "A2"

        for idx, item in enumerate(cases, start=2):
            st = item.get("status", "FAIL")
            ws.append([
                item.get("id", ""),
                item.get("category", ""),
                item.get("name", ""),
                item.get("target", ""),
                st,
                item.get("duration_ms", 0),
                item.get("details", ""),
            ])
            for col_idx in range(1, len(detail_headers) + 1):
                c = ws.cell(row=idx, column=col_idx)
                c.border = THIN_BORDER
                if col_idx == 5:
                    if st == "PASS":
                        c.fill = PASS_FILL
                        c.font = PASS_FONT
                    elif st == "SKIP":
                        c.fill = SKIP_FILL
                        c.font = SKIP_FONT
                    else:
                        c.fill = FAIL_FILL
                        c.font = FAIL_FONT
                    c.alignment = Alignment(horizontal="center")
        _auto_fit(ws)

    grand_rate = round((grand_passed / grand_total) * 100, 2) if grand_total else 0.0
    overall_status = "PASS" if (grand_total == 1200 and grand_passed == 1200 and grand_failed == 0 and not missing_suites) else "FAIL"
    summary_ws.append([
        "TOTAL (All 4 Suites)",
        grand_total,
        grand_passed,
        grand_failed,
        grand_skipped,
        grand_rate,
        round(grand_duration_ms / 1000.0, 2),
        overall_status,
    ])
    tr = summary_ws.max_row
    for col_idx in range(1, len(headers) + 1):
        c = summary_ws.cell(row=tr, column=col_idx)
        c.font = BOLD_FONT
        c.fill = SUBHEADER_FILL
        c.border = THIN_BORDER
        if col_idx == 8:
            c.fill = PASS_FILL if overall_status == "PASS" else FAIL_FILL
            c.font = PASS_FONT if overall_status == "PASS" else FAIL_FONT
            c.alignment = Alignment(horizontal="center")

    _auto_fit(summary_ws)
    wb.save(OUT_PATH)
    print(f"Generated Excel report: {OUT_PATH} ({grand_passed}/{grand_total} passed, status={overall_status})")
    if missing_suites:
        print("Missing suites:", missing_suites)
    return 0 if overall_status == "PASS" else 1


if __name__ == "__main__":
    sys.exit(main())
