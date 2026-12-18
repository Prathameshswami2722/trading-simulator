# Upgrade roadmap

The active entry points are React/Vite → Express REST and Socket.IO → Mongoose/MongoDB and Binance public spot data. The app has bcrypt password hashes, bearer JWTs, and user-scoped wallets, orders and trades. Several older React components duplicate active functionality.

1. Foundation. Build a compact dark terminal, keep existing auth routes, add non-destructive query indexes, report feed and database readiness, and remove sample data from account history.
2. Market data. Normalize provider events, add bounded historical retrieval and streaming candles, then expand discovery and subscriptions after verifying exchange entitlements and data terms.
3. Execution. Start with authoritative spot fills and atomic settlement, then add working orders, reservations, a journal, account snapshots and risk controls.
4. Intelligence. Integrate entitled fundamentals, news and calendar feeds, then implement research, screeners and heatmaps.
5. Quantitative tools. Validate deterministic backtesting, isolated replay and automated paper strategies against shared execution rules.
6. Advanced instruments. Extend instrument metadata, money and settlement to support FX, futures, options and multiple currencies.
7. Production hardening. Add operational monitoring, CI, reproducible deployment, backup rehearsals and measured load tests.

Audit findings include client-controlled fill prices, a read/modify/save race, non-atomic wallet/order/trade writes, fabricated history, duplicate upstream connections on reconnection, unbounded account queries and browser-persistent bearer tokens. Preserve existing collections and field formats during the transition. Validate each phase against an isolated MongoDB instance before adding subsequent capabilities.

## Progress

The foundation, initial Binance Spot market data path and atomic market-order settlement are implemented. Frontend lint and build passed. Backend unit and replica-set integration checks passed. The running gateway delivered real ticker and candle events. A local burst of 20 orders settled with corresponding fills and balances. See the README for the scope of that measurement.

Next, extend the instrument directory and provider contract, then add order reservations and scheduled matching for limit and stop orders. Expand ledger coverage to opening balances and virtual funding before adding multi-account and margin workflows.
