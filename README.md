# Paper Terminal

Paper Terminal is a dark trading workspace for BTC/USDT and ETH/USDT. It combines Binance Spot quotes and candles with simulated market orders, account balances, executions and service status. All settlement uses virtual balances.

## Run locally

Use Node.js 22 and a transaction-capable MongoDB deployment. For Docker Compose, create a root `.env` containing a randomly generated `JWT_SECRET`, run `docker compose up --build`, and visit `http://localhost:5173`. Compose creates an isolated single-node replica set and stores its data in a named volume.

For native development, configure MongoDB as a replica set or use an existing transaction-capable MongoDB instance. Copy `trading-simulator/backend/.env.example` to that directory's `.env` if you do not already have one. Set the URI and JWT secret for your installation.

```sh
cd trading-simulator/backend
npm ci
npm start
```

In a second shell:

```sh
cd trading-simulator/frontend
npm ci
npm run dev
```

Register or use your existing account. Select an instrument and interval in the terminal. Use Ctrl/Cmd + K to jump to a page or instrument. Workspace preferences are stored in the browser per account.

| Variable | Scope | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | API | MongoDB URI including the replica-set name when applicable |
| `JWT_SECRET` | API | Secret for signing and verifying JWTs |
| `PORT` | API | HTTP and Socket.IO port, default 5000 |
| `FRONTEND_ORIGIN` | API | Allowed browser origin, default `http://localhost:5173` |
| `VITE_BACKEND_URL` | Frontend build | Public HTTP and Socket.IO URL, default `http://localhost:5000` |

## Architecture

```mermaid
flowchart LR
    React["React / Vite"] -->|REST and JWT| Express["Express API"]
    Express --> Settlement["Fixed-point paper settlement"]
    Settlement -->|One transaction| Mongo["MongoDB"]
    Binance["Binance Spot public feeds"] --> Adapter["Provider normalization and cache"]
    Adapter --> Settlement
    Adapter --> Gateway["Socket.IO"]
    Gateway -->|Quotes and candles| React
    Adapter -->|Historical candles| Express
```

One Binance WebSocket delivers ticker and kline streams. The adapter checks quote timestamps, rejects invalid quotes, deduplicates by exchange event time and coalesces each instrument to its latest quote every 250 ms. Candle updates use one selected instrument/interval room per client. The history API returns up to 200 Binance candles, shares in-flight requests, caches successful responses for ten seconds and honors provider retry delays on HTTP 429 or 418.

A quote is `LIVE` while the provider connection is active and its exchange timestamp is at most 15 seconds old. Cached quotes become `STALE` after that, or when the provider disconnects. `UNAVAILABLE` indicates that no quote has been received. Historical responses use `HISTORICAL`. A feed outage stops new market orders. Public endpoints require no exchange credentials. Availability is region-dependent and public access alone does not confer redistribution rights. The current integration covers two Binance Spot pairs. Verify access, data rights and provider limits before a shared deployment. [Binance Spot REST documentation](https://developers.binance.com/en/docs/products/spot/rest-api) and [Binance Spot WebSocket streams](https://developers.binance.com/docs/binance-spot-api-docs/web-socket-streams).

## Settlement and schema

```mermaid
stateDiagram-v2
    [*] --> Requested
    Requested --> Rejected: invalid request or stale quote
    Requested --> Validated: supported type, pair and quantity
    Validated --> Rejected: insufficient balance
    Validated --> Filled: transaction commits
    Filled --> Filled: replay same idempotency key
    Filled --> [*]
    Rejected --> [*]
```

A market buy fills at the latest ask and a market sell fills at the latest bid. The backend determines the price. Settlement uses eight decimal places and truncates notional toward zero. This first model assumes immediate full fills at the quoted price and zero fees. It rejects insufficient cash or holdings, stale quotes and orders below settlement precision.

| Collection | Data and access patterns |
| --- | --- |
| `users` | Unique email, bcrypt hash, legacy numeric wallet and additive Decimal128 settlement balances |
| `orders` | Per-user order history, exact price and quantity, partial unique index on user and idempotency key |
| `trades` | Per-user execution history, exact fill values and order reference for new fills |
| `ledgerentries` | One entry per new order, exact cash and asset deltas and post-fill balances |

Startup creates additive indexes. When a legacy balance is first used for settlement, the API rounds it to eight decimals and starts tracking that balance in Decimal128. It keeps the older numeric wallet representation for API compatibility. Order, trade, balance and ledger changes commit in a single MongoDB transaction. Existing history is preserved. Older trade records are labelled **Legacy record** because they may include entries created by the old fake-trade endpoint. Ledger entries cover new fills and do not reconstruct previous account history. Existing standalone MongoDB installations can serve account reads. New fills require a replica set or sharded deployment.

## API

Market and health endpoints are public. Account routes require `Authorization: Bearer <token>`. The Socket.IO gateway requires a valid session and distributes market data.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/auth/register`, `/api/auth/login` | Register or sign in with email and password |
| GET | `/api/health`, `/api/market` | Readiness and current quote snapshot |
| GET | `/api/market/:symbol/candles?interval=15m` | Candle history for BTCUSDT or ETHUSDT |
| GET | `/api/wallet` | Current virtual balances |
| GET | `/api/orders`, `/api/trades` | Latest 200 account records |
| POST | `/api/orders` | Market order, e.g. `{"type":"BUY","pair":"BTC/USDT","amount":"0.001"}` |
| PATCH | `/api/orders/:id/cancel` | Cancel an owned legacy order if still open |

Set `Idempotency-Key` on order requests and reuse the key with the same side, pair and quantity when retrying. A new fill returns 201 and a replay returns 200. Key reuse with a different request returns 409. Clients can subscribe to `market.candle` events by emitting `market:subscribe` with a provider symbol and supported interval. `market:update` carries quote fields including symbol, last price, bid, ask, change, provider and exchange timestamp.

## Verification

- Frontend: `npm run lint` and `npm run build` in `trading-simulator/frontend`.
- Backend: `npm test` in `trading-simulator/backend`. Set `TEST_MONGODB_URI` to run the integration suite on a disposable replica set. The test creates and drops a randomly named database. It checks authoritative prices, simultaneous orders, retries, stale quotes, insufficient funds, account isolation and ledger reconciliation.
- Local smoke runs verified the frontend route fallback, HTTP 200 for health and Binance candle history, HTTP 401 for wallet requests without a bearer token, and live Binance ticker and candle delivery through Socket.IO.
- The repository includes a CI workflow. Docker Compose configuration passed `docker compose config --quiet`. Container startup and remote CI were not exercised.

### Local settlement measurement

A single loopback run on December 6, 2026 submitted 20 simultaneous BTC/USDT buys of 0.0001 BTC to one new virtual account. It used a fresh Binance quote and a single-node MongoDB replica set on the same machine. All 20 requests filled and produced 20 execution records and a 0.002 BTC balance. The run took 428 ms, about 47 fills/s, with p50 320 ms, p95 416 ms, p99 423 ms and zero errors. API process RSS after the run was about 125 MiB. This measures a short, single-account burst. Sustained multi-user and WebSocket capacity remain unmeasured.

## Deployment and next phases

The Docker Compose setup is for local use. For a shared environment, serve the frontend and API over HTTPS, configure the exact trusted origin, use a managed secret store and connect to an authenticated replica set with backups. Back up MongoDB using your deployment's snapshot or dump tooling and verify restoration to a separate instance before relying on it. Keep backend secrets out of frontend build arguments and source control.

The terminal currently provides spot market orders, candle and line charts, volume, quote status, account overview, order and trade history, and system health. Working limit and stop orders, margin, other asset classes, server-side alerts, research, backtesting, replay and algorithmic execution remain on the [implementation roadmap](ROADMAP.md).

## Second iteration

The [implementation checklist](IMPLEMENTATION-CHECKLIST.md) tracks evidence, provider limitations and continuation work.

- `GET /api/auth/session` validates the bearer token and returns the current account identity. Socket.IO requires the same token in `handshake.auth.token`. The server disconnects expired sessions.
- `GET /api/market/instruments?q=SOL` searches active Binance Spot listings. `GET /api/market/:symbol/flow` returns genuine REST book snapshots and recent trades. Candle history accepts `count` up to 1,000 and `before` as Unix seconds. These use the [Binance Spot public market-data endpoints](https://developers.binance.com/docs/binance-spot-api-docs/rest-api/market-data-endpoints).
- `POST /api/exchange-lab` runs a deterministic synthetic liquidity scenario isolated from the wallet. Send a side, integer-string price and quantity, and time in force. Market price is represented by `"0"` with IOC or FOK.
- `POST /api/replay` accepts a symbol and UTC date and returns the first candle. `POST /api/replay/:id/step` accepts the current cursor and reveals the next candle. Sessions are per user and expire after 30 minutes of inactivity.
- `GET /api/ledger/reconciliation` rebuilds per-asset balances from the double-entry journal and compares them to the wallet projection using a MongoDB snapshot. The first newly settled fill records a starting balance for existing accounts.
- Strategy Lab computes long-only backtests from complete historical bars. Costs are applied at the next candle open after a signal. The buy-and-hold comparator excludes fees. Research results use floating-point arithmetic and remain outside the account ledger.

To run the repeatable local load sample against an isolated preview, go to `trading-simulator/frontend` and run `PAPER_LOAD_URL=http://localhost:5102 node scripts/load-preview.mjs 20`. It opens 20 authenticated sockets, samples delivered data, creates 20 small virtual buys for a freshly generated test account and checks reconciliation. Use a disposable preview database and wait for a live BTC quote first. The script prints measured latency, throughput, errors and RSS.

The authenticated `market:depth` subscription accepts a Binance Spot symbol. The server buffers deltas while obtaining a depth snapshot, applies overlapping updates, drops older events and reconnects after a detected gap. It shares up to eight upstream books and broadcasts the top 20 known levels on each side. The REST view remains available during resync. [Binance Spot diff-depth documentation](https://developers.binance.com/docs/binance-spot-api-docs/web-socket-streams).

**Second-iteration localhost sample.** The 20 authenticated clients connected in 105 ms. Over a three-second window they received 60 quotes and 40 candles. A following burst settled 20 orders at 34.6 fills/s, with p50 419 ms, p95 562 ms, p99 575 ms, zero errors, and 116 MiB API RSS. The account journal reconciled after all fills. These numbers reflect a single process, one account and one local MongoDB replica set.

## APEX multi-asset workspace

Start from **Global Markets** or press Ctrl/Cmd + K and search by symbol or issuer. Open a chart, use **Financials** for SEC facts, then go to **Strategy Lab** or **Market Replay** with the selected instrument. The local keyless feed includes daily US equities and selected FX bid candles. The provider label identifies the data; market-driven paper execution remains limited to the existing supported crypto pairs.

See [APEX implementation and acceptance](APEX-IMPLEMENTATION.md) for the architecture, provider matrix, API references, replay assumptions, offline demo setup, and outstanding work.

## Test automation

See the [QA execution guide](qa/README.md) for the Selenium, Cypress, and JMeter suites, their reports, and Jenkins configuration.
