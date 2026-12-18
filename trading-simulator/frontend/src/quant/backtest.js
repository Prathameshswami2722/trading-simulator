export function movingAverage(values, window) {
  let total = 0;
  return values.map((value, index) => {
    total += value;
    if (index >= window) total -= values[index - window];
    return index >= window - 1 ? total / window : null;
  });
}

export function simulate(candles, settings) {
  const { fast, slow, capital, feeBps, slippageBps, allocation, rule = 'crossover' } = settings;
  if (![fast, slow].every(Number.isInteger) || fast < 2 || slow <= fast || slow >= candles.length ||
    ![capital, feeBps, slippageBps, allocation].every(Number.isFinite) ||
    capital <= 0 || feeBps < 0 || feeBps > 1000 || slippageBps < 0 || slippageBps > 1000 || allocation <= 0 || allocation > 100) {
    throw new RangeError('Check windows, starting capital, allocation, and execution costs.');
  }
  const closes = candles.map(candle => candle.close);
  const short = movingAverage(closes, fast);
  const long = movingAverage(closes, slow);
  const fees = feeBps / 10000;
  const slip = slippageBps / 10000;
  let cash = capital;
  let quantity = 0;
  let purchase = 0;
  let peak = capital;
  let signal = null;
  const trades = [];
  const curve = candles.map((candle, i) => {
    if (signal === 'BUY' && quantity === 0) {
      const price = candle.open * (1 + slip);
      purchase = cash * allocation / 100;
      quantity = purchase / (price * (1 + fees));
      cash -= purchase;
      trades.push({ side: 'BUY', time: candle.time, price, quantity, fee: quantity * price * fees });
    }
    if (signal === 'SELL' && quantity > 0) {
      const price = candle.open * (1 - slip);
      const proceeds = quantity * price * (1 - fees);
      cash += proceeds;
      trades.push({ side: 'SELL', time: candle.time, price, quantity, fee: quantity * price * fees, pnl: proceeds - purchase });
      quantity = 0;
    }
    signal = null;
    if (i >= slow) {
      if (rule === 'momentum') {
        const returnOverWindow = closes[i] / closes[i - fast] - 1;
        signal = returnOverWindow > .01 ? 'BUY' : returnOverWindow < -.01 ? 'SELL' : null;
      } else if (short[i - 1] <= long[i - 1] && short[i] > long[i]) signal = 'BUY';
      else if (short[i - 1] >= long[i - 1] && short[i] < long[i]) signal = 'SELL';
    }
    const equity = cash + quantity * candle.close;
    peak = Math.max(peak, equity);
    return { time: candle.time, equity, benchmark: capital * candle.close / closes[0], drawdown: equity / peak - 1 };
  });
  const exits = trades.filter(trade => trade.pnl != null);
  const gains = exits.reduce((sum, trade) => sum + Math.max(trade.pnl, 0), 0);
  const losses = exits.reduce((sum, trade) => sum - Math.min(trade.pnl, 0), 0);
  const final = curve.at(-1);
  return {
    trades, curve, equity: final.equity, return: final.equity / capital - 1,
    drawdown: Math.min(...curve.map(point => point.drawdown)),
    winRate: exits.length ? exits.filter(trade => trade.pnl > 0).length / exits.length : null,
    profitFactor: losses ? gains / losses : null, openQuantity: quantity,
  };
}

export function replayTrade(account, side, price, feeBps = 10) {
  const fees = feeBps / 10000;
  if (side === 'BUY' && account.quantity === 0) {
    return { cash: 0, quantity: account.cash / (price * (1 + fees)) };
  }
  if (side === 'SELL' && account.quantity > 0) {
    return { cash: account.cash + account.quantity * price * (1 - fees), quantity: 0 };
  }
  return account;
}
