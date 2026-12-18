"""Build a requirements matrix from this run's Surefire, Cypress and JMeter artifacts."""
import json
import xml.etree.ElementTree as ET
from pathlib import Path

RESULTS = Path(__file__).resolve().parents[1] / "results"
REQUIREMENTS = [
    ("REQ-01", "Sign in with valid credentials", "E2E-01", "e2e01ValidLogin", "Selenium"),
    ("REQ-01", "Sign in with valid credentials", "CY-01", "cy01ValidLogin", "Cypress"),
    ("REQ-02", "Reject invalid credentials and keep protected routes locked", "E2E-02", "e2e02InvalidLogin", "Selenium"),
    ("REQ-03", "Fill a BUY and debit USDT and credit BTC", "E2E-03", "e2e03BuyUpdatesWallet", "Selenium"),
    ("REQ-04", "Fill a SELL and credit USDT and debit BTC", "E2E-04", "e2e04SellUpdatesWallet", "Selenium"),
    ("REQ-05", "Reject an unaffordable BUY without changing wallet or history", "E2E-05", "e2e05RejectUnaffordableBuy", "Selenium"),
    ("REQ-07", "Display filled BUY and SELL executions with accurate trade details", "E2E-06", "e2e06DisplaysFilledTradeHistory", "Selenium"),
    ("REQ-P01", "Authenticate concurrent users within the configured p95 budget", "PERF-01", "perf01", "JMeter"),
    ("REQ-P02", "Read wallets and trade history within the configured p95 budget", "PERF-02", "perf02", "JMeter"),
    ("REQ-P03", "Settle paired BUY and SELL orders within the configured p95 budget", "PERF-03", "perf03", "JMeter"),
]


def junit_results(files):
    outcomes = {}
    ranking = {"PASS": 0, "SKIP": 1, "FAIL": 2}
    for path in files:
        for case in ET.parse(path).iter("testcase"):
            name = case.get("name", "").split()[-1:]
            if not name:
                continue
            if case.find("failure") is not None or case.find("error") is not None:
                status = "FAIL"
            elif case.find("skipped") is not None:
                status = "SKIP"
            else:
                status = "PASS"
            if ranking[status] >= ranking.get(outcomes.get(name[0]), -1):
                outcomes[name[0]] = status
    return outcomes


def main():
    RESULTS.mkdir(exist_ok=True)
    selenium = junit_results(sorted(RESULTS.glob("selenium/junit/TEST-*.xml")))
    cypress = junit_results(sorted(RESULTS.glob("cypress/junit/results-*.xml")))
    summary = RESULTS / "jmeter/summary.json"
    performance = json.loads(summary.read_text(encoding="utf-8")) if summary.is_file() else {}
    statuses = {"Selenium": selenium, "Cypress": cypress,
                "JMeter": {name: item["status"] for name, item in performance.items()}}
    lines = [
        "# Requirements traceability matrix",
        "",
        "| Requirement | Acceptance criterion | Test case | Tool | Result | Evidence |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    for requirement, criterion, case, identifier, tool in REQUIREMENTS:
        status = statuses[tool].get(identifier, "NO RESULT")
        evidence = "—"
        if tool == "Selenium" and identifier in selenium:
            evidence = "[Extent report](selenium/index.html)"
            screenshot = RESULTS / "selenium/screenshots" / (identifier + ".png")
            if screenshot.is_file():
                evidence += f" · [Screenshot]({screenshot.relative_to(RESULTS).as_posix()})"
        elif tool == "Cypress" and identifier in cypress:
            evidence = "[Execution log](cypress/execution.log)"
        elif tool == "JMeter" and identifier in performance:
            metrics = performance[identifier]
            evidence = f'[p95 {metrics["p95Ms"]} ms, limit {metrics["p95LimitMs"]} ms](jmeter/summary.json)'
        lines.append(f"| {requirement} | {criterion} | `{case}` | {tool} | {status} | {evidence} |")
    lines.extend(["", "`NO RESULT` means the expected execution artifact had no result for that case."])
    (RESULTS / "traceability.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
