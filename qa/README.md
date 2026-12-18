# Trading Simulator test automation

The suite targets the active APEX Terminal. It provisions a fresh paper account for each Selenium and Cypress case and each JMeter virtual user. Browser actions use the real application, JWT authentication and MongoDB transactions. The QA Compose override supplies live-format BTC/ETH ticker messages through the app’s normal ingestion path, with a BTC ask of 40,000 USDT and a bid of 39,990 USDT. External chart and reference-data providers are outside the assertions.

## Prerequisites

- Docker with Compose, Node.js 22 with npm, Bash, curl, OpenSSL, and Python 3.
- JDK 17 or 21, Maven 3.9, and Chrome for Selenium. Selenium Manager can provision ChromeDriver. On an offline agent, install a matching driver and pass `-Dwebdriver.chrome.driver=/absolute/path/to/chromedriver` to the Selenium runner.
- Cypress browser system dependencies. On Linux, provision the Cypress runtime libraries and Xvfb, then run `npm ci --prefix qa/cypress` to install the pinned package and browser runner.
- Apache JMeter 5.6.3 available on `PATH`, or set `JMETER_BIN` to its absolute executable path.

## Run locally

Start the QA stack from the repository root. It uses its own Compose project and database volume. Ports 5173 and 5000 must be available.

```sh
qa/stack.sh up
```

Run each command independently so one suite's failure does not prevent the others from running. The active trade-history case verifies the details of filled orders. The side-filter gap is documented separately in the defect report.

```sh
qa/selenium/run.sh
npm ci --prefix qa/cypress
qa/cypress/run.sh
qa/jmeter/run.sh
python3 qa/reports/traceability.py
```

To run Selenium and refresh the JMeter dashboard from one command, pass `--with-jmeter` before any Maven arguments. JMeter runs even if Selenium fails, and the combined command fails if either suite fails.

```sh
QA_HEADED=true qa/selenium/run.sh --with-jmeter
```

A single Selenium method can be selected with `qa/selenium/run.sh -Dtest=TradingTest#e2e03BuyUpdatesWallet`. Set `QA_HEADED=true` for visible Chrome. With an isolated stack started separately, use `QA_BASE_URL` for the browser origin and `QA_API_URL` for the backend origin, without trailing slashes. The stack must offer the same fixture quotes for the fixed-price assertions. The QA stack supplies `BINANCE_TICKER_URL` only to its own API container. The application uses the existing Binance endpoint by default.

Capture stack output if needed, then tear down the QA containers and their disposable database. The `down` command removes only the selected QA Compose project's volumes. If you set `QA_COMPOSE_PROJECT`, use the same value throughout the run.

```sh
qa/stack.sh logs > qa/results/stack.log
qa/stack.sh down
```

## Performance workloads

| Test | Requests per virtual user, after registration | Checks |
| --- | --- | --- |
| PERF-01 | Valid login | HTTP 200, token, expected account email |
| PERF-02 | Wallet and trade history | HTTP 200, opening balances, empty history |
| PERF-03 | BUY then SELL 0.001 BTC | HTTP 201, fresh FILLED orders, fixture prices, exact cash and asset balances |

The three thread groups run sequentially to measure each workload independently. Each defaults to four users, five loops per user, and a two-second ramp-up. Setup registers one account per user and is validated separately from measured latency. The gate requires all expected requests, zero failures, and p95 at or below 1,500 ms per workload. These are starting values for this QA environment.

Use `JMETER_THREADS`, `JMETER_LOOPS`, `JMETER_RAMP_SECONDS`, and `JMETER_P95_LIMIT_MS` to tune the run. Use `JMETER_HOST`, `JMETER_PORT`, and `JMETER_PROTOCOL` to point the plan at an isolated QA API. Example:

```sh
JMETER_THREADS=10 JMETER_LOOPS=20 JMETER_RAMP_SECONDS=5 qa/jmeter/run.sh
```

## Reports

| Artifact | Location |
| --- | --- |
| Selenium Extent report with steps, failure stack traces, and screenshots | `qa/results/selenium/index.html` |
| Selenium execution log and JUnit XML | `qa/results/selenium/execution.log`, `qa/results/selenium/junit/` |
| Cypress log, JUnit XML and failure screenshots | `qa/results/cypress/` |
| JMeter HTML dashboard, JTL samples, execution log and gate output | `qa/results/jmeter/` |
| Traceability matrix generated from the current execution | `qa/results/traceability.md` |
| Local verification snapshot | [traceability.md](reports/traceability.md) |
| Defect report | [defects.md](reports/defects.md) |

Each runner refreshes its own output. The matrix records missing suite artifacts as `NO RESULT`. Jenkins cleans all suite outputs at the start of each build.

## Jenkins

Create a Pipeline or Multibranch Pipeline from SCM using the root `Jenkinsfile`. Install the Pipeline, JUnit, and HTML Publisher plugins. Register a dedicated Linux agent with label `trading-qa`, the prerequisites above and Docker access. Use a non-root agent with an available Chrome/ChromeDriver pair. Reserve host ports 5173 and 5000 for this job, since the browser and API use the existing Compose port mappings.

Jenkins starts a uniquely named QA stack, runs each suite, publishes both browser suites' JUnit results, publishes Extent and JMeter HTML reports, archives the matrix, logs and screenshots, then tears down the stack. Suite failures fail the build while later suites still run. If Jenkins blocks interactive report scripts through its artifact content security policy, open the downloaded report directories locally or configure a separate Jenkins Resource Root URL.

### Run Jenkins without Docker

Set the job's `QA_STACK_MODE` build parameter to `external`. Jenkins checks that a running QA frontend and API are reachable, MongoDB is ready, and the BTC ticker has the expected fixture prices. The Jenkins agent leaves that stack running after the build.

The external stack needs a disposable transaction-capable MongoDB replica set, the frontend, the API, and the quote fixture. Install the application dependencies with `npm ci` in both application directories. Start the fixture from the repository root with `NODE_PATH="$PWD/trading-simulator/backend/node_modules" node qa/fixture/feed.cjs`. Launch the API with a QA MongoDB URI, a fresh JWT secret, and `BINANCE_TICKER_URL=ws://127.0.0.1:8080/stream`. Configure the API's `FRONTEND_ORIGIN` to match the frontend origin and the frontend's `VITE_BACKEND_URL` to match the API origin.

For a stack on custom ports, set `QA_BASE_URL`, `QA_API_URL`, `JMETER_HOST`, `JMETER_PORT`, and `JMETER_PROTOCOL` on the Jenkins agent so all suites target that stack. Run `qa/stack.sh check` from the agent to verify readiness before starting the job.

Verified on 10 December 2026 with a temporary Jenkins 2.555.3 controller in external mode. Build #1 finished `SUCCESS`. Jenkins recorded seven passing browser tests, all three JMeter workloads passed, and both HTML reports were published. Local build evidence is under `qa/results/jenkins/`. Docker Compose mode was verified on 11 December 2026. The Jenkins build finished `SUCCESS`, published both HTML reports and the JUnit results, and removed its containers and disposable volume. Local evidence is under `qa/results/docker-jenkins/`. The Compose API is available at `http://127.0.0.1:5000`, which avoids a port conflict with the macOS AirPlay receiver on IPv6.
