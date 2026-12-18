# APEX market coverage and acceptance

## Architecture

```mermaid
flowchart LR
  UI["APEX workstation"] --> API["Express market registry"]
  API --> DB["MongoDB instrument metadata"]
  API --> Adapter["Capability-aware history dispatch"]
  Adapter --> Alpaca["Alpaca IEX (optional)"]
  Adapter --> MH["Market History daily samples"]
  Adapter --> FX["Twelve Data or ECB reference rates"]
  Adapter --> BN["Binance Spot"]
  API --> SEC["SEC EDGAR submissions and company facts"]
  Adapter --> Replay["Private replay clock and virtual portfolio"]
  Adapter --> Quant["Sequential strategy backtest"]
  BN --> Gateway["Authenticated Socket.IO and Level 2"]
  Gateway --> UI
  BN --> Settlement["Market-driven crypto paper settlement"]
  Settlement --> Journal["MongoDB atomic wallet / execution / journal"]
```

The existing React/Vite, Express, Socket.IO and MongoDB stack stays in place. Instrument IDs include asset class, venue and symbol. The MongoDB registry stores descriptive fields, source and refresh time, and indexes symbol, family and normalized name. Discovery writes provider metadata only. Unrefreshed instrument records expire after 14 days. Watchlist and chart preferences remain account-scoped in browser storage.

## Provider capabilities and rights

| Provider | Implemented capability | Access and limits |
| --- | --- | --- |
| Market History | On-demand US stock/ETF search and daily raw consolidated OHLCV. Selected SWFX currency pairs have historical bid OHLC. | The documented keyless sample serves up to 100 recent daily bars. US equity dated requests can go back two years and are throttled. APEX serves private local research. Raw redistribution is outside the sample license. [Sample API](https://getmarkethistory.com/docs/quickstart) · [Terms](https://getmarkethistory.com/docs/terms/) |
| Alpaca | Optional IEX historical US equity and ETF bars with raw, split or all adjustment via API. | Requires `ALPACA_API_KEY` and `ALPACA_API_SECRET`. Basic is IEX-only for live access and has entitlement-dependent historical restrictions. Credentials were absent during verification. [Plans and entitlement](https://docs.alpaca.markets/us/docs/about-market-data-api) |
| Twelve Data | Optional historical FX OHLC. | Requires `TWELVE_DATA_API_KEY` and appropriate use entitlement. Basic currently lists eight credits per minute and 800 per day. APEX caps calls at six per minute and 750 per day in each process. International equities and commodities are unintegrated. [Docs](https://twelvedata.com/docs) · [Pricing and usage rights](https://twelvedata.com/pricing) |
| Frankfurter / ECB | Dynamic fiat pair discovery and historical reference-rate lines where market OHLC is unavailable. | Keyless daily observations. Reference fixes contain no intraday spread or volume. [Documentation and license](https://frankfurter.dev/license/) |
| SEC EDGAR | Verified issuer ticker to CIK mapping, submissions profile, annual and standalone-quarter income, balance and cash flow facts with filing links. | Set `SEC_USER_AGENT` to an identifying application name and operator contact. Requests are cached and throttled. Missing reported facts remain missing. [EDGAR APIs](https://www.sec.gov/search-filings/edgar-application-programming-interfaces) |
| Binance Spot | Spot directory, genuine history, selected live markets, time and sales, and reconstructed Level 2. | Public unauthenticated market data is subject to location and distribution terms. The market-driven wallet supports BTC/USDT and ETH/USDT. [Binance Spot documentation](https://developers.binance.com/docs/binance-spot-api-docs/rest-api/market-data-endpoints) |
| FRED, Finnhub, Alpha Vantage, Massive | Planned, with no features exposed as available. | Check series/venue entitlements, API credits and redistribution rights before adding an adapter. FRED API requires a key. [FRED API key](https://fred.stlouisfed.org/docs/api/api_key.html) · [Finnhub](https://finnhub.io/docs/api) · [Alpha Vantage](https://www.alphavantage.co/documentation/) · [Massive](https://massive.com/) |

The Nasdaq website historical endpoint was probed during evaluation and removed after its usage terms were reviewed. APEX uses documented provider sample routes and keeps the default API listener on loopback. Set `APEX_PUBLIC_HISTORY=false` or keep a production environment with the public sample disabled when exposing the app beyond private research. Configure only feeds you are entitled to use for the intended display or distribution.

## Endpoints and calculations

| Endpoint | Purpose |
| --- | --- |
| `GET /api/registry?q=NVDA&family=stock` | Discover and cache provider instruments. Families are `stock`, `forex`, and `crypto`. |
| `GET /api/registry/:id/bars?interval=1d&count=100` | Per-instrument history with source and capability metadata. Optional `before` is Unix seconds. |
| `GET /api/research/NVDA?period=annual` | SEC facts, filing dates and per-value source links. |
| `GET /api/providers` | Configured coverage and process request, failure and cache counters. |
| `POST /api/replay` | Start an authenticated replay session with symbol, date and optional registry ID. |
| `POST /api/replay/:id/step` | Advance one candle using the visible cursor. |
| `POST /api/replay/:id/orders` | Submit a market or limit order against isolated replay buying power. Supply the cursor and an idempotency key. |
| `DELETE /api/replay/:id/orders/:orderId` | Release a reservation for a resting replay order. |

The replay clock reveals only the current bar through its API. Market orders simulate a fill at the revealed close. Limit buys reserve limit price × quantity plus fees, and limit sells reserve units. An order can fill only on a later bar whose range reaches the limit. The engine fills at the limit or a better opening price. Fees round upward to the fixed-point settlement unit at 10 bps. Replay assumes full liquidity when the limit is crossed, and bars cannot establish intrabar ordering. Replay balances stay isolated and sessions expire after 30 minutes or an API restart.

Backtests use historical OHLC, place signals at closed bars, and simulate at the next open. Market History samples use raw prices, so a corporate action inside the test window can distort results. The current indicator models assume long-only, single-instrument trading and no intrabar fill model. SEC statement selection keeps the latest filing for each fiscal period and unit. Standalone quarters use duration filters and do not derive a quarter by subtracting overlapping annual or year-to-date values.

## Acceptance and continuation

| # | Workflow | Evidence |
| --- | --- | --- |
| 1 | Genuine NVDA history | API tested, 100 daily consolidated bars. |
| 2 | AAPL selection and workspace continuity | API tested, 100 genuine daily bars. Selection retains the interval preference and saved pane widths by design. Browser verification pending. |
| 3 | EUR/USD candles | API tested, 100 genuine daily SWFX bid candles. Volume is deliberately omitted. |
| 4 | BTC market history | API tested, Binance Spot. |
| 5 | Nvidia SEC financial statements | API tested, CIK 0001045810 with fiscal facts and filing URLs. |
| 6 | Supported equity limit order | Tested in historical replay. Live equity limits are outside the enabled market-driven wallet. |
| 7 | Fill, fees, balance and ledger | Verified exact fee and reservation for replay fills, and persistent cash, positions and reconciliation for live crypto paper fills. These are separate account models. |
| 8 | Stock backtest | Genuine NVDA daily OHLC produced four deterministic fills under the acceptance configuration. |
| 9 | No future bars in replay | API tested. Step reveals one bar and rejects mismatched cursors. |
| 10 | Data and freshness labels | API provenance tested. Browser rendering pending. |
| 11 | Quota exhaustion | Unit tested with rejection for a cache miss and a permitted cached result. |
| 12 | Restart and financial consistency | Tested by settling a paper order, restarting the isolated API, and comparing the exact wallet and order plus a reconciled journal. Replay sessions remain volatile. |
| 13 | Concurrent overspend prevention | MongoDB integration tested. |
| 14 | Desktop and mobile visual validation | Blocked. Browser host unavailable. No before-and-after screenshots produced. |
| 15 | Offline interview demo | Recorded four provider histories in a private local archive and verified the offline registry, recorded NVDA history and first replay step with upstream feeds disabled. See setup below. |

### Interview runbook

1. Run a local APEX API with internet access. From `trading-simulator/frontend`, run `node scripts/record-apex.mjs /absolute/private/path/market-recording.json`. It records NVDA, AAPL, EUR/USD and BTC/USDT with their original provider names. Keep raw recordings private.
2. Start a separate API with `APEX_OFFLINE_DEMO=true`, `APEX_RECORDING_FILE` set to the file, and an isolated local MongoDB URI. Set the frontend's `VITE_BACKEND_URL` to that API. This mode serves only recorded instruments for discovery and history. Live quote and depth subscriptions stop.
3. Register a local virtual account. Use Global Markets to select NVDA, view its recorded chart, backtest it in Strategy Lab, and submit a limit during Historical Replay. Use Matching Lab for the deterministic synthetic FIFO scenario. Replay reload starts a fresh virtual session.
4. For live settlement and performance, return to the connected preview and run `node scripts/load-preview.mjs 20`. The measured baseline is in the README. To re-check core market workflows, run `node scripts/verify-apex.mjs`.

### Next implementation work

1. Extend `registry.js` and the adapters with verified international, commodities, index, and derivatives coverage. Include actual session calendars and exchange-local labels.
2. Add entitled equity/FX bid and ask adapters, generic ledger asset accounts and position cost basis before enabling market-driven equity limit orders. Reserve funds, journal fills, and match against fresh quote events.
3. Persist replay sessions and event receipts with versioned atomic updates. Extend projection snapshots, risk analytics, and multi-currency valuation.
4. Integrate licensed macro/news data, an economic release calendar, screener fundamentals, heatmaps, alerts and a trading journal. Keep missing values explicit.
5. Add multi-chart state and persistent drawings, verify desktop/mobile layouts in a browser, and capture before-and-after screenshots. Re-run sustained multi-user and failover benchmarks.
