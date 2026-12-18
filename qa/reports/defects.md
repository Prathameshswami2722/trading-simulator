# Defect report

| ID | Title | Status | Severity | Priority | Requirement | Test |
| --- | --- | --- | --- | --- | --- | --- |
| TS-001 | Trade History has no side filter controls | Open | Medium (S3) | High (P2) | REQ-06 (original filter requirement) | Former filter test |

## TS-001 — Trade History has no side filter controls

**Environment** — APEX Terminal at `/trade-history`, signed in to an isolated paper account with one BUY and one SELL.

**Reproduction**

1. Fill a BTC/USDT BUY and SELL for the same paper account.
2. Sign in and open **Trade History** from the workspace navigation.
3. Verify both executions appear, then look for **BUY**, **SELL**, and **ALL** controls.

**Expected** — BUY displays only BUY executions, SELL displays only SELL executions, and ALL restores both rows.

**Actual** — The mixed history table appears without side filter controls. The original browser test failed waiting for BUY. The active Selenium suite now verifies filled execution details under REQ-07. The active route renders `History` from `Terminal.jsx`. The older `components/TradesTable.jsx` contains filters but is outside that route.

**Severity and priority rationale** — History is readable, but users cannot isolate executions by side. The gap affected an original acceptance scenario.

[Active route](../../trading-simulator/frontend/src/pages/Terminal.jsx) · [Screenshot from the original filter test](evidence/TS-001-trade-history.png)
