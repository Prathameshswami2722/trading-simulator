# Requirements traceability matrix

The Selenium suite was rerun on 10 December 2026 against an isolated MongoDB replica set and deterministic ticker feed. Cypress and JMeter results are from the earlier local verification on the same date. JMeter used four users, five loops per user, and a two-second ramp per workload.

| Requirement | Acceptance criterion | Test case | Tool | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| REQ-01 | Sign in with valid credentials | `E2E-01` | Selenium | PASS | [Extent report](../results/selenium/index.html) |
| REQ-01 | Sign in with valid credentials | `CY-01` | Cypress | PASS | [Execution log](../results/cypress/execution.log) |
| REQ-02 | Reject invalid credentials and keep protected routes locked | `E2E-02` | Selenium | PASS | [Extent report](../results/selenium/index.html) |
| REQ-03 | Fill a BUY and debit USDT and credit BTC | `E2E-03` | Selenium | PASS | [Extent report](../results/selenium/index.html) |
| REQ-04 | Fill a SELL and credit USDT and debit BTC | `E2E-04` | Selenium | PASS | [Extent report](../results/selenium/index.html) |
| REQ-05 | Reject an unaffordable BUY without changing wallet or history | `E2E-05` | Selenium | PASS | [Extent report](../results/selenium/index.html) |
| REQ-07 | Display filled BUY and SELL executions with accurate trade details | `E2E-06` | Selenium | PASS | [Extent report](../results/selenium/index.html) |
| REQ-P01 | Authenticate concurrent users within the configured p95 budget | `PERF-01` | JMeter | PASS | [p95 378 ms, limit 1500 ms](../results/jmeter/summary.json) |
| REQ-P02 | Read wallets and trade history within the configured p95 budget | `PERF-02` | JMeter | PASS | [p95 4 ms, limit 1500 ms](../results/jmeter/summary.json) |
| REQ-P03 | Settle paired BUY and SELL orders within the configured p95 budget | `PERF-03` | JMeter | PASS | [p95 20 ms, limit 1500 ms](../results/jmeter/summary.json) |

`NO RESULT` means the expected execution artifact had no result for that case.
